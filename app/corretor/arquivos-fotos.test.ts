// @vitest-environment node
// Regra: nenhuma exclusão ou substituição remove do Storage um arquivo que
// outro registro (outra foto ou outro imóvel) ainda usa.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { criarSupabaseFake, SupabaseFake } from "@/test/fakeSupabaseClient";

let fake: SupabaseFake;

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => ({
    ...fake.client,
    auth: { getUser: async () => ({ data: { user: { id: "corretor" } } }) },
  }),
}));

import {
  apagarFoto,
  apagarTodasFotos,
  duplicar,
  excluirImovelDoApp,
  trocarArquivoFoto,
} from "@/app/corretor/actions";
// As mesmas funções que o painel /admin chama.
import { excluirFoto, excluirTodasFotos, substituirFoto } from "@/app/(admin)/admin/imoveis/actions";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const COMUM = `${A}/comum.jpg`; // usada pelo imóvel A e pelo imóvel B
const SO_DE_A = `${A}/so-de-a.jpg`;

const original = process.env.CORRETOR_USER_IDS;
afterAll(() => {
  process.env.CORRETOR_USER_IDS = original;
});

beforeEach(() => {
  process.env.CORRETOR_USER_IDS = "corretor";
  fake = criarSupabaseFake();
  const imovel = (id: string) => ({ id, titulo: "Casa", preco: 1, slug: id, publicado: true });
  fake.db.imoveis.push(imovel(A), imovel(B));
  fake.db.imovel_fotos.push(
    { id: "a1", imovel_id: A, url: COMUM, ordem: 0 },
    { id: "a2", imovel_id: A, url: SO_DE_A, ordem: 1 },
    { id: "b1", imovel_id: B, url: COMUM, ordem: 0 }
  );
});

const removidos = () => fake.storage.remove.mock.calls.flatMap(([caminhos]) => caminhos);
const registros = () => fake.db.imovel_fotos.map((f) => f.id);
const arquivoNovo = () => new File(["x"], "nova.jpg", { type: "image/jpeg" });
function formulario(fotoId: string) {
  const dados = new FormData();
  dados.set("imovelId", A);
  dados.set("fotoId", fotoId);
  dados.set("foto", arquivoNovo());
  return dados;
}

describe("arquivo usado por outro registro nunca é removido", () => {
  it("apagar foto (app)", async () => {
    expect(await apagarFoto(A, "a1")).toEqual({ ok: true });
    expect(removidos()).toEqual([]);
    expect(registros()).toEqual(["a2", "b1"]);
  });

  it("apagar todas as fotos (app) remove só o que era exclusivo", async () => {
    expect(await apagarTodasFotos(A)).toEqual({ ok: true });
    expect(removidos()).toEqual([SO_DE_A]);
    expect(registros()).toEqual(["b1"]);
  });

  it("excluir imóvel (app) remove só o que era exclusivo", async () => {
    await expect(excluirImovelDoApp(A, "EXCLUIR")).rejects.toThrow("NEXT_REDIRECT");
    expect(removidos()).toEqual([SO_DE_A]);
    expect(registros()).toEqual(["b1"]);
  });

  it("substituir foto (app)", async () => {
    expect(await trocarArquivoFoto(formulario("a1"))).toEqual({ ok: true });
    expect(removidos()).toEqual([]);
    expect(fake.db.imovel_fotos.find((f) => f.id === "b1")!.url).toBe(COMUM);
  });

  it("painel admin: apagar, apagar todas e substituir", async () => {
    await excluirFoto("a1", COMUM);
    expect(removidos()).toEqual([]);

    const dados = new FormData();
    dados.set("foto", arquivoNovo());
    fake.db.imovel_fotos.push({ id: "a3", imovel_id: A, url: COMUM, ordem: 2 });
    await substituirFoto("a3", A, COMUM, dados);
    expect(removidos()).toEqual([]);

    await excluirTodasFotos(A);
    expect(removidos()).not.toContain(COMUM);
    expect(removidos()).toContain(SO_DE_A);
  });

  it("caminho de outra foto vindo da tela não apaga o arquivo dela", async () => {
    await excluirFoto("a2", COMUM);
    expect(removidos()).toEqual([]);
  });

  it("duas fotos do mesmo imóvel no mesmo arquivo: fica até sair a última", async () => {
    fake.db.imovel_fotos.push({ id: "a3", imovel_id: A, url: SO_DE_A, ordem: 2 });
    await apagarFoto(A, "a2");
    expect(removidos()).toEqual([]);
    await apagarFoto(A, "a3");
    expect(removidos()).toEqual([SO_DE_A]);
  });

  it("quando o último dono sai, o arquivo é removido", async () => {
    await apagarFoto(A, "a1");
    await apagarFoto(B, "b1");
    expect(removidos()).toEqual([COMUM]);
  });

  it("sem conseguir conferir o uso, não remove nada e mantém os registros", async () => {
    const from = fake.client.from;
    fake.client.from = (tabela: string) => {
      const consulta = from(tabela);
      consulta.in = () => Promise.resolve({ data: null, error: { message: "sem rede" } }) as never;
      return consulta;
    };
    expect(await apagarFoto(A, "a2")).toMatchObject({ ok: false });
    expect(await apagarTodasFotos(A)).toMatchObject({ ok: false });
    expect(await excluirImovelDoApp(A, "EXCLUIR")).toMatchObject({ ok: false });
    expect(removidos()).toEqual([]);
    expect(registros()).toEqual(["a1", "a2", "b1"]);
    expect(fake.db.imoveis).toHaveLength(2);
  });
});

describe("duplicar imóvel cria arquivos próprios", () => {
  beforeEach(() => {
    fake.db.imovel_fotos = fake.db.imovel_fotos.filter((f) => f.id !== "b1");
  });

  it("copia cada arquivo para um caminho novo, e apagar um lado não toca no outro", async () => {
    const { id: copia } = (await duplicar(A)) as { id: string };
    const daCopia = fake.db.imovel_fotos.filter((f) => f.imovel_id === copia).map((f) => f.url);

    expect(daCopia).toHaveLength(2);
    expect(daCopia.every((url) => url.startsWith(`${copia}/`))).toBe(true);
    expect(fake.storage.copy.mock.calls).toEqual([
      [COMUM, daCopia[0]],
      [SO_DE_A, daCopia[1]],
    ]);

    // Apagar a cópia não toca no original, e vice-versa.
    await excluirTodasFotos(copia);
    expect(removidos()).toEqual(daCopia);
    expect(registros()).toEqual(["a1", "a2"]);
    fake.storage.remove.mockClear();
    await excluirTodasFotos(A);
    expect(removidos()).toEqual([COMUM, SO_DE_A]);
  });

  it("se a cópia de um arquivo falhar, não cria registro apontando para o original", async () => {
    fake.storage.copy.mockResolvedValueOnce({ data: null, error: { message: "falhou" } });
    const { id: copia, aviso } = (await duplicar(A)) as { id: string; aviso: string };
    const daCopia = fake.db.imovel_fotos.filter((f) => f.imovel_id === copia).map((f) => f.url);

    expect(aviso).toContain("1 de 2");
    expect(daCopia).toHaveLength(1);
    expect([COMUM, SO_DE_A]).not.toContain(daCopia[0]);
  });
});
