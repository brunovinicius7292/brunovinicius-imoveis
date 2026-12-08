// @vitest-environment node
import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";
import { criarSupabaseFake, SupabaseFake } from "@/test/fakeSupabaseClient";
import { buscarImoveis, OpcoesBusca } from "@/lib/corretor/consulta-imoveis";
import type { FiltrosImovel } from "@/lib/corretor/filtros-imoveis";

let fake: SupabaseFake;

function linha(id: string, dia: number, extra: Record<string, unknown>) {
  return {
    id,
    titulo: id,
    tipo: "Casa",
    finalidade: "venda",
    preco: 0,
    preco_aluguel: null,
    cidade: "Itabuna",
    bairro: "Centro",
    quartos: 2,
    vagas: 1,
    publicado: true,
    criado_em: `2026-05-${String(dia).padStart(2, "0")}T12:00:00Z`,
    ...extra,
  };
}

beforeEach(() => {
  fake = criarSupabaseFake();
  fake.db.imoveis = [
    linha("v200", 1, { preco: 200000, quartos: 1, vagas: 0 }),
    linha("v500", 2, { preco: 500000, quartos: 4, vagas: 3, tipo: "apartamento" }),
    linha("v300", 3, { preco: 300000, quartos: 3, vagas: 2, bairro: "São Caetano" }),
    linha("a900", 4, { finalidade: "aluguel", preco: 900 }),
    linha("a2000", 5, { finalidade: "aluguel", preco: 2000, publicado: false }),
    // venda por 400 mil, aluguel por 1.500
    linha("dois", 6, { finalidade: "venda_aluguel", preco: 400000, preco_aluguel: 1500 }),
  ];
});

async function buscar(
  filtros: Partial<FiltrosImovel>,
  opcoes: Partial<OpcoesBusca> = {}
) {
  const { itens, total } = await buscarImoveis(
    fake.client as any,
    { ordem: "recentes", ...filtros },
    { agrupar: true, ...opcoes }
  );
  const doGrupo = (grupo?: string) =>
    itens.filter((i) => i.grupo === grupo).map((i) => i.imovel.id);
  return { ids: itens.map((i) => i.imovel.id), doGrupo, total };
}

describe("faixa de preço", () => {
  it.each([
    ["só mínimo", { precoMin: 300000 }, ["dois", "v300", "v500"]],
    ["só máximo", { precoMax: 300000 }, ["v300", "v200"]],
    ["os dois", { precoMin: 250000, precoMax: 450000 }, ["dois", "v300"]],
  ])("%s, em venda", async (_nome, faixa, esperado) => {
    expect((await buscar({ finalidade: "venda", ...faixa })).ids).toEqual(esperado);
  });

  it.each([
    ["só mínimo", { precoMin: 1500 }, ["dois", "a2000"]],
    ["só máximo", { precoMax: 1500 }, ["dois", "a900"]],
    ["os dois", { precoMin: 1000, precoMax: 1800 }, ["dois"]],
  ])("%s, em aluguel", async (_nome, faixa, esperado) => {
    expect((await buscar({ finalidade: "aluguel", ...faixa })).ids).toEqual(esperado);
  });
});

describe("ordenação", () => {
  it("menor e maior preço em venda", async () => {
    expect((await buscar({ finalidade: "venda", ordem: "preco_asc" })).ids).toEqual(
      ["v200", "v300", "dois", "v500"]
    );
    expect((await buscar({ finalidade: "venda", ordem: "preco_desc" })).ids).toEqual(
      ["v500", "dois", "v300", "v200"]
    );
  });

  it("em aluguel o imóvel com dois preços é ordenado pelo aluguel", async () => {
    expect((await buscar({ finalidade: "aluguel", ordem: "preco_asc" })).ids).toEqual(
      ["a900", "dois", "a2000"]
    );
    expect((await buscar({ finalidade: "aluguel", ordem: "preco_desc" })).ids).toEqual(
      ["a2000", "dois", "a900"]
    );
  });

  it("mais recentes é o padrão e junta as duas colunas de aluguel", async () => {
    expect((await buscar({ finalidade: "aluguel" })).ids).toEqual(["dois", "a2000", "a900"]);
  });

  it("aluguel sem valor cadastrado vai para o fim nos dois sentidos", async () => {
    fake.db.imoveis.push(linha("semvalor", 9, { finalidade: "venda_aluguel", preco: 1 }));
    for (const ordem of ["preco_asc", "preco_desc"] as const) {
      expect((await buscar({ finalidade: "aluguel", ordem })).ids.at(-1)).toBe("semvalor");
    }
    expect((await buscar({ finalidade: "aluguel", precoMax: 5000 })).ids).not.toContain("semvalor");
  });
});

describe("venda e aluguel sem mistura", () => {
  it("sem finalidade, agrupa e ordena cada grupo pelo preço dele", async () => {
    const r = await buscar({ ordem: "preco_asc" });
    expect(r.doGrupo("venda")).toEqual(["v200", "v300", "dois", "v500"]);
    expect(r.doGrupo("aluguel")).toEqual(["a900", "dois", "a2000"]);
    expect(r.total).toBe(7); // "dois" conta nos dois grupos
  });

  it("a faixa de preço de aluguel não traz venda, e vice-versa", async () => {
    const barato = await buscar({ precoMax: 1600 });
    expect(barato.doGrupo("venda")).toEqual([]);
    expect(barato.doGrupo("aluguel")).toEqual(["dois", "a900"]);

    const caro = await buscar({ precoMin: 100000 });
    expect(caro.doGrupo("aluguel")).toEqual([]);
    expect(caro.doGrupo("venda")).toEqual(["dois", "v300", "v500", "v200"]);
  });

  it("imóvel com dois preços entra só no grupo cujo preço atende", async () => {
    const r = await buscar({ precoMin: 350000, precoMax: 450000 });
    expect(r.doGrupo("venda")).toEqual(["dois"]);
    expect(r.doGrupo("aluguel")).toEqual([]);
  });

  it("lista única: cada imóvel uma vez, se qualquer preço estiver na faixa", async () => {
    const r = await buscar({ precoMax: 1600 }, { agrupar: false });
    expect(r.ids).toEqual(["dois", "a900"]);
    expect((await buscar({}, { agrupar: false })).total).toBe(6);
  });
});

describe("demais filtros", () => {
  it("quartos e vagas significam esse número ou mais", async () => {
    expect((await buscar({ finalidade: "venda", quartosMin: 3 })).ids).toEqual(["v300", "v500"]);
    expect((await buscar({ finalidade: "venda", vagasMin: 3 })).ids).toEqual(["v500"]);
    expect((await buscar({ finalidade: "venda", quartosMin: 4, vagasMin: 4 })).ids).toEqual([]);
  });

  it("categoria ignora maiúsculas e não aceita pedaço de palavra", async () => {
    expect((await buscar({ categoria: "Apartamento" })).ids).toEqual(["v500"]);
    expect((await buscar({ categoria: "Apart" })).ids).toEqual([]);
  });

  it("publicado e não publicado", async () => {
    expect((await buscar({ publicado: false })).ids).toEqual(["a2000"]);
    expect((await buscar({ publicado: true }, { agrupar: false })).total).toBe(5);
  });

  it("busca por texto sem acento, bairro e preço exato", async () => {
    expect((await buscar({ q: "sao  caet" })).ids).toEqual(["v300"]);
    expect((await buscar({ bairro: "SAO CAETANO" })).ids).toEqual(["v300"]);
    expect((await buscar({ q: "R$ 300.000,00" })).ids).toEqual(["v300"]);
    expect((await buscar({ q: "1.500" }, { agrupar: false })).ids).toEqual(["dois"]);
  });

  it("texto com símbolos é procurado literalmente", async () => {
    fake.db.imoveis.push(linha("x", 9, { titulo: 'Casa (nova), "top" 100% *' }));
    expect((await buscar({ q: '(nova), "top" 100% *' })).ids).toEqual(["x"]);
    expect((await buscar({ q: ".*" })).ids).toEqual([]);
  });
});

describe("paginação", () => {
  it("percorre as duas colunas de aluguel sem repetir nem pular", async () => {
    const paginas = [];
    for (const offset of [0, 1, 2, 3]) {
      const r = await buscar(
        { finalidade: "aluguel", ordem: "preco_asc" },
        { pagina: { limit: 1, offset } }
      );
      expect(r.total).toBe(3);
      paginas.push(r.ids);
    }
    expect(paginas).toEqual([["a900"], ["dois"], ["a2000"], []]);
  });

  it("atravessa a fronteira entre os grupos", async () => {
    const r = await buscar({ ordem: "preco_asc" }, { pagina: { limit: 2, offset: 3 } });
    expect(r.ids).toEqual(["v500", "a900"]);
    expect(r.total).toBe(7);
  });

  it("passa do limite de 1000 linhas por consulta", async () => {
    fake.db.imoveis = Array.from({ length: 1005 }, (_, n) =>
      linha(`n${n}`, 1, { preco: n })
    );
    const r = await buscar({ finalidade: "venda", ordem: "preco_asc" });
    expect(r.ids).toHaveLength(1005);
    expect(r.ids.at(-1)).toBe("n1004");
  });
});

// Confere a URL que o supabase-js de verdade monta (o fake não prova isso).
it("filtra e ordena no banco", async () => {
  const urls: URL[] = [];
  const banco = createClient("https://exemplo.test", "chave-falsa", {
    global: {
      fetch: async (url) => {
        urls.push(new URL(String(url)));
        return new Response("[]", { headers: { "content-range": "*/0" } });
      },
    },
  });

  await buscarImoveis(
    banco as any,
    {
      finalidade: "aluguel",
      q: "joão, 1.500",
      precoMin: 1000,
      quartosMin: 2,
      publicado: false,
      ordem: "preco_desc",
    },
    { agrupar: true, pagina: { limit: 20, offset: 40 } }
  );

  expect(urls).toHaveLength(2);
  const [direto, duplo] = urls.map((u) => u.searchParams);
  expect(direto.get("finalidade")).toBe("in.(aluguel)");
  expect(direto.get("preco")).toBe("gte.1000");
  expect(direto.get("order")).toBe("preco.desc.nullslast,criado_em.desc,id.asc");
  expect(duplo.get("finalidade")).toBe("in.(venda_aluguel)");
  expect(duplo.get("preco_aluguel")).toBe("gte.1000");
  expect(duplo.get("order")).toBe("preco_aluguel.desc.nullslast,criado_em.desc,id.asc");
  for (const parametros of [direto, duplo]) {
    expect(parametros.get("quartos")).toBe("gte.2");
    expect(parametros.get("publicado")).toBe("not.is.true");
    expect(parametros.get("or")).toContain('titulo.imatch."j[oóòôõöOÓÒÔÕÖ]');
    expect(parametros.get("offset")).toBe("0");
    expect(parametros.get("limit")).toBe("60");
  }
});
