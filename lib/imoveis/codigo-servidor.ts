// Código automático no servidor: próximo número do prefixo, conferência de
// código repetido, gravação com nova tentativa em caso de conflito e a
// renumeração em lote. Recebe o cliente Supabase já autenticado de quem chama.

import "server-only";
import { createHash } from "node:crypto";
import type { Banco } from "@/lib/corretor/repositorio";
import { buscarTodas } from "@/lib/supabase/paginado";
import {
  chaveCodigo,
  prefixoDaCategoria,
  proximoCodigoDaLista,
  regexCodigoExato,
} from "@/lib/imoveis/codigo";
import {
  calcularPlano,
  codigoTemporario,
  conteudoDoPlano,
  ImovelParaCodigo,
  ItemPlano,
} from "@/lib/imoveis/renumeracao";

type ErroBanco = { code?: string; message?: string; details?: string } | null | undefined;

// Violação do índice único de código (imoveis_codigo_unico_idx).
export function ehConflitoDeCodigo(erro: ErroBanco): boolean {
  return !!erro && erro.code === "23505" && /codigo/i.test(`${erro.message ?? ""} ${erro.details ?? ""}`);
}

export async function proximoCodigo(banco: Banco, tipo: string): Promise<string> {
  const prefixo = prefixoDaCategoria(tipo);
  const { data, error } = await banco
    .from("imoveis")
    .select("codigo")
    .filter("codigo", "imatch", `^\\s*${prefixo}[0-9]+\\s*$`);
  if (error) throw new Error(error.message);
  return proximoCodigoDaLista(prefixo, (data ?? []).map((linha: any) => linha.codigo));
}

// Algum outro imóvel já usa este código (sem diferenciar maiúsculas)?
export async function codigoEmUso(banco: Banco, codigo: string, excetoId?: string): Promise<boolean> {
  const { data, error } = await banco
    .from("imoveis")
    .select("id, codigo")
    .filter("codigo", "imatch", regexCodigoExato(codigo));
  if (error) throw new Error(error.message);
  return (data ?? []).some(
    (linha: any) => linha.id !== excetoId && chaveCodigo(linha.codigo) === chaveCodigo(codigo)
  );
}

export type ResultadoComCodigo<T> =
  | { tipo: "ok"; codigo: string; dados: T }
  | { tipo: "codigo_repetido"; codigo: string };

// Grava um imóvel novo com código: o informado pelo usuário (se não repetir)
// ou o próximo do prefixo. Se a gravação de um código gerado falhar por
// repetição (cadastro simultâneo), gera de novo e tenta mais uma vez.
export async function gravarComCodigo<T>(
  banco: Banco,
  tipo: string,
  codigoInformado: string | null | undefined,
  inserir: (codigo: string) => PromiseLike<{ data: T | null; error: ErroBanco }>
): Promise<ResultadoComCodigo<T>> {
  const informado = codigoInformado?.trim();
  if (informado) {
    if (await codigoEmUso(banco, informado)) return { tipo: "codigo_repetido", codigo: informado };
    const { data, error } = await inserir(informado);
    if (ehConflitoDeCodigo(error)) return { tipo: "codigo_repetido", codigo: informado };
    if (error) throw new Error(error.message);
    return { tipo: "ok", codigo: informado, dados: data as T };
  }

  for (let tentativa = 1; ; tentativa++) {
    const codigo = await proximoCodigo(banco, tipo);
    const { data, error } = await inserir(codigo);
    if (!error) return { tipo: "ok", codigo, dados: data as T };
    if (!ehConflitoDeCodigo(error) || tentativa >= 2) throw new Error(error.message ?? "erro ao gravar");
  }
}

// ---------------------------------------------------------------------------
// Renumeração em lote

export async function lerImoveisParaCodigo(banco: Banco): Promise<ImovelParaCodigo[]> {
  const { data, error } = await buscarTodas((inicio, fim) =>
    banco
      .from("imoveis")
      .select("id, titulo, tipo, codigo, criado_em")
      .order("criado_em", { ascending: true })
      .order("id")
      .range(inicio, fim)
  );
  if (error) throw new Error(error.message);
  return data.map((linha: any) => ({
    id: String(linha.id),
    titulo: String(linha.titulo ?? ""),
    tipo: String(linha.tipo ?? ""),
    codigo: linha.codigo ?? null,
    criadoEm: linha.criado_em ?? null,
  }));
}

// Identifica o plano baixado no CSV (id -> código novo).
export function hashDoPlano(itens: Pick<ItemPlano, "id" | "codigoNovo">[]): string {
  return createHash("sha256").update(conteudoDoPlano(itens)).digest("hex");
}

export async function simularRenumeracao(banco: Banco) {
  const plano = calcularPlano(await lerImoveisParaCodigo(banco));
  return { ...plano, hash: hashDoPlano(plano.itens) };
}

export interface ResultadoRenumeracao {
  trocados: number;
  jaCertos: number;
  erros: string[];
}

const EM_PARALELO = 10;

async function emLotes<T>(itens: T[], tarefa: (item: T) => Promise<string | null>): Promise<string[]> {
  const erros: string[] = [];
  for (let i = 0; i < itens.length; i += EM_PARALELO) {
    const resultados = await Promise.all(itens.slice(i, i + EM_PARALELO).map(tarefa));
    erros.push(...resultados.filter((erro): erro is string => erro !== null));
  }
  return erros;
}

// Troca em duas fases: (1) quem vai mudar recebe um código provisório único
// (TMP-<id>), liberando os códigos finais; (2) cada um recebe o código final.
// Só a coluna `codigo` é gravada. Rodar de novo termina uma troca
// interrompida: o estado final vem sempre da ordem de cadastro.
export async function executarRenumeracao(banco: Banco, itens: ItemPlano[]): Promise<ResultadoRenumeracao> {
  const mudam = itens.filter((item) => item.muda);
  const gravar = async (id: string, codigo: string) => {
    const { error } = await banco.from("imoveis").update({ codigo }).eq("id", id);
    return error ? `${id}: ${error.message}` : null;
  };

  const errosFase1 = await emLotes(
    mudam.filter((item) => item.codigoAtual !== null),
    (item) => gravar(item.id, codigoTemporario(item.id))
  );
  const errosFase2 = await emLotes(mudam, async (item) => {
    const erro = await gravar(item.id, item.codigoNovo);
    return erro ? `${item.codigoNovo} (${item.titulo}): ${erro.split(": ").slice(1).join(": ")}` : null;
  });

  return {
    trocados: mudam.length - errosFase2.length,
    jaCertos: itens.length - mudam.length,
    erros: [...errosFase1.map((erro) => `Código provisório ${erro}`), ...errosFase2],
  };
}
