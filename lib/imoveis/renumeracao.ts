// Plano da renumeração de TODOS os imóveis (módulo puro). O resultado final é
// sempre calculado da ordem de cadastro (mais antigo primeiro, desempate por
// id), por prefixo — então rodar de novo, mesmo depois de uma interrupção,
// chega ao mesmo estado final.

import {
  chaveCodigo,
  formatarCodigo,
  normalizarCategoria,
  prefixoDaCategoria,
  temPrefixoDefinido,
} from "@/lib/imoveis/codigo";

export interface ImovelParaCodigo {
  id: string;
  titulo: string;
  tipo: string;
  codigo: string | null;
  criadoEm: string | null;
}

export interface ItemPlano {
  id: string;
  titulo: string;
  tipo: string;
  prefixo: string;
  codigoAtual: string | null;
  codigoNovo: string;
  muda: boolean;
}

export interface ResumoPlano {
  total: number;
  porPrefixo: { prefixo: string; quantidade: number }[];
  comCodigo: number;
  mudam: number;
  jaCertos: number;
  categoriasSemPrefixo: { categoria: string; quantidade: number }[];
  repetidosHoje: { codigo: string; quantidade: number }[];
}

// Código provisório usado no meio da troca (nunca parece um código final).
export const PREFIXO_TEMPORARIO = "TMP-";
export const codigoTemporario = (id: string) => `${PREFIXO_TEMPORARIO}${id}`;

function compararCadastro(a: ImovelParaCodigo, b: ImovelParaCodigo): number {
  const ta = a.criadoEm ? Date.parse(a.criadoEm) : NaN;
  const tb = b.criadoEm ? Date.parse(b.criadoEm) : NaN;
  if (Number.isNaN(ta) !== Number.isNaN(tb)) return Number.isNaN(ta) ? 1 : -1; // sem data por último
  if (!Number.isNaN(ta) && ta !== tb) return ta - tb;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function calcularPlano(imoveis: ImovelParaCodigo[]): { itens: ItemPlano[]; resumo: ResumoPlano } {
  const contadores = new Map<string, number>();
  const itens = [...imoveis].sort(compararCadastro).map((imovel): ItemPlano => {
    const prefixo = prefixoDaCategoria(imovel.tipo);
    const numero = (contadores.get(prefixo) ?? 0) + 1;
    contadores.set(prefixo, numero);
    const codigoNovo = formatarCodigo(prefixo, numero);
    // Exatamente igual (sem espaços nem minúsculas): senão também é trocado.
    const codigoAtual = imovel.codigo ?? null;
    return {
      id: imovel.id,
      titulo: imovel.titulo,
      tipo: imovel.tipo,
      prefixo,
      codigoAtual,
      codigoNovo,
      muda: codigoAtual !== codigoNovo,
    };
  });

  const semPrefixo = new Map<string, number>();
  for (const imovel of imoveis) {
    if (!temPrefixoDefinido(imovel.tipo)) {
      const rotulo = imovel.tipo?.trim() || "(sem categoria)";
      const chave = normalizarCategoria(rotulo);
      const atual = [...semPrefixo.keys()].find((k) => normalizarCategoria(k) === chave) ?? rotulo;
      semPrefixo.set(atual, (semPrefixo.get(atual) ?? 0) + 1);
    }
  }

  const repetidos = new Map<string, number>();
  for (const imovel of imoveis) {
    const chave = chaveCodigo(imovel.codigo);
    if (chave) repetidos.set(chave, (repetidos.get(chave) ?? 0) + 1);
  }

  const mudam = itens.filter((item) => item.muda).length;
  return {
    itens,
    resumo: {
      total: itens.length,
      porPrefixo: [...contadores]
        .map(([prefixo, quantidade]) => ({ prefixo, quantidade }))
        .sort((a, b) => a.prefixo.localeCompare(b.prefixo)),
      comCodigo: imoveis.filter((imovel) => chaveCodigo(imovel.codigo)).length,
      mudam,
      jaCertos: itens.length - mudam,
      categoriasSemPrefixo: [...semPrefixo].map(([categoria, quantidade]) => ({ categoria, quantidade })),
      repetidosHoje: [...repetidos]
        .filter(([, quantidade]) => quantidade > 1)
        .map(([codigo, quantidade]) => ({ codigo, quantidade })),
    },
  };
}

// Conteúdo que identifica o estado final do plano (id -> código novo). Não
// inclui o código atual: depois de uma interrupção o mesmo arquivo continua
// valendo para terminar a troca.
export function conteudoDoPlano(itens: Pick<ItemPlano, "id" | "codigoNovo">[]): string {
  return itens
    .map((item) => `${item.id};${item.codigoNovo}`)
    .sort()
    .join("\n");
}

function celulaCsv(valor: string | null): string {
  const texto = valor ?? "";
  return /[";\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

// CSV de referência (separador ";" e BOM, para abrir certo no Excel em
// português).
export function gerarCsvReferencia(itens: ItemPlano[]): string {
  const linhas = [
    "id;titulo;codigo_antigo;codigo_novo",
    ...itens.map((item) =>
      [item.id, item.titulo, item.codigoAtual, item.codigoNovo].map(celulaCsv).join(";")
    ),
  ];
  return `﻿${linhas.join("\r\n")}\r\n`;
}
