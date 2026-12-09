// Consulta filtrada e ordenada de imóveis, usada pela tela do corretor e pela
// API. Tudo é filtrado e ordenado no banco.
//
// Regra de venda e aluguel — os dois preços nunca são comparados entre si:
//   - venda: finalidade "venda" ou "venda_aluguel", pela coluna `preco`;
//   - aluguel: finalidade "aluguel" pela coluna `preco`, e "venda_aluguel"
//     pela coluna `preco_aluguel`;
//   - sem finalidade, `agrupar` devolve o grupo de venda seguido do de
//     aluguel (um imóvel com os dois preços pode aparecer nos dois);
//   - sem finalidade e sem agrupar, cada imóvel aparece uma vez e a faixa de
//     preço vale se qualquer um dos preços dele estiver dentro.

import "server-only";
import type { Banco } from "@/lib/corretor/repositorio";
import type { FiltrosImovel, FinalidadeBusca } from "@/lib/corretor/filtros-imoveis";
import { semAcentos } from "@/lib/corretor/busca";
import { mapRowParaImovelAdmin } from "@/lib/supabase/imoveis-admin";
import { Finalidade, Imovel } from "@/lib/types/imovel";

type ColunaPreco = "preco" | "preco_aluguel";

// Cada fonte é uma consulta em que o preço relevante está numa coluna só.
interface Fonte {
  finalidades?: Finalidade[];
  colunaPreco?: ColunaPreco; // ausente: lista única sem finalidade
}

const FONTES: Record<FinalidadeBusca, Fonte[]> = {
  venda: [{ finalidades: ["venda", "venda_aluguel"], colunaPreco: "preco" }],
  aluguel: [
    { finalidades: ["aluguel"], colunaPreco: "preco" },
    { finalidades: ["venda_aluguel"], colunaPreco: "preco_aluguel" },
  ],
};

const LINHAS_POR_CONSULTA = 1000; // teto do Supabase

const VARIANTES: Record<string, string> = {
  a: "aáàâãäAÁÀÂÃÄ",
  c: "cçCÇ",
  e: "eéèêëEÉÈÊË",
  i: "iíìîïIÍÌÎÏ",
  n: "nñNÑ",
  o: "oóòôõöOÓÒÔÕÖ",
  u: "uúùûüUÚÙÛÜ",
};

// Expressão regular que ignora acentos sem depender de extensão no banco.
export function regexSemAcentos(texto: string): string {
  return Array.from(semAcentos(texto), (letra) => {
    if (VARIANTES[letra]) return `[${VARIANTES[letra]}]`;
    if (letra === " ") return "\\s+";
    return letra.replace(/[\\^$.|?*+()[\]{}]/, "\\$&");
  }).join("");
}

// Valor entre aspas para usar dentro de or(...) do PostgREST.
function entreAspas(valor: string): string {
  return `"${valor.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

// "250000", "250.000", "R$ 250.000,00" -> 250000; outro texto -> null.
function precoDigitado(q: string): number | null {
  if (!/^(r\$)?\s*[\d.\s]+(,\d{1,2})?$/i.test(q)) return null;
  const digitos = q.replace(/,\d{1,2}$/, "").replace(/\D/g, "");
  return digitos.length >= 3 && digitos.length <= 12 ? Number(digitos) : null;
}

// Busca livre: título, bairro, código ou preço exato (de venda ou de aluguel).
function condicoesDaBusca(q: string): string {
  const padrao = entreAspas(regexSemAcentos(q));
  const condicoes = ["titulo", "bairro", "codigo"].map((coluna) => `${coluna}.imatch.${padrao}`);

  const preco = precoDigitado(q);
  if (preco != null) {
    for (const coluna of ["preco", "preco_aluguel"]) {
      condicoes.push(`and(${coluna}.gte.${preco - 0.5},${coluna}.lt.${preco + 0.5})`);
    }
  }
  return condicoes.join(",");
}

function faixa(coluna: ColunaPreco, { precoMin, precoMax }: FiltrosImovel): string {
  return [
    precoMin != null ? `${coluna}.gte.${precoMin}` : null,
    precoMax != null ? `${coluna}.lte.${precoMax}` : null,
  ]
    .filter(Boolean)
    .join(",");
}

function montarConsulta(
  banco: Banco,
  filtros: FiltrosImovel,
  fonte: Fonte,
  desde: string | undefined,
  contar: boolean
) {
  let consulta: any = banco
    .from("imoveis")
    .select("*, imovel_fotos(url, ordem)", contar ? { count: "exact" } : undefined);

  if (fonte.finalidades) consulta = consulta.in("finalidade", fonte.finalidades);
  if (filtros.publicado === true) consulta = consulta.eq("publicado", true);
  if (filtros.publicado === false) consulta = consulta.not("publicado", "is", true);
  if (filtros.portais) consulta = consulta.eq("anunciar_portais", true);
  if (filtros.bairro) {
    consulta = consulta.filter("bairro", "imatch", regexSemAcentos(filtros.bairro));
  }
  if (filtros.categoria) {
    consulta = consulta.filter("tipo", "imatch", `^\\s*${regexSemAcentos(filtros.categoria)}\\s*$`);
  }
  if (filtros.quartosMin != null) consulta = consulta.gte("quartos", filtros.quartosMin);
  if (filtros.vagasMin != null) consulta = consulta.gte("vagas", filtros.vagasMin);

  if (filtros.precoMin != null || filtros.precoMax != null) {
    if (fonte.colunaPreco) {
      if (filtros.precoMin != null) consulta = consulta.gte(fonte.colunaPreco, filtros.precoMin);
      if (filtros.precoMax != null) consulta = consulta.lte(fonte.colunaPreco, filtros.precoMax);
    } else {
      // `preco` é o preço de venda ou, em imóvel só de aluguel, o do aluguel.
      consulta = consulta.or(
        `and(${faixa("preco", filtros)}),` +
          `and(finalidade.eq.venda_aluguel,${faixa("preco_aluguel", filtros)})`
      );
    }
  }

  const q = filtros.q?.trim();
  if (q) consulta = consulta.or(condicoesDaBusca(q));
  if (desde) consulta = consulta.gte("criado_em", desde);

  if (filtros.ordem !== "recentes") {
    consulta = consulta.order(fonte.colunaPreco ?? "preco", {
      ascending: filtros.ordem === "preco_asc",
      nullsFirst: false,
    });
  }
  return consulta.order("criado_em", { ascending: false }).order("id");
}

// As primeiras `quantidade` linhas de uma fonte e o total que ela tem.
async function lerFonte(
  banco: Banco,
  filtros: FiltrosImovel,
  fonte: Fonte,
  desde: string | undefined,
  quantidade: number
) {
  const linhas: any[] = [];
  let total = 0;

  while (linhas.length < quantidade) {
    const inicio = linhas.length;
    const fim = Math.min(inicio + LINHAS_POR_CONSULTA, quantidade) - 1;
    const { data, count, error } = await montarConsulta(
      banco,
      filtros,
      fonte,
      desde,
      inicio === 0
    ).range(inicio, fim);
    if (error) throw new Error(error.message);
    if (inicio === 0) total = count ?? 0;
    linhas.push(...(data ?? []));
    if (!data || data.length < fim - inicio + 1) break;
  }

  return { linhas, total };
}

// Intercala fontes já ordenadas pelo banco, com o mesmo critério usado lá.
function intercalar(
  partes: { fonte: Fonte; linhas: any[] }[],
  ordem: FiltrosImovel["ordem"]
): any[] {
  if (partes.length === 1) return partes[0].linhas;

  const sinal = ordem === "preco_desc" ? -1 : 1;
  return partes
    .flatMap(({ fonte, linhas }) =>
      linhas.map((linha) => {
        const bruto = linha[fonte.colunaPreco ?? "preco"];
        return { linha, preco: bruto == null ? null : Number(bruto) };
      })
    )
    .sort((a, b) => {
      if (ordem !== "recentes" && a.preco !== b.preco) {
        if (a.preco == null) return 1;
        if (b.preco == null) return -1;
        return (a.preco - b.preco) * sinal;
      }
      return (
        Date.parse(b.linha.criado_em) - Date.parse(a.linha.criado_em) ||
        String(a.linha.id).localeCompare(String(b.linha.id))
      );
    })
    .map(({ linha }) => linha);
}

export interface ItemBusca {
  grupo?: FinalidadeBusca; // de qual preço se trata; ausente na lista única
  imovel: Imovel;
}

export interface OpcoesBusca {
  agrupar: boolean; // só tem efeito sem finalidade escolhida
  desde?: string; // data ISO: cadastrados a partir dela
  pagina?: { limit: number; offset: number };
}

// `total` conta as linhas do resultado: no modo agrupado, um imóvel presente
// nos dois grupos conta duas vezes.
export async function buscarImoveis(
  banco: Banco,
  filtros: FiltrosImovel,
  { agrupar, desde, pagina }: OpcoesBusca
): Promise<{ itens: ItemBusca[]; total: number }> {
  const grupos: (FinalidadeBusca | undefined)[] = filtros.finalidade
    ? [filtros.finalidade]
    : agrupar
      ? ["venda", "aluguel"]
      : [undefined];
  const quantidade = pagina ? pagina.offset + pagina.limit : Infinity;

  const resultados = await Promise.all(
    grupos.map(async (grupo) => {
      const fontes = grupo ? FONTES[grupo] : [{}];
      const partes = await Promise.all(
        fontes.map(async (fonte: Fonte) => ({
          fonte,
          ...(await lerFonte(banco, filtros, fonte, desde, quantidade)),
        }))
      );
      return {
        total: partes.reduce((soma, parte) => soma + parte.total, 0),
        itens: intercalar(partes, filtros.ordem).map((linha) => ({ grupo, linha })),
      };
    })
  );

  let selecionados = resultados.flatMap((r) => r.itens);
  if (pagina) selecionados = selecionados.slice(pagina.offset, quantidade);

  return {
    total: resultados.reduce((soma, r) => soma + r.total, 0),
    itens: selecionados.map(({ grupo, linha }) => ({
      grupo,
      imovel: mapRowParaImovelAdmin(linha, banco),
    })),
  };
}
