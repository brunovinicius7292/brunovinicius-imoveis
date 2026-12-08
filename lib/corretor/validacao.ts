// Validação de entrada de clientes e imóveis, compartilhada pela API e pelas
// telas do corretor. Os nomes dos campos são os das colunas do banco, então o
// objeto validado vai direto para insert/update. Campo desconhecido é erro.

import { ehLinkYoutubeValido } from "@/lib/utils/youtube";

export type Linha = Record<string, unknown>;

export type Validacao =
  | { ok: true; linha: Linha }
  | { ok: false; erros: Record<string, string> };

// Devolve { valor } quando válido ou { erro } quando não.
type Regra = (valor: unknown) => { valor: unknown } | { erro: string };

const falha = (erro: string) => ({ erro });

function texto(max: number, { obrigatorio = false } = {}): Regra {
  return (valor) => {
    if (!obrigatorio && valor === null) return { valor: null };
    if (typeof valor !== "string") return falha("deve ser um texto");
    const limpo = valor.trim();
    if (obrigatorio && !limpo) return falha("é obrigatório");
    if (limpo.length > max) return falha(`aceita no máximo ${max} caracteres`);
    return { valor: limpo || null };
  };
}

function numero({ nulo = false, inteiro = false, max = 1e10 } = {}): Regra {
  return (valor) => {
    if (nulo && valor === null) return { valor: null };
    if (typeof valor !== "number" || !Number.isFinite(valor)) return falha("deve ser um número");
    if (inteiro && !Number.isInteger(valor)) return falha("deve ser um número inteiro");
    if (valor < 0 || valor > max) return falha(`deve estar entre 0 e ${max}`);
    return { valor };
  };
}

function opcao(...opcoes: (string | number)[]): Regra {
  return (valor) =>
    opcoes.includes(valor as string | number)
      ? { valor }
      : falha(`deve ser um destes: ${opcoes.join(", ")}`);
}

const booleano: Regra = (valor) =>
  typeof valor === "boolean" ? { valor } : falha("deve ser true ou false");

const whatsapp: Regra = (valor) => {
  if (typeof valor !== "string") return falha("deve ser um texto");
  const limpo = valor.trim();
  const digitos = limpo.replace(/\D/g, "");
  if (limpo.length > 30 || digitos.length < 8 || digitos.length > 15) {
    return falha("informe um número com 8 a 15 dígitos");
  }
  return { valor: limpo };
};

const listaDeTipos: Regra = (valor) => {
  if (
    !Array.isArray(valor) ||
    valor.length > 20 ||
    !valor.every((item) => typeof item === "string" && item.trim() && item.length <= 60)
  ) {
    return falha("deve ser uma lista de até 20 textos curtos");
  }
  return { valor: valor.map((item: string) => item.trim()) };
};

// Mesma regra do formulário do admin (ehLinkYoutubeValido). Vazio remove.
const youtube: Regra = (valor) => {
  if (valor === null) return { valor: null };
  if (typeof valor !== "string") return falha("link do YouTube inválido");
  const limpo = valor.trim();
  if (!limpo) return { valor: null };
  if (limpo.length > 300 || !ehLinkYoutubeValido(limpo)) return falha("link do YouTube inválido");
  return { valor: limpo };
};

const REGRAS_CLIENTE: Record<string, Regra> = {
  nome: texto(120, { obrigatorio: true }),
  whatsapp,
  finalidade: opcao("venda", "aluguel"),
  interesse_tipos: listaDeTipos,
  valor_min: numero({ nulo: true }),
  valor_max: numero({ nulo: true }),
  forma_pagamento: opcao("a_vista", "financiado", "indefinido"),
  quartos_min: opcao(0, 1, 2, 3),
  vagas_min: opcao(0, 1, 2),
  financiamento: opcao("precisa_aceita", "nao_aceita", "indiferente"),
  temperatura: opcao("frio", "morno", "quente"),
  observacoes: texto(5000),
};

const REGRAS_IMOVEL: Record<string, Regra> = {
  codigo: texto(50),
  titulo: texto(200, { obrigatorio: true }),
  descricao: texto(10000),
  finalidade: opcao("venda", "aluguel", "venda_aluguel"),
  tipo: texto(100, { obrigatorio: true }),
  cidade: texto(100, { obrigatorio: true }),
  bairro: texto(100, { obrigatorio: true }),
  preco: numero(),
  preco_aluguel: numero({ nulo: true }),
  quartos: numero({ inteiro: true, max: 100 }),
  banheiros: numero({ inteiro: true, max: 100 }),
  vagas: numero({ inteiro: true, max: 100 }),
  area_m2: numero(),
  aceita_financiamento: booleano,
  destaque: booleano,
  publicado: booleano,
  video_youtube_url: youtube,
};

export const CAMPOS_CLIENTE = Object.keys(REGRAS_CLIENTE);
export const CAMPOS_IMOVEL = Object.keys(REGRAS_IMOVEL);

function validar(
  entrada: unknown,
  regras: Record<string, Regra>,
  obrigatorios: string[]
): Validacao {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
    return { ok: false, erros: { corpo: "envie um objeto JSON" } };
  }

  const erros: Record<string, string> = {};
  const linha: Linha = {};

  for (const [campo, valor] of Object.entries(entrada)) {
    if (!Object.prototype.hasOwnProperty.call(regras, campo)) {
      erros[campo] = "campo desconhecido";
      continue;
    }
    if (valor === undefined) continue;
    const resultado = regras[campo](valor);
    if ("erro" in resultado) erros[campo] = resultado.erro;
    else linha[campo] = resultado.valor;
  }

  for (const campo of obrigatorios) {
    if (!(campo in linha) && !erros[campo]) erros[campo] = "é obrigatório";
  }

  return Object.keys(erros).length ? { ok: false, erros } : { ok: true, linha };
}

// `atual` é o registro já salvo (PATCH): as regras que cruzam campos olham o
// resultado final, não só o que veio na requisição.
export function validarCliente(entrada: unknown, atual?: Linha): Validacao {
  const resultado = validar(entrada, REGRAS_CLIENTE, atual ? [] : ["nome", "whatsapp", "finalidade"]);
  if (!resultado.ok) return resultado;

  const final = { ...atual, ...resultado.linha };
  if (final.valor_min != null && final.valor_max != null && Number(final.valor_min) > Number(final.valor_max)) {
    return { ok: false, erros: { valor_min: "não pode ser maior que valor_max" } };
  }
  return resultado;
}

export function validarImovel(entrada: unknown, atual?: Linha): Validacao {
  const resultado = validar(
    entrada,
    REGRAS_IMOVEL,
    atual ? [] : ["titulo", "finalidade", "tipo", "bairro", "preco"]
  );
  if (!resultado.ok) return resultado;

  const final = { ...atual, ...resultado.linha };
  if (final.finalidade === "venda_aluguel" && final.preco_aluguel == null) {
    return { ok: false, erros: { preco_aluguel: "é obrigatório em venda_aluguel" } };
  }
  return resultado;
}
