// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { decidirAcesso } from "@/lib/corretor/acesso";

const estado = vi.hoisted(() => ({ usuario: null as { id: string } | null }));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: estado.usuario } }),
      getSession: async () => ({ data: { session: estado.usuario ? {} : null } }),
    },
  }),
}));
vi.mock("next/headers", () => ({ cookies: () => ({ get: () => undefined, set: () => {} }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

import { middleware } from "@/middleware";
import { exigirCorretor } from "@/lib/corretor/sessao";

async function destino(caminho: string) {
  const resposta = await middleware(new NextRequest(`https://site.test${caminho}`));
  const local = resposta.headers.get("location");
  return local ? local.replace("https://site.test", "") : "liberado";
}

beforeEach(() => {
  process.env.CORRETOR_USER_IDS = "id-do-corretor, outro-id";
});
afterEach(() => {
  delete process.env.CORRETOR_USER_IDS;
  estado.usuario = null;
});

describe("CORRETOR_USER_IDS", () => {
  it("bloqueia todo mundo quando a lista está vazia ou ausente", () => {
    expect(decidirAcesso("id-do-corretor", "")).toBe("negado");
    expect(decidirAcesso("id-do-corretor", " , ")).toBe("negado");
    delete process.env.CORRETOR_USER_IDS;
    expect(decidirAcesso("id-do-corretor")).toBe("negado");
  });

  it("middleware: sem login, fora da lista e na lista", async () => {
    expect(await destino("/corretor")).toBe("/corretor/login");

    estado.usuario = { id: "intruso" };
    expect(await destino("/corretor")).toBe("/corretor/login?negado=1");
    expect(await destino("/corretor/clientes/novo")).toBe("/corretor/login?negado=1");
    expect(await destino("/corretor/login")).toBe("liberado");

    estado.usuario = { id: "outro-id" };
    expect(await destino("/corretor/imoveis")).toBe("liberado");
    expect(await destino("/corretor/login")).toBe("/corretor");
  });

  it("server actions e layouts também recusam quem está fora da lista", async () => {
    estado.usuario = { id: "intruso" };
    await expect(exigirCorretor()).rejects.toThrow("redirect:/corretor/login?negado=1");

    estado.usuario = { id: "id-do-corretor" };
    await expect(exigirCorretor()).resolves.toBeDefined();
  });

  it("não muda o comportamento do painel admin", async () => {
    expect(await destino("/admin")).toBe("/login");
    estado.usuario = { id: "qualquer" };
    expect(await destino("/admin")).toBe("liberado");
    expect(await destino("/login")).toBe("/admin");
  });
});
