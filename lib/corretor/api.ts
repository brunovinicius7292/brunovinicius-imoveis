// Infraestrutura da API /api/corretor/v1: autenticação por chave, limite de
// requisições, respostas sem cache e formato dos registros.

import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import type { Banco } from "@/lib/corretor/repositorio";
import { Cliente } from "@/lib/types/cliente";
import { Imovel } from "@/lib/types/imovel";
import { obterUrlImovel } from "@/lib/utils/site";
import { normalizarWhatsapp } from "@/lib/utils/whatsapp";

export function responder(corpo: unknown, status = 200, extras: Record<string, string> = {}) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      ...extras,
    },
  });
}

export class ErroApi extends Error {
  constructor(
    public status: number,
    public corpo: Record<string, unknown>
  ) {
    super(String(corpo.erro));
  }
}

export const naoEncontrado = () => new ErroApi(404, { erro: "não encontrado" });
export const invalido = (detalhes: Record<string, string>) =>
  new ErroApi(400, { erro: "dados inválidos", detalhes });

// Compara os resumos SHA-256 para que timingSafeEqual receba sempre o mesmo
// tamanho. Sem CORRETOR_API_KEY configurada, ninguém entra.
export function chaveValida(autorizacao: string | null): boolean {
  const esperada = process.env.CORRETOR_API_KEY?.trim();
  const recebida = autorizacao?.match(/^Bearer (.+)$/)?.[1];
  if (!esperada || !recebida) return false;

  const resumo = (valor: string) => createHash("sha256").update(valor).digest();
  return timingSafeEqual(resumo(recebida), resumo(esperada));
}

// Limite simples em memória (por instância do servidor): por IP antes da
// autenticação, para frear tentativa de adivinhar a chave, e por chave depois.
const JANELA_MS = 60_000;
export const LIMITE_POR_IP = 60;
export const LIMITE_POR_CHAVE = 120;
const contadores = new Map<string, { inicio: number; total: number }>();

export function dentroDoLimite(identificador: string, limite: number, agora = Date.now()) {
  if (contadores.size > 5000) contadores.clear();

  const atual = contadores.get(identificador);
  if (!atual || agora - atual.inicio >= JANELA_MS) {
    contadores.set(identificador, { inicio: agora, total: 1 });
    return true;
  }
  atual.total += 1;
  return atual.total <= limite;
}

export function zerarLimites() {
  contadores.clear();
}

type Contexto = { params: { id?: string } };

export function rota(
  tratar: (requisicao: Request, banco: Banco, contexto: Contexto) => Promise<Response>
) {
  return async (requisicao: Request, contexto: Contexto) => {
    const ip =
      requisicao.headers.get("x-real-ip") ??
      requisicao.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
      "desconhecido";
    const excedido = () => responder({ erro: "muitas requisições" }, 429, { "Retry-After": "60" });

    if (!dentroDoLimite(`ip:${ip}`, LIMITE_POR_IP)) return excedido();
    if (!chaveValida(requisicao.headers.get("authorization"))) {
      return responder({ erro: "não autorizado" }, 401);
    }
    if (!dentroDoLimite("chave", LIMITE_POR_CHAVE)) return excedido();

    try {
      return await tratar(requisicao, createSupabaseServiceClient() as unknown as Banco, contexto);
    } catch (erro) {
      if (erro instanceof ErroApi) return responder(erro.corpo, erro.status);
      // Só a mensagem do banco; nunca cabeçalhos nem variáveis de ambiente.
      console.error("Erro na API do corretor:", (erro as Error).message);
      return responder({ erro: "erro interno" }, 500);
    }
  };
}

export async function lerCorpo(requisicao: Request): Promise<Record<string, unknown>> {
  const texto = await requisicao.text();
  if (texto.length > 50_000) throw new ErroApi(413, { erro: "corpo grande demais" });

  let corpo: unknown;
  try {
    corpo = JSON.parse(texto);
  } catch {
    throw invalido({ corpo: "JSON inválido" });
  }
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) {
    throw invalido({ corpo: "envie um objeto JSON" });
  }
  return corpo as Record<string, unknown>;
}

// Separa a flag de controle dos campos do registro.
export async function lerCorpoCriacao(requisicao: Request) {
  const { confirmar_duplicado, ...campos } = await lerCorpo(requisicao);
  if (confirmar_duplicado !== undefined && typeof confirmar_duplicado !== "boolean") {
    throw invalido({ confirmar_duplicado: "deve ser true ou false" });
  }
  return { campos, confirmar: confirmar_duplicado === true };
}

// Rejeita parâmetro de consulta desconhecido (um filtro digitado errado não
// pode parecer que funcionou).
export function lerParametros(requisicao: Request, permitidos: string[]) {
  const parametros = new URL(requisicao.url).searchParams;
  for (const nome of parametros.keys()) {
    if (!permitidos.includes(nome)) throw invalido({ [nome]: "parâmetro desconhecido" });
  }

  const texto = (nome: string) => {
    const valor = parametros.get(nome)?.trim();
    if (valor && valor.length > 200) throw invalido({ [nome]: "texto longo demais" });
    return valor || undefined;
  };
  const numero = (nome: string, { inteiro = false } = {}) => {
    const valor = texto(nome);
    if (valor === undefined) return undefined;
    const n = Number(valor);
    if (!Number.isFinite(n) || n < 0 || (inteiro && !Number.isInteger(n))) {
      throw invalido({ [nome]: "número inválido" });
    }
    return n;
  };

  return { texto, numero };
}

export const PARAMETROS_PAGINA = ["limit", "offset", "desde"];

// `desde` aceita AAAA-MM-DD (meia-noite no horário da Bahia) ou data ISO completa.
export function lerPagina(parametros: ReturnType<typeof lerParametros>) {
  const limit = parametros.numero("limit", { inteiro: true }) ?? 20;
  const offset = parametros.numero("offset", { inteiro: true }) ?? 0;
  if (limit < 1 || limit > 100) throw invalido({ limit: "use um valor de 1 a 100" });

  let desde: string | undefined;
  const informado = parametros.texto("desde");
  if (informado) {
    const data = /^\d{4}-\d{2}-\d{2}$/.test(informado) ? `${informado}T00:00:00-03:00` : informado;
    const corte = /^\d{4}-\d{2}-\d{2}T/.test(data) ? Date.parse(data) : NaN;
    if (Number.isNaN(corte)) throw invalido({ desde: "use AAAA-MM-DD ou data ISO 8601" });
    desde = new Date(corte).toISOString();
  }

  return { limit, offset, desde };
}

// Recorte em memória, para as listas que não são paginadas na consulta.
export function paginar<T extends { criadoEm?: string }>(
  itens: T[],
  parametros: ReturnType<typeof lerParametros>
) {
  const { limit, offset, desde } = lerPagina(parametros);
  const filtrados = desde
    ? itens.filter((item) => item.criadoEm && Date.parse(item.criadoEm) >= Date.parse(desde))
    : itens;

  return { itens: filtrados.slice(offset, offset + limit), total: filtrados.length, limit, offset };
}

export function formatarClienteApi(cliente: Cliente) {
  return {
    id: cliente.id,
    nome: cliente.nome,
    whatsapp: cliente.whatsapp,
    whatsapp_normalizado: normalizarWhatsapp(cliente.whatsapp),
    finalidade: cliente.finalidade,
    interesse_tipos: cliente.interesseTipos,
    valor_min: cliente.valorMin ?? null,
    valor_max: cliente.valorMax ?? null,
    forma_pagamento: cliente.formaPagamento,
    quartos_min: cliente.quartosMin,
    vagas_min: cliente.vagasMin,
    financiamento: cliente.financiamento,
    temperatura: cliente.temperatura,
    observacoes: cliente.observacoes ?? null,
    momento: cliente.momento,
    motivo_encerramento: cliente.motivoEncerramento ?? null,
    created_at: cliente.criadoEm,
  };
}

export function formatarImovelApi(imovel: Imovel) {
  return {
    id: imovel.id,
    codigo: imovel.codigo ?? null,
    titulo: imovel.titulo,
    descricao: imovel.descricao ?? null,
    tipo: imovel.tipo,
    finalidade: imovel.finalidade,
    preco: imovel.preco,
    preco_aluguel: imovel.precoAluguel ?? null,
    aceita_financiamento: imovel.aceitaFinanciamento ?? false,
    cidade: imovel.cidade,
    bairro: imovel.bairro,
    quartos: imovel.quartos,
    banheiros: imovel.banheiros,
    vagas: imovel.vagas,
    area_m2: imovel.areaM2,
    destaque: imovel.destaque ?? false,
    publicado: imovel.publicado === true,
    status: imovel.status,
    slug: imovel.slug,
    link_publico: imovel.publicado === true ? obterUrlImovel(imovel.slug) : null,
    foto_capa_url: imovel.fotoCapaUrl || null,
    video_youtube_url: imovel.videoYoutubeUrl ?? null,
    created_at: imovel.criadoEm,
  };
}
