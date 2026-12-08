// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { criarSupabaseFake, SupabaseFake } from "@/test/fakeSupabaseClient";

const estado = vi.hoisted(() => ({ fake: null as any, criacoes: 0 }));

vi.mock("@/lib/supabase/service", () => ({
  createSupabaseServiceClient: () => {
    estado.criacoes += 1;
    return estado.fake.client;
  },
}));

import { LIMITE_POR_IP, zerarLimites } from "@/lib/corretor/api";
import * as clientes from "@/app/api/corretor/v1/clientes/route";
import * as imoveis from "@/app/api/corretor/v1/imoveis/route";
import * as imovelPorId from "@/app/api/corretor/v1/imoveis/[id]/route";
import * as compatibilidade from "@/app/api/corretor/v1/compatibilidade/route";

const CHAVE = "chave-de-teste-sem-valor-real";
const ID_CLIENTE = "11111111-1111-4111-8111-111111111111";
const ID_IMOVEL = "22222222-2222-4222-8222-222222222222";
let fake: SupabaseFake;

function requisicao(caminho: string, opcoes: { chave?: string; metodo?: string; corpo?: unknown } = {}) {
  const { chave = CHAVE, metodo = "GET", corpo } = opcoes;
  return new Request(`https://site.test/api/corretor/v1/${caminho}`, {
    method: metodo,
    headers: chave ? { authorization: `Bearer ${chave}` } : {},
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
}
const semId = { params: {} };

beforeEach(() => {
  process.env.CORRETOR_API_KEY = CHAVE;
  zerarLimites();
  estado.criacoes = 0;
  fake = criarSupabaseFake();
  estado.fake = fake;
  fake.db.clientes = [
    {
      id: ID_CLIENTE,
      nome: "Maria",
      whatsapp: "(73) 99999-8888",
      finalidade: "venda",
      interesse_tipos: [],
      valor_max: 300000,
      quartos_min: 2,
      vagas_min: 1,
      temperatura: "morno",
      momento: "buscando",
      criado_em: "2026-05-01T12:00:00Z",
    },
  ];
  fake.db.imoveis = [
    {
      id: ID_IMOVEL,
      titulo: "Casa",
      tipo: "casa",
      finalidade: "venda",
      preco: 250000,
      cidade: "Itabuna",
      bairro: "Centro",
      quartos: 3,
      banheiros: 1,
      vagas: 2,
      area_m2: 90,
      publicado: false,
      status: "disponivel",
      slug: "casa",
      criado_em: "2026-05-02T12:00:00Z",
    },
  ];
});
afterEach(() => {
  delete process.env.CORRETOR_API_KEY;
});

describe("autenticação da API", () => {
  it.each([
    ["sem chave", ""],
    ["chave errada", "outra-chave"],
  ])("%s: 401 genérico, sem tocar no banco", async (_nome, chave) => {
    const resposta = await clientes.GET(requisicao("clientes", { chave }), semId);

    expect(resposta.status).toBe(401);
    expect(await resposta.json()).toEqual({ erro: "não autorizado" });
    expect(resposta.headers.get("cache-control")).toBe("no-store");
    expect(estado.criacoes).toBe(0);
  });

  it("sem CORRETOR_API_KEY configurada ninguém entra", async () => {
    delete process.env.CORRETOR_API_KEY;
    expect((await clientes.GET(requisicao("clientes"), semId)).status).toBe(401);
  });

  it("chave certa: devolve os dados com created_at e sem cache", async () => {
    const resposta = await clientes.GET(requisicao("clientes?q=99999-8888"), semId);
    const corpo = await resposta.json();

    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toBe("no-store");
    expect(corpo.total).toBe(1);
    expect(corpo.dados[0].created_at).toBe("2026-05-01T12:00:00Z");
  });

  it("limita requisições por IP", async () => {
    for (let n = 0; n < LIMITE_POR_IP; n++) {
      await clientes.GET(requisicao("clientes", { chave: "errada" }), semId);
    }
    expect((await clientes.GET(requisicao("clientes"), semId)).status).toBe(429);
  });
});

describe("regras da API", () => {
  const novo = { nome: "Outra", whatsapp: "+55 73 99999-8888", finalidade: "venda" };
  const criar = (corpo: unknown) =>
    clientes.POST(requisicao("clientes", { metodo: "POST", corpo }), semId);

  it("POST duplicado devolve 409 e só grava com confirmar_duplicado", async () => {
    const recusado = await criar(novo);
    expect(recusado.status).toBe(409);
    expect((await recusado.json()).existentes[0].id).toBe(ID_CLIENTE);
    expect(fake.db.clientes).toHaveLength(1);

    expect((await criar({ ...novo, confirmar_duplicado: true })).status).toBe(201);
    expect(fake.db.clientes).toHaveLength(2);
  });

  it("rejeita campo desconhecido, tipo errado e filtro desconhecido", async () => {
    expect((await criar({ ...novo, criado_em: "2020-01-01" })).status).toBe(400);
    expect((await criar({ ...novo, quartos_min: "2" })).status).toBe(400);
    expect((await clientes.GET(requisicao("clientes?nome=x"), semId)).status).toBe(400);
    expect(fake.db.clientes).toHaveLength(1);
  });

  it("PATCH liga o publicado e o imóvel passa a ser sugerido", async () => {
    const compativeis = async () =>
      (await (await compatibilidade.GET(requisicao(`compatibilidade?cliente_id=${ID_CLIENTE}`), semId)).json()).dados;

    expect(await compativeis()).toEqual([]);

    const resposta = await imovelPorId.PATCH(
      requisicao(`imoveis/${ID_IMOVEL}`, { metodo: "PATCH", corpo: { publicado: true } }),
      { params: { id: ID_IMOVEL } }
    );
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados.link_publico).toContain("/imovel/casa");

    const depois = await compativeis();
    expect(depois[0].motivo).toBe("3 quartos, 2 vagas, dentro do orçamento");
  });

  it("POST, PATCH e GET tratam o vídeo com a mesma validação", async () => {
    const link = "https://youtu.be/dQw4w9WgXcQ";
    const novoImovel = { titulo: "Outro", finalidade: "venda", tipo: "Casa", bairro: "Centro", preco: 1 };
    const postar = (video_youtube_url: string) =>
      imoveis.POST(
        requisicao("imoveis", { metodo: "POST", corpo: { ...novoImovel, video_youtube_url } }),
        semId
      );
    const alterar = (video_youtube_url: string | null) =>
      imovelPorId.PATCH(
        requisicao(`imoveis/${ID_IMOVEL}`, { metodo: "PATCH", corpo: { video_youtube_url } }),
        { params: { id: ID_IMOVEL } }
      );

    expect((await postar("https://vimeo.com/1")).status).toBe(400);
    expect(fake.db.imoveis).toHaveLength(1);
    expect((await (await postar(link)).json()).dados.video_youtube_url).toBe(link);

    expect((await alterar("https://vimeo.com/1")).status).toBe(400);
    expect((await (await alterar(link)).json()).dados.video_youtube_url).toBe(link);

    const lido = await imovelPorId.GET(requisicao(`imoveis/${ID_IMOVEL}`), { params: { id: ID_IMOVEL } });
    expect((await lido.json()).dados.video_youtube_url).toBe(link);
    expect((await (await alterar(null)).json()).dados.video_youtube_url).toBeNull();
  });

  it("não expõe DELETE", () => {
    expect(clientes).not.toHaveProperty("DELETE");
    expect(imovelPorId).not.toHaveProperty("DELETE");
  });
});

describe("GET /imoveis: filtros e ordem", () => {
  const imovel = (id: string, extra: Record<string, unknown>) => ({
    ...fake.db.imoveis[0],
    id,
    ...extra,
  });
  beforeEach(() => {
    fake.db.imoveis = [
      imovel("v250", { preco: 250000, quartos: 3 }),
      imovel("v500", { preco: 500000, quartos: 1, tipo: "Apartamento", criado_em: "2026-05-03T12:00:00Z" }),
      imovel("a900", { finalidade: "aluguel", preco: 900, criado_em: "2026-05-04T12:00:00Z" }),
      imovel("dois", { finalidade: "venda_aluguel", preco: 400000, preco_aluguel: 1500, criado_em: "2026-05-05T12:00:00Z" }),
    ];
  });

  const listar = async (consulta: string) => {
    const resposta = await imoveis.GET(requisicao(`imoveis?${consulta}`), semId);
    return { status: resposta.status, ...(await resposta.json()) };
  };
  const ids = async (consulta: string) => (await listar(consulta)).dados.map((d: any) => d.id);

  it.each([
    ["finalidade=venda&preco_min=300000", ["dois", "v500"]],
    ["finalidade=venda&preco_min=200000&preco_max=450000", ["dois", "v250"]],
    ["finalidade=aluguel&ordem=preco_asc", ["a900", "dois"]],
    ["finalidade=aluguel&ordem=preco_desc", ["dois", "a900"]],
    ["finalidade=venda&ordem=recentes", ["dois", "v500", "v250"]],
    ["categoria=apartamento", ["v500"]],
    ["quartos_min=2", ["dois", "a900", "v250"]],
    ["quartos=2", ["dois", "a900", "v250"]],
    ["quartos=2&quartos_min=2", ["dois", "a900", "v250"]],
    ["preco_max=260000", ["dois", "a900", "v250"]],
  ])("%s", async (consulta, esperado) => {
    expect(await ids(consulta)).toEqual(esperado);
  });

  it("sem finalidade, a ordem por preço vem agrupada e identifica o grupo", async () => {
    const corpo = await listar("ordem=preco_asc");
    expect(corpo.dados.map((d: any) => `${d.grupo}:${d.id}`)).toEqual([
      "venda:v250",
      "venda:dois",
      "venda:v500",
      "aluguel:a900",
      "aluguel:dois",
    ]);
    expect(corpo.total).toBe(5);
    expect((await listar("")).dados[0]).not.toHaveProperty("grupo");
  });

  it("mantém limit, offset, total e desde", async () => {
    const corpo = await listar("finalidade=venda&ordem=preco_asc&limit=1&offset=1");
    expect(corpo).toMatchObject({ total: 3, limit: 1, offset: 1 });
    expect(corpo.dados[0].id).toBe("dois");
    expect(await ids("desde=2026-05-04")).toEqual(["dois", "a900"]);
    expect((await listar("finalidade=venda&offset=50")).dados).toEqual([]);
  });

  it.each([
    "preco_min=abc",
    "preco_min=-1",
    "preco_min=10&preco_max=5",
    "quartos_min=1.5",
    "quartos_min=-2",
    "quartos=2&quartos_min=3",
    "ordem=preco",
    "categoria=castelo",
    "finalidade=venda_aluguel",
    "precomin=1",
  ])("rejeita %s", async (consulta) => {
    const corpo = await listar(consulta);
    expect(corpo.status).toBe(400);
    expect(corpo.erro).toBe("dados inválidos");
  });
});
