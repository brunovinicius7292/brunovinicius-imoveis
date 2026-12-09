// @vitest-environment node
// Código automático nos cadastros: app (cadastro rápido), /admin, duplicar e
// POST da API do Jarvis. Mudar a categoria não muda o código.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { criarSupabaseFake, SupabaseFake } from "@/test/fakeSupabaseClient";

const estado = vi.hoisted(() => ({ usuario: "corretor" as string | null }));
let fake: SupabaseFake;

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => ({
    ...fake.client,
    auth: {
      getUser: async () => ({ data: { user: estado.usuario ? { id: estado.usuario } : null } }),
    },
  }),
}));
vi.mock("@/lib/supabase/service", () => ({ createSupabaseServiceClient: () => fake.client }));

import { editarImovel, salvarImovel } from "@/app/corretor/actions";
import { atualizarImovel, criarImovel, duplicarImovel, ImovelFormDados } from "@/app/(admin)/admin/imoveis/actions";
import { POST } from "@/app/api/corretor/v1/imoveis/route";
import { zerarLimites } from "@/lib/corretor/api";

const ID = "11111111-1111-4111-8111-111111111111";

const rapido = (mudancas: Record<string, unknown> = {}) => ({
  titulo: "Apartamento no Centro",
  finalidade: "venda",
  tipo: "Apartamento",
  bairro: "Centro",
  cidade: "Itabuna",
  preco: 250000,
  ...mudancas,
});

const formAdmin = (mudancas: Partial<ImovelFormDados> = {}): ImovelFormDados => ({
  codigo: "",
  titulo: "Sala no Centro",
  descricao: "",
  finalidade: "aluguel",
  tipo: "Sala comercial",
  cidade: "Itabuna",
  bairro: "Centro",
  preco: 1500,
  precoAluguel: null,
  quartos: 0,
  banheiros: 1,
  vagas: 0,
  areaM2: 30,
  aceitaFinanciamento: false,
  destaque: false,
  publicado: false,
  videoYoutubeUrl: "",
  ...mudancas,
});

const original = { ids: process.env.CORRETOR_USER_IDS, chave: process.env.CORRETOR_API_KEY };
afterAll(() => {
  process.env.CORRETOR_USER_IDS = original.ids;
  process.env.CORRETOR_API_KEY = original.chave;
});

beforeEach(() => {
  process.env.CORRETOR_USER_IDS = "corretor";
  process.env.CORRETOR_API_KEY = "chave-de-teste";
  estado.usuario = "corretor";
  zerarLimites();
  fake = criarSupabaseFake();
  fake.db.imoveis.push({ id: "antigo", titulo: "x", tipo: "Apartamento", codigo: "AP007", preco: 1, bairro: "Centro" });
});

const codigoDe = (id: string) => fake.db.imoveis.find((l) => l.id === id)?.codigo;

describe("cadastro rápido do app", () => {
  it("gera o próximo código do prefixo", async () => {
    const resultado = await salvarImovel(rapido(), true);
    expect(resultado.ok).toBe(true);
    expect(resultado.ok && codigoDe(resultado.id)).toBe("AP008");
  });
});

describe("cadastro completo do /admin", () => {
  it("gera o código quando vem em branco", async () => {
    const resultado = await criarImovel(formAdmin());
    expect(codigoDe(resultado.id!)).toBe("SC001");
  });

  it("respeita o código digitado e recusa repetido", async () => {
    expect(codigoDe((await criarImovel(formAdmin({ codigo: "SALA-9" }))).id!)).toBe("SALA-9");
    const repetido = await criarImovel(formAdmin({ codigo: "ap007" }));
    expect(repetido).toMatchObject({ sucesso: false, codigoRepetido: true });
    expect(fake.db.imoveis).toHaveLength(2);
  });

  it("mudar a categoria depois não muda o código; código repetido na edição é recusado", async () => {
    const { id } = await criarImovel(formAdmin());
    await atualizarImovel(id!, formAdmin({ codigo: "SC001", tipo: "Loja" }));
    expect(codigoDe(id!)).toBe("SC001");
    expect(await atualizarImovel(id!, formAdmin({ codigo: "AP007" }))).toMatchObject({ sucesso: false, codigoRepetido: true });
    expect(codigoDe(id!)).toBe("SC001");
  });
});

describe("edição no app", () => {
  it("avisa quando o código digitado já é de outro imóvel", async () => {
    fake.db.imoveis.push({ id: ID, titulo: "Casa", tipo: "Casa", codigo: "CA001", preco: 1, bairro: "Centro" });
    const resultado = await editarImovel(
      ID,
      {
        codigo: "AP007", titulo: "Casa", descricao: null, finalidade: "venda", tipo: "Casa", cidade: "Itabuna",
        bairro: "Centro", preco: 1, preco_aluguel: null, quartos: 1, banheiros: 1, vagas: 0, area_m2: 50,
        aceita_financiamento: true, destaque: false, publicado: false, video_youtube_url: null,
      },
      true
    );
    expect(resultado).toEqual({ ok: false, erro: expect.stringMatching(/AP007 já é usado/) });
    expect(codigoDe(ID)).toBe("CA001");
  });
});

describe("duplicar imóvel", () => {
  it("a cópia recebe o próximo código da categoria", async () => {
    const resultado = await duplicarImovel("antigo");
    expect(codigoDe(resultado.id!)).toBe("AP008");
  });
});

describe("POST /imoveis da API do Jarvis", () => {
  const post = (corpo: unknown) =>
    POST(
      new Request("https://x.test/api/corretor/v1/imoveis", {
        method: "POST",
        headers: { authorization: "Bearer chave-de-teste", "content-type": "application/json" },
        body: JSON.stringify(corpo),
      }),
      { params: {} }
    );

  it("gera o código quando não é informado", async () => {
    const resposta = await post({ ...rapido({ titulo: "Terreno grande" }), tipo: "Terreno", confirmar_duplicado: true });
    expect(resposta.status).toBe(201);
    expect((await resposta.json()).dados.codigo).toBe("TE001");
  });

  it("respeita o código informado e recusa repetido", async () => {
    const ok = await post({ ...rapido({ titulo: "Outro apê" }), codigo: "JV-1", confirmar_duplicado: true });
    expect((await ok.json()).dados.codigo).toBe("JV-1");
    const repetido = await post({ ...rapido({ titulo: "Mais um" }), codigo: "AP007", confirmar_duplicado: true });
    expect(repetido.status).toBe(400);
    expect(await repetido.json()).toMatchObject({ detalhes: { codigo: "já é usado por outro imóvel" } });
  });
});
