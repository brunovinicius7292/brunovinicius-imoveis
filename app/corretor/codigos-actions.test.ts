// @vitest-environment node
// Renumeração em lote: acesso, arquivo de referência obrigatório e RENUMERAR.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { criarSupabaseFake, SupabaseFake } from "@/test/fakeSupabaseClient";
import { comIndiceUnicoDeCodigo } from "@/test/indiceUnicoCodigo";

const estado = vi.hoisted(() => ({
  usuario: "corretor" as string | null,
  cookies: new Map<string, string>(),
  definidos: [] as { nome: string; valor: string; opcoes?: any }[],
}));
let fake: SupabaseFake;

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`redirect:${destino}`);
  },
}));
vi.mock("next/headers", () => ({
  cookies: () => ({
    get: (nome: string) => (estado.cookies.has(nome) ? { name: nome, value: estado.cookies.get(nome)! } : undefined),
    set: (nome: string, valor: string, opcoes?: any) => {
      estado.definidos.push({ nome, valor, opcoes });
      if (opcoes?.maxAge === 0) estado.cookies.delete(nome);
      else estado.cookies.set(nome, valor);
    },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => ({
    ...fake.client,
    auth: {
      getUser: async () => ({ data: { user: estado.usuario ? { id: estado.usuario } : null } }),
    },
  }),
}));

import { renumerarCodigos } from "@/app/corretor/codigos-actions";
import { GET as baixarReferencia } from "@/app/corretor/(app)/codigos/referencia/route";
import { COOKIE_REFERENCIA } from "@/lib/imoveis/referencia";

const linha = (id: string, tipo: string, dia: number, codigo: string | null) => ({
  id,
  titulo: `Imóvel ${id}`,
  tipo,
  codigo,
  criado_em: `2026-01-0${dia}T12:00:00Z`,
});
const codigos = () => fake.db.imoveis.map((l) => l.codigo);

// Simula o download: o servidor devolve o CSV e grava o cookie.
async function baixar() {
  const resposta = await baixarReferencia();
  const cookie = resposta.cookies.get(COOKIE_REFERENCIA);
  if (cookie) estado.cookies.set(COOKIE_REFERENCIA, cookie.value);
  return { resposta, cookie };
}

const original = process.env.CORRETOR_USER_IDS;
afterAll(() => {
  process.env.CORRETOR_USER_IDS = original;
});

beforeEach(() => {
  process.env.CORRETOR_USER_IDS = "corretor";
  estado.usuario = "corretor";
  estado.cookies.clear();
  estado.definidos = [];
  fake = criarSupabaseFake();
  fake.db.imoveis.push(linha("a", "Casa", 1, "CA002"), linha("b", "Casa", 2, "CA001"), linha("c", "Terreno", 3, null));
  comIndiceUnicoDeCodigo(fake);
});

describe("arquivo de referência", () => {
  it("devolve o CSV com código antigo e novo e grava a trava em cookie httpOnly", async () => {
    const { resposta, cookie } = await baixar();
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(resposta.headers.get("Content-Disposition")).toMatch(/^attachment; filename="codigos-imoveis-\d{4}-\d{2}-\d{2}\.csv"$/);
    const csv = await resposta.text();
    expect(csv).toContain("a;Imóvel a;CA002;CA001");
    expect(csv).toContain("b;Imóvel b;CA001;CA002");
    expect(csv).toContain("c;Imóvel c;;TE001");
    expect(cookie).toMatchObject({ httpOnly: true, path: "/corretor", sameSite: "strict" });
    expect(cookie?.value).toMatch(/^[0-9a-f]{64}$/);
    expect(codigos()).toEqual(["CA002", "CA001", null]); // baixar não grava nada
  });

  it("fora de CORRETOR_USER_IDS não baixa nem libera", async () => {
    estado.usuario = "intruso";
    const { resposta, cookie } = await baixar();
    expect(resposta.status).toBe(403);
    expect(cookie).toBeUndefined();
  });
});

describe("renumerarCodigos", () => {
  it("só libera a troca depois do download do arquivo de referência", async () => {
    const semArquivo = await renumerarCodigos("RENUMERAR");
    expect(semArquivo).toEqual({ ok: false, erro: "Baixe o arquivo de referência (CSV) antes de renumerar." });
    expect(codigos()).toEqual(["CA002", "CA001", null]);

    await baixar();
    const resposta = await renumerarCodigos("RENUMERAR");
    expect(resposta).toEqual({ ok: true, resultado: { trocados: 3, jaCertos: 0, erros: [] } });
    expect(codigos()).toEqual(["CA001", "CA002", "TE001"]);
    // Terminou sem erro: a trava é apagada.
    expect(estado.cookies.has(COOKIE_REFERENCIA)).toBe(false);
  });

  it("exige a palavra RENUMERAR", async () => {
    await baixar();
    expect(await renumerarCodigos("renumerar")).toEqual({ ok: false, erro: "Digite RENUMERAR para confirmar." });
    expect(codigos()).toEqual(["CA002", "CA001", null]);
  });

  it("recusa se os imóveis mudaram depois do download", async () => {
    await baixar();
    fake.db.imoveis.push(linha("d", "Casa", 4, null));
    const resposta = await renumerarCodigos("RENUMERAR");
    expect(resposta.ok).toBe(false);
    expect(!resposta.ok && resposta.erro).toMatch(/Baixe o arquivo de referência de novo/);
    expect(codigos()).toEqual(["CA002", "CA001", null, null]);
  });

  it("recusa cookie forjado", async () => {
    estado.cookies.set(COOKIE_REFERENCIA, "0".repeat(64));
    expect((await renumerarCodigos("RENUMERAR")).ok).toBe(false);
    expect(codigos()).toEqual(["CA002", "CA001", null]);
  });

  it("fora de CORRETOR_USER_IDS não grava nada", async () => {
    await baixar();
    estado.usuario = "intruso";
    await expect(renumerarCodigos("RENUMERAR")).rejects.toThrow(/redirect/);
    estado.usuario = null;
    await expect(renumerarCodigos("RENUMERAR")).rejects.toThrow(/redirect:\/corretor\/login/);
    expect(codigos()).toEqual(["CA002", "CA001", null]);
  });
});
