// Filtros e ordenação de imóveis — nomes, validação e formato na URL. É a mesma
// definição para a tela /corretor/imoveis e para a API. Módulo puro (roda
// também no navegador); a consulta ao banco fica em consulta-imoveis.ts.

import { Cliente } from "@/lib/types/cliente";

export type FinalidadeBusca = "venda" | "aluguel";
export type OrdemImoveis = "recentes" | "preco_asc" | "preco_desc";

export const ORDENS: { valor: OrdemImoveis; rotulo: string }[] = [
  { valor: "recentes", rotulo: "Mais recentes" },
  { valor: "preco_asc", rotulo: "Menor preço" },
  { valor: "preco_desc", rotulo: "Maior preço" },
];

export interface FiltrosImovel {
  q?: string;
  finalidade?: FinalidadeBusca;
  categoria?: string;
  bairro?: string;
  quartosMin?: number; // "esse número ou mais"
  vagasMin?: number; // "esse número ou mais"
  precoMin?: number;
  precoMax?: number;
  publicado?: boolean;
  portais?: true; // só os marcados para anunciar nos portais (tela do corretor)
  ordem: OrdemImoveis;
}

// Nomes aceitos na URL da tela e na API. `quartos` é o nome antigo de
// `quartos_min` e continua valendo.
export const PARAMETROS_FILTRO = [
  "q",
  "finalidade",
  "categoria",
  "bairro",
  "quartos",
  "quartos_min",
  "vagas",
  "preco_min",
  "preco_max",
  "publicado",
  "ordem",
];
// `portais` é lido por lerFiltros só para a tela /corretor/imoveis. Fica fora
// de PARAMETROS_FILTRO de propósito: a API continua recusando esse parâmetro.

const QUANTIDADE_MAXIMA = 100;
const PRECO_MAXIMO = 1e12;

// Valor inválido fica de fora de `filtros` e entra em `erros`. A API recusa a
// requisição; a tela simplesmente ignora o que veio errado na URL.
export function lerFiltros(ler: (nome: string) => string | undefined): {
  filtros: FiltrosImovel;
  erros: Record<string, string>;
} {
  const erros: Record<string, string> = {};

  const numero = (nome: string, maximo: number, inteiro = false) => {
    const valor = ler(nome);
    if (valor === undefined) return undefined;
    const n = Number(valor);
    if (!Number.isFinite(n) || n < 0 || n > maximo || (inteiro && !Number.isInteger(n))) {
      erros[nome] = "número inválido";
      return undefined;
    }
    return n;
  };
  const opcao = <T extends string>(nome: string, opcoes: readonly T[], erro: string) => {
    const valor = ler(nome);
    if (valor === undefined) return undefined;
    if ((opcoes as readonly string[]).includes(valor)) return valor as T;
    erros[nome] = erro;
    return undefined;
  };

  const finalidade = opcao("finalidade", ["venda", "aluguel"] as const, "use venda ou aluguel");
  const publicado = opcao("publicado", ["true", "false"] as const, "use true ou false");
  const portais = opcao("portais", ["true"] as const, "use true");
  const ordem = opcao(
    "ordem",
    ORDENS.map((o) => o.valor),
    "use recentes, preco_asc ou preco_desc"
  );

  const quartos = numero("quartos", QUANTIDADE_MAXIMA, true);
  const quartosMin = numero("quartos_min", QUANTIDADE_MAXIMA, true);
  if (quartos !== undefined && quartosMin !== undefined && quartos !== quartosMin) {
    erros.quartos_min = "não combine com um valor diferente em quartos";
  }

  let precoMin = numero("preco_min", PRECO_MAXIMO);
  let precoMax = numero("preco_max", PRECO_MAXIMO);
  if (precoMin !== undefined && precoMax !== undefined && precoMin > precoMax) {
    erros.preco_min = "não pode ser maior que preco_max";
    precoMin = precoMax = undefined;
  }

  return {
    erros,
    filtros: {
      q: ler("q"),
      finalidade,
      categoria: ler("categoria"),
      bairro: ler("bairro"),
      quartosMin: quartosMin ?? quartos,
      vagasMin: numero("vagas", QUANTIDADE_MAXIMA, true),
      precoMin,
      precoMax,
      publicado: publicado === undefined ? undefined : publicado === "true",
      ...(portais && { portais: true as const }),
      ordem: ordem ?? "recentes",
    },
  };
}

export function paraParametros(filtros: FiltrosImovel): URLSearchParams {
  const pares: [string, string | number | boolean | undefined][] = [
    ["q", filtros.q?.trim() || undefined],
    ["finalidade", filtros.finalidade],
    ["categoria", filtros.categoria],
    ["bairro", filtros.bairro],
    ["quartos_min", filtros.quartosMin],
    ["vagas", filtros.vagasMin],
    ["preco_min", filtros.precoMin],
    ["preco_max", filtros.precoMax],
    ["publicado", filtros.publicado],
    ["portais", filtros.portais],
    ["ordem", filtros.ordem === "recentes" ? undefined : filtros.ordem],
  ];
  const parametros = new URLSearchParams();
  for (const [nome, valor] of pares) {
    if (valor !== undefined) parametros.set(nome, String(valor));
  }
  return parametros;
}

// Campos do painel "Filtros" em uso (a busca e a ordem ficam fora dele).
export function contarFiltrosAtivos(filtros: FiltrosImovel): number {
  return [
    filtros.finalidade,
    filtros.categoria,
    filtros.bairro,
    filtros.quartosMin,
    filtros.vagasMin,
    filtros.precoMin,
    filtros.precoMax,
    filtros.publicado,
    filtros.portais,
  ].filter((valor) => valor !== undefined).length;
}

// Atalho "Buscar imóveis para este cliente". Mínimo 0 significa indiferente.
export function filtrosDoCliente(
  cliente: Pick<Cliente, "finalidade" | "quartosMin" | "vagasMin" | "valorMax">
): FiltrosImovel {
  return {
    finalidade: cliente.finalidade,
    quartosMin: cliente.quartosMin || undefined,
    vagasMin: cliente.vagasMin || undefined,
    precoMax: cliente.valorMax ?? undefined,
    ordem: "recentes",
  };
}
