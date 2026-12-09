// Código automático do imóvel: PREFIXO da categoria + número sequencial com
// no mínimo 3 dígitos (AP001 ... AP999, AP1000). Módulo puro, único lugar com
// o mapeamento categoria -> prefixo.
//
// A categoria (`tipo`) é texto livre: é reconhecida ignorando maiúsculas,
// minúsculas, acentos, espaços extras e o plural mais comum.

import { semAcentos } from "@/lib/corretor/busca";

export const PREFIXO_GENERICO = "IM";
export const DIGITOS_MINIMOS = 3;

// Prefixos pedidos pelo Bruno e, marcados como "sugerido", os propostos para
// as outras categorias do cadastro. Chave: categoria normalizada.
export const PREFIXOS: Record<string, { prefixo: string; rotulo: string; sugerido?: true }> = {
  apartamento: { prefixo: "AP", rotulo: "Apartamento" },
  casa: { prefixo: "CA", rotulo: "Casa" },
  "ponto comercial": { prefixo: "PC", rotulo: "Ponto Comercial" },
  "sala comercial": { prefixo: "SC", rotulo: "Sala Comercial" },
  "predio inteiro": { prefixo: "PI", rotulo: "Prédio Inteiro" },
  terreno: { prefixo: "TE", rotulo: "Terreno" },
  loja: { prefixo: "LO", rotulo: "Loja", sugerido: true },
  galpao: { prefixo: "GA", rotulo: "Galpão", sugerido: true },
  lancamentos: { prefixo: "LA", rotulo: "Lançamentos", sugerido: true },
};

// Variações de grafia que significam a mesma categoria.
const SINONIMOS: Record<string, string> = {
  apartamentos: "apartamento",
  casas: "casa",
  "pontos comerciais": "ponto comercial",
  "salas comerciais": "sala comercial",
  "predios inteiros": "predio inteiro",
  terrenos: "terreno",
  lojas: "loja",
  galpoes: "galpao",
  lancamento: "lancamentos",
};

export function normalizarCategoria(tipo: string | null | undefined): string {
  const chave = semAcentos(tipo ?? "");
  return SINONIMOS[chave] ?? chave;
}

// Prefixo da categoria; categoria sem prefixo definido usa o genérico (IM).
export function prefixoDaCategoria(tipo: string | null | undefined): string {
  return PREFIXOS[normalizarCategoria(tipo)]?.prefixo ?? PREFIXO_GENERICO;
}

export function temPrefixoDefinido(tipo: string | null | undefined): boolean {
  return normalizarCategoria(tipo) in PREFIXOS;
}

export function formatarCodigo(prefixo: string, numero: number): string {
  return `${prefixo}${String(numero).padStart(DIGITOS_MINIMOS, "0")}`;
}

// Número de um código do prefixo (maiúsculas ou minúsculas, espaços nas
// pontas). Qualquer quantidade de dígitos conta, para nunca repetir número.
export function numeroDoCodigo(codigo: string | null | undefined, prefixo: string): number | null {
  const encontrado = (codigo ?? "").trim().toUpperCase().match(/^([A-Z]{2})(\d+)$/);
  if (!encontrado || encontrado[1] !== prefixo) return null;
  const numero = Number(encontrado[2]);
  return Number.isSafeInteger(numero) ? numero : null;
}

// Próximo código do prefixo: o maior número existente + 1.
export function proximoCodigoDaLista(prefixo: string, codigosExistentes: (string | null | undefined)[]): string {
  let maior = 0;
  for (const codigo of codigosExistentes) {
    const numero = numeroDoCodigo(codigo, prefixo);
    if (numero !== null && numero > maior) maior = numero;
  }
  return formatarCodigo(prefixo, maior + 1);
}

// Chave usada para comparar códigos (o índice único do banco usa a mesma).
export function chaveCodigo(codigo: string | null | undefined): string {
  return (codigo ?? "").trim().toUpperCase();
}

// Regex do PostgREST (imatch) para achar um código exato, ignorando
// maiúsculas e espaços nas pontas.
export function regexCodigoExato(codigo: string): string {
  return `^\\s*${codigo.trim().replace(/[\\^$.|?*+()[\]{}]/g, "\\$&")}\\s*$`;
}
