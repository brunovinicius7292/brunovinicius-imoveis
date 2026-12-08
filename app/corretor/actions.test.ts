// @vitest-environment node
// Ações do corretor com a barreira de acesso real (CORRETOR_USER_IDS) e um
// banco falso: o que é gravado passa pelas funções do painel admin.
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

import { duplicar, editarImovel } from "@/app/corretor/actions";
import { validarImovel } from "@/lib/corretor/validacao";
import { encontrarClientesDuplicados, encontrarImoveisDuplicados } from "@/lib/corretor/duplicados";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

const imovel = (id: string, titulo: string, preco: number) => ({
  id,
  titulo,
  preco,
  preco_aluguel: null,
  finalidade: "venda",
  tipo: "Casa",
  cidade: "Itabuna",
  bairro: "Centro",
  quartos: 2,
  banheiros: 1,
  vagas: 1,
  area_m2: 80,
  aceita_financiamento: true,
  destaque: false,
  publicado: true,
  slug: `slug-${id.slice(0, 4)}`,
});

const formulario = (mudancas: Record<string, unknown> = {}) => ({
  codigo: "",
  titulo: "Casa no Centro",
  descricao: "Nova descrição",
  finalidade: "venda",
  tipo: "Casa",
  cidade: "Itabuna",
  bairro: "Centro",
  preco: 250000,
  preco_aluguel: null,
  quartos: 3,
  banheiros: 2,
  vagas: 1,
  area_m2: 90.5,
  aceita_financiamento: false,
  destaque: true,
  publicado: false,
  video_youtube_url: "https://youtu.be/dQw4w9WgXcQ",
  ...mudancas,
});

const original = process.env.CORRETOR_USER_IDS;
afterAll(() => {
  process.env.CORRETOR_USER_IDS = original;
});

beforeEach(() => {
  process.env.CORRETOR_USER_IDS = "corretor";
  estado.usuario = "corretor";
  fake = criarSupabaseFake();
  fake.db.imoveis.push(imovel(A, "Casa no Centro", 250000), imovel(B, "Apartamento", 300000));
});

const linha = (id: string) => fake.db.imoveis.find((i) => i.id === id)!;

describe("acesso", () => {
  const chamadas: [string, () => Promise<unknown>][] = [
    ["editarImovel", () => editarImovel(A, formulario(), true)],
    ["duplicar", () => duplicar(A)],
  ];

  it.each(chamadas)("%s: fora de CORRETOR_USER_IDS não grava nada", async (_nome, chamar) => {
    const antes = JSON.stringify(fake.db);
    for (const usuario of ["intruso", null]) {
      estado.usuario = usuario;
      await expect(chamar()).rejects.toThrow("NEXT_REDIRECT");
    }
    expect(JSON.stringify(fake.db)).toBe(antes);
    expect(fake.storage.remove).not.toHaveBeenCalled();
  });
});

describe("editar imóvel", () => {
  it("grava todos os campos do painel admin, sem mexer no slug", async () => {
    expect(await editarImovel(A, formulario(), false)).toEqual({ ok: true, id: A });
    expect(linha(A)).toMatchObject({
      codigo: null,
      descricao: "Nova descrição",
      quartos: 3,
      banheiros: 2,
      area_m2: 90.5,
      aceita_financiamento: false,
      destaque: true,
      publicado: false,
      video_youtube_url: "https://youtu.be/dQw4w9WgXcQ",
      slug: "slug-1111",
    });
    expect(linha(A).atualizado_em).toBeTruthy();
  });

  it("preço de aluguel só é guardado em venda e aluguel", async () => {
    await editarImovel(A, formulario({ finalidade: "venda_aluguel", preco_aluguel: 1500 }), false);
    expect(linha(A).preco_aluguel).toBe(1500);
    await editarImovel(A, formulario({ preco_aluguel: 1500 }), false);
    expect(linha(A).preco_aluguel).toBeNull();
  });

  it.each([
    ["título vazio", { titulo: " " }],
    ["sem preço", { preco: null }],
    ["venda e aluguel sem aluguel", { finalidade: "venda_aluguel", preco_aluguel: null }],
    ["vídeo inválido", { video_youtube_url: "https://exemplo.com/x" }],
    ["quartos quebrado", { quartos: 1.5 }],
    ["cidade vazia", { cidade: "" }],
  ])("recusa %s", async (_caso, mudancas) => {
    const antes = JSON.stringify(fake.db);
    expect(await editarImovel(A, formulario(mudancas), true)).toMatchObject({ ok: false });
    expect(JSON.stringify(fake.db)).toBe(antes);
  });

  it("recusa formulário incompleto, que apagaria campos", async () => {
    const { descricao: _fora, ...incompleto } = formulario();
    expect(await editarImovel(A, incompleto, true)).toMatchObject({ ok: false });
    expect(linha(A).quartos).toBe(2);
  });

  it("o próprio imóvel não conta como duplicado", async () => {
    expect(await editarImovel(A, formulario(), false)).toMatchObject({ ok: true });
  });

  it("avisa quando passa a ter o título e o preço de outro, e salva se confirmar", async () => {
    const igual = formulario({ titulo: "apartamento", preco: 300000 });
    expect(await editarImovel(A, igual, false)).toMatchObject({ duplicados: [{ id: B }] });
    expect(linha(A).titulo).toBe("Casa no Centro");
    expect(await editarImovel(A, igual, true)).toMatchObject({ ok: true });
  });

  it("não repete o aviso quando título e preço não mudaram", async () => {
    linha(B).titulo = "Casa no Centro";
    linha(B).preco = 250000;
    expect(await editarImovel(A, formulario(), false)).toMatchObject({ ok: true });
  });
});

describe("duplicar", () => {
  it("cria uma cópia sem publicar", async () => {
    const resultado = await duplicar(A);
    expect(resultado).toMatchObject({ ok: true });
    const copia = linha((resultado as { id: string }).id);
    expect(copia).toMatchObject({ titulo: "Casa no Centro (cópia)", publicado: false });
  });
});

describe("regras compartilhadas", () => {
  it("edição valida como o cadastro", () => {
    expect(validarImovel(formulario()).ok).toBe(true);
    expect(validarImovel(formulario({ area_m2: -1 })).ok).toBe(false);
  });

  it("duplicados ignoram o próprio registro", () => {
    const imoveis = [{ id: A, titulo: "Casa", preco: 1 }];
    expect(encontrarImoveisDuplicados(imoveis, { titulo: "casa", preco: 1 })).toHaveLength(1);
    expect(encontrarImoveisDuplicados(imoveis, { titulo: "casa", preco: 1 }, A)).toHaveLength(0);

    const clientes = [{ id: A, whatsapp: "(73) 99999-8888" }];
    expect(encontrarClientesDuplicados(clientes, "73999998888")).toHaveLength(1);
    expect(encontrarClientesDuplicados(clientes, "73999998888", A)).toHaveLength(0);
  });
});
