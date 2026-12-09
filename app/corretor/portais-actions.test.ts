// @vitest-environment node
// Seleção dos portais no servidor: limite de 40, regras de bloqueio e acesso.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { criarSupabaseFake, SupabaseFake } from "@/test/fakeSupabaseClient";
import { LIMITE_ANUNCIOS_PORTAIS } from "@/lib/portais/limite";

const estado = vi.hoisted(() => ({ usuario: "corretor" as string | null }));
let fake: SupabaseFake;

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`redirect:${destino}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => ({
    ...fake.client,
    auth: {
      getUser: async () => ({ data: { user: estado.usuario ? { id: estado.usuario } : null } }),
    },
  }),
}));

import { definirAnunciarPortais, salvarCepPortais } from "@/app/corretor/portais-actions";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function imovel(n: number, mudancas: Record<string, unknown> = {}) {
  return {
    id: uuid(n),
    codigo: `C${n}`,
    titulo: "Casa com quintal no Centro",
    descricao: "Casa térrea com três quartos, quintal amplo, garagem coberta e ótima localização.",
    tipo: "Casa",
    finalidade: "venda",
    preco: 400000,
    cidade: "Itabuna",
    bairro: "Centro",
    cep: "45600-000",
    quartos: 3,
    banheiros: 2,
    vagas: 1,
    area_m2: 120,
    publicado: true,
    status: "disponivel",
    anunciar_portais: false,
    slug: `casa-${n}`,
    ...mudancas,
  };
}

function foto(n: number, quantidade = 5) {
  for (let i = 0; i < quantidade; i++) {
    fake.db.imovel_fotos.push({ id: `f${n}-${i}`, imovel_id: uuid(n), url: `${uuid(n)}/${i}.jpg`, ordem: i });
  }
}

const marcados = () => fake.db.imoveis.filter((i) => i.anunciar_portais).map((i) => i.id);

const original = process.env.CORRETOR_USER_IDS;
afterAll(() => {
  process.env.CORRETOR_USER_IDS = original;
});

beforeEach(() => {
  process.env.CORRETOR_USER_IDS = "corretor";
  estado.usuario = "corretor";
  fake = criarSupabaseFake();
  fake.storage.list.mockImplementation(async (pasta: string) => ({
    data: fake.db.imovel_fotos
      .filter((f) => f.url.startsWith(`${pasta}/`))
      .map((f) => ({ name: f.url.slice(pasta.length + 1), metadata: { mimetype: "image/jpeg", size: 1000 } })),
    error: null,
  }));
});

describe("definirAnunciarPortais", () => {
  it("seleciona um imóvel apto e avisa que a leitura do feed não é imediata", async () => {
    fake.db.imoveis.push(imovel(1));
    foto(1);
    const resultado = await definirAnunciarPortais(uuid(1), true);
    expect(resultado).toMatchObject({ ok: true, apto: true, selecionados: [uuid(1)] });
    expect(resultado.ok && resultado.mensagem).toMatch(/quando o Canal Pro ler o feed/);
    expect(resultado.ok && resultado.mensagem).toMatch(/não é imediata/);
    expect(marcados()).toEqual([uuid(1)]);
  });

  it("seleciona um imóvel incompleto, mas diz o que falta", async () => {
    fake.db.imoveis.push(imovel(1, { cep: null }));
    foto(1, 2);
    const resultado = await definirAnunciarPortais(uuid(1), true);
    expect(resultado).toMatchObject({ ok: true, apto: false });
    expect(resultado.ok && resultado.mensagem).toMatch(/Falta o CEP/);
  });

  it(`recusa o ${LIMITE_ANUNCIOS_PORTAIS + 1}º imóvel no servidor`, async () => {
    for (let n = 1; n <= LIMITE_ANUNCIOS_PORTAIS; n++) fake.db.imoveis.push(imovel(n, { anunciar_portais: true }));
    fake.db.imoveis.push(imovel(99));
    foto(99);

    const resultado = await definirAnunciarPortais(uuid(99), true);
    expect(resultado).toMatchObject({ ok: false });
    expect(!resultado.ok && resultado.erro).toMatch(/Limite de 40/);
    expect(marcados()).toHaveLength(LIMITE_ANUNCIOS_PORTAIS);
    expect(marcados()).not.toContain(uuid(99));
  });

  it("no limite, ainda deixa remover", async () => {
    for (let n = 1; n <= LIMITE_ANUNCIOS_PORTAIS; n++) fake.db.imoveis.push(imovel(n, { anunciar_portais: true }));
    const resultado = await definirAnunciarPortais(uuid(1), false);
    expect(resultado.ok).toBe(true);
    expect(marcados()).toHaveLength(LIMITE_ANUNCIOS_PORTAIS - 1);
  });

  it("bloqueia imóvel sem foto", async () => {
    fake.db.imoveis.push(imovel(1));
    const resultado = await definirAnunciarPortais(uuid(1), true);
    expect(resultado).toEqual({ ok: false, erro: "Sem foto, não pode ser anunciado.", selecionados: [] });
    expect(marcados()).toEqual([]);
  });

  it("bloqueia imóvel não publicado", async () => {
    fake.db.imoveis.push(imovel(1, { publicado: false }));
    foto(1);
    const resultado = await definirAnunciarPortais(uuid(1), true);
    expect(resultado.ok).toBe(false);
    expect(marcados()).toEqual([]);
  });

  it("fora de CORRETOR_USER_IDS não grava nada", async () => {
    fake.db.imoveis.push(imovel(1));
    foto(1);
    estado.usuario = "intruso";
    await expect(definirAnunciarPortais(uuid(1), true)).rejects.toThrow(/redirect/);
    expect(marcados()).toEqual([]);
  });

  it("recusa id inválido", async () => {
    expect(await definirAnunciarPortais("abc", true)).toEqual({ ok: false, erro: "Dados inválidos." });
  });
});

describe("salvarCepPortais", () => {
  it("grava o CEP normalizado e aceita apagar", async () => {
    fake.db.imoveis.push(imovel(1, { cep: null }));
    expect(await salvarCepPortais(uuid(1), "45600000")).toEqual({ ok: true, cep: "45600-000" });
    expect(fake.db.imoveis[0].cep).toBe("45600-000");
    expect(await salvarCepPortais(uuid(1), "")).toEqual({ ok: true, cep: null });
    expect(fake.db.imoveis[0].cep).toBeNull();
  });

  it("recusa CEP inválido", async () => {
    fake.db.imoveis.push(imovel(1, { cep: null }));
    expect((await salvarCepPortais(uuid(1), "4560")).ok).toBe(false);
    expect((await salvarCepPortais(uuid(1), "abc45600000")).ok).toBe(false);
    expect(fake.db.imoveis[0].cep).toBeNull();
  });
});
