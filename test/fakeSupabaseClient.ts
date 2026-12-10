// Fake mínimo do cliente Supabase (tabelas + storage) para testar as Server
// Actions de app/(admin)/admin/imoveis/actions.ts sem precisar de um banco
// real. Implementa só o subconjunto da API fluente (`from().select().eq()...`)
// que as actions realmente usam — não é um mock genérico do supabase-js.
import { vi } from "vitest";

type Linha = Record<string, any>;
type Resultado = { data: any; error: { message: string; code?: string } | null; count?: number };

// Subconjunto dos operadores do PostgREST, com a semântica do Postgres: nulo
// nunca satisfaz comparação e datas são comparadas como instantes.
function comparar(linha: Linha, coluna: string, operador: string, valor: any): boolean {
  const atual = linha[coluna];
  if (atual == null) return false;
  if (operador === "eq") return String(atual) === String(valor);
  if (operador === "in") return (valor as any[]).includes(atual);
  if (operador === "imatch") return new RegExp(valor, "i").test(String(atual));

  const numero = (v: any) => (coluna.endsWith("_em") ? Date.parse(v) : Number(v));
  if (operador === "gte") return numero(atual) >= numero(valor);
  if (operador === "lte") return numero(atual) <= numero(valor);
  if (operador === "lt") return numero(atual) < numero(valor);
  throw new Error(`operador não suportado no fake: ${operador}`);
}

// Separa por vírgulas fora de parênteses e de aspas.
function separar(expressao: string): string[] {
  const partes = [""];
  let nivel = 0;
  let aspas = false;
  for (let i = 0; i < expressao.length; i++) {
    const c = expressao[i];
    if (aspas && c === "\\") {
      partes[partes.length - 1] += c + expressao[++i];
      continue;
    }
    if (c === '"') aspas = !aspas;
    else if (!aspas && c === "(") nivel++;
    else if (!aspas && c === ")") nivel--;
    else if (!aspas && nivel === 0 && c === ",") {
      partes.push("");
      continue;
    }
    partes[partes.length - 1] += c;
  }
  return partes;
}

function avaliarCondicao(linha: Linha, condicao: string): boolean {
  const grupo = condicao.match(/^and\((.*)\)$/);
  if (grupo) return separar(grupo[1]).every((parte) => avaliarCondicao(linha, parte));

  const [, coluna, operador, bruto] = condicao.match(/^(\w+)\.(\w+)\.(.*)$/)!;
  const valor = bruto.startsWith('"') ? bruto.slice(1, -1).replace(/\\(.)/g, "$1") : bruto;
  return comparar(linha, coluna, operador, valor);
}

class FakeQueryBuilder implements PromiseLike<Resultado> {
  private filtros: ((linha: Linha) => boolean)[] = [];
  private contar = false;
  private operacao: "select" | "insert" | "update" | "delete" = "select";
  private payload: any;
  private ordens: [string, boolean, boolean?][] = [];
  private intervalo?: [number, number];
  private limiteN?: number;
  private modoUnico: "single" | "maybeSingle" | null = null;

  // Diferencia ".select()" chamado como início de uma consulta (opera sobre
  // a operação "select") de ".insert(...).select(...)" / ".update(...).select(...)",
  // onde ".select()" só pede quais colunas voltar — a operação continua
  // sendo insert/update (mesma semântica do supabase-js real).
  private operacaoTravada = false;
  private usadas: string[] = [];

  constructor(
    private tabela: Linha[],
    private gerarId: () => string,
    // Colunas que "ainda não existem" (migração pendente): consulta que usa
    // uma delas falha como no Postgres (42703).
    private ausentes: { tabela: string; colunas: () => string[] } = { tabela: "", colunas: () => [] }
  ) {}

  select(colunas?: string, opcoes?: { count?: "exact" }) {
    if (colunas && colunas !== "*") this.usadas.push(...colunas.split(",").map((c) => c.trim()));
    if (opcoes?.count) this.contar = true;
    if (!this.operacaoTravada) {
      this.operacao = "select";
    }
    return this;
  }
  insert(payload: any) {
    this.operacao = "insert";
    this.operacaoTravada = true;
    this.payload = payload;
    for (const registro of Array.isArray(payload) ? payload : [payload]) this.usadas.push(...Object.keys(registro ?? {}));
    return this;
  }
  update(payload: any) {
    this.operacao = "update";
    this.operacaoTravada = true;
    this.payload = payload;
    for (const registro of Array.isArray(payload) ? payload : [payload]) this.usadas.push(...Object.keys(registro ?? {}));
    return this;
  }
  delete() {
    this.operacao = "delete";
    this.operacaoTravada = true;
    return this;
  }
  eq(coluna: string, valor: any) {
    this.usadas.push(coluna);
    this.filtros.push((linha) => linha[coluna] === valor);
    return this;
  }
  in(coluna: string, valores: any[]) {
    return this.filter(coluna, "in", valores);
  }
  gte(coluna: string, valor: any) {
    return this.filter(coluna, "gte", valor);
  }
  lte(coluna: string, valor: any) {
    return this.filter(coluna, "lte", valor);
  }
  // Só o caso usado: "não é true" (inclui nulo).
  not(coluna: string, _operador: "is", valor: boolean) {
    this.usadas.push(coluna);
    this.filtros.push((linha) => linha[coluna] !== valor);
    return this;
  }
  filter(coluna: string, operador: string, valor: any) {
    this.usadas.push(coluna);
    this.filtros.push((linha) => comparar(linha, coluna, operador, valor));
    return this;
  }
  or(expressao: string) {
    const condicoes = separar(expressao);
    this.filtros.push((linha) => condicoes.some((c) => avaliarCondicao(linha, c)));
    return this;
  }
  order(coluna: string, opcoes?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.ordens.push([coluna, opcoes?.ascending ?? true, opcoes?.nullsFirst]);
    return this;
  }
  range(inicio: number, fim: number) {
    this.intervalo = [inicio, fim];
    return this;
  }
  limit(n: number) {
    this.limiteN = n;
    return this;
  }
  single() {
    this.modoUnico = "single";
    return this;
  }
  maybeSingle() {
    this.modoUnico = "maybeSingle";
    return this;
  }

  private aplicarFiltros(linhas: Linha[]) {
    return linhas.filter((linha) => this.filtros.every((filtro) => filtro(linha)));
  }

  private executar(): Resultado {
    const ausente = this.usadas.find((coluna) => this.ausentes.colunas().includes(coluna));
    if (ausente) {
      return { data: null, error: { code: "42703", message: `column ${this.ausentes.tabela}.${ausente} does not exist` } };
    }
    if (this.operacao === "select") {
      let linhas = this.aplicarFiltros(this.tabela);

      if (this.ordens.length) {
        linhas = [...linhas].sort((a, b) => {
          for (const [coluna, ascendente, nulosPrimeiro] of this.ordens) {
            if (nulosPrimeiro !== undefined && (a[coluna] == null) !== (b[coluna] == null)) {
              return (a[coluna] == null) === nulosPrimeiro ? -1 : 1;
            }
            const x = a[coluna] ?? 0;
            const y = b[coluna] ?? 0;
            if (x === y) continue;
            return (x > y ? 1 : -1) * (ascendente ? 1 : -1);
          }
          return 0;
        });
      }
      const count = this.contar ? linhas.length : undefined;
      if (this.intervalo) {
        linhas = linhas.slice(this.intervalo[0], this.intervalo[1] + 1);
      }
      if (this.limiteN != null) {
        linhas = linhas.slice(0, this.limiteN);
      }

      if (this.modoUnico === "maybeSingle") {
        return { data: linhas[0] ? { ...linhas[0] } : null, error: null };
      }
      if (this.modoUnico === "single") {
        return linhas[0]
          ? { data: { ...linhas[0] }, error: null }
          : { data: null, error: { message: "Nenhum registro encontrado." } };
      }
      return { data: linhas.map((linha) => ({ ...linha })), error: null, count };
    }

    if (this.operacao === "insert") {
      const registros = Array.isArray(this.payload) ? this.payload : [this.payload];
      const inseridos = registros.map((registro) => {
        const novaLinha = { id: this.gerarId(), ...registro };
        this.tabela.push(novaLinha);
        return { ...novaLinha };
      });

      if (this.modoUnico) {
        return { data: inseridos[0], error: null };
      }
      return { data: inseridos, error: null };
    }

    if (this.operacao === "update") {
      const alvos = this.aplicarFiltros(this.tabela);
      alvos.forEach((linha) => Object.assign(linha, this.payload));

      if (this.modoUnico === "single") {
        return alvos[0]
          ? { data: { ...alvos[0] }, error: null }
          : {
              data: null,
              error: { message: "Nenhum registro encontrado para atualizar." },
            };
      }
      return { data: alvos.map((linha) => ({ ...linha })), error: null };
    }

    // delete
    const alvos = this.aplicarFiltros(this.tabela);
    alvos.forEach((linha) => {
      const indice = this.tabela.indexOf(linha);
      if (indice !== -1) this.tabela.splice(indice, 1);
    });
    return { data: alvos, error: null };
  }

  then<TResult1 = Resultado, TResult2 = never>(
    onfulfilled?: ((value: Resultado) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.executar()).then(onfulfilled, onrejected);
  }
}

export interface SupabaseFake {
  client: {
    from: (tabela: string) => FakeQueryBuilder;
    storage: { from: (bucket: string) => typeof storageFns };
  };
  db: Record<string, Linha[]>;
  storage: typeof storageFns;
  // Ex.: fake.colunasAusentes.imoveis = ["destaque_portais"].
  colunasAusentes: Record<string, string[]>;
}

type ResultadoStorage<T> = { data: T | null; error: { message: string } | null };

function criarFuncoesStorage() {
  return {
    upload: vi.fn<[string, any, any?], Promise<ResultadoStorage<{ path: string }>>>(
      async () => ({ data: { path: "" }, error: null })
    ),
    remove: vi.fn<[string[]], Promise<ResultadoStorage<null>>>(async () => ({
      data: null,
      error: null,
    })),
    copy: vi.fn<[string, string], Promise<ResultadoStorage<{ path: string }>>>(
      async () => ({ data: { path: "" }, error: null })
    ),
    // Listagem de uma pasta do bucket (metadados de formato e tamanho).
    list: vi.fn<[string, any?], Promise<ResultadoStorage<{ name: string; metadata: Record<string, any> }[]>>>(
      async () => ({ data: [], error: null })
    ),
    getPublicUrl: vi.fn((caminho: string) => ({
      data: {
        publicUrl: `https://fake.supabase.co/storage/v1/object/public/imoveis/${caminho}`,
      },
    })),
  };
}

let storageFns: ReturnType<typeof criarFuncoesStorage>;

// Cria uma instância nova e isolada do banco fake — chamar em cada teste
// (ou beforeEach) para não vazar estado entre casos.
export function criarSupabaseFake(): SupabaseFake {
  const db: Record<string, Linha[]> = {
    imoveis: [],
    imovel_fotos: [],
  };

  const colunasAusentes: Record<string, string[]> = {};
  let contador = 0;
  const gerarId = () => `id-${++contador}`;

  storageFns = criarFuncoesStorage();

  const client = {
    from(tabela: string) {
      if (!db[tabela]) db[tabela] = [];
      return new FakeQueryBuilder(db[tabela], gerarId, { tabela, colunas: () => colunasAusentes[tabela] ?? [] });
    },
    storage: {
      from(_bucket: string) {
        return storageFns;
      },
    },
  };

  return { client, db, storage: storageFns, colunasAusentes };
}
