// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const RASCUNHO = "33333333-3333-4333-8333-333333333333";

const estado = vi.hoisted(() => ({ autorizado: true, rpc: [] as any[], publicados: [] as string[] }));

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/corretor/sessao", () => ({
  exigirCorretor: async () => {
    if (!estado.autorizado) throw new Error("redirect:/corretor/login?negado=1");
    return {
      from: () => ({
        select: () => ({
          in: (_coluna: string, ids: string[]) => ({
            eq: async () => ({
              data: ids.filter((id) => estado.publicados.includes(id)).map((id) => ({ id })),
              error: null,
            }),
          }),
        }),
      }),
    };
  },
}));
// A gravação passa pela mesma função do site (compartilharSelecao).
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => ({
    rpc: async (nome: string, argumentos: unknown) => {
      estado.rpc.push({ nome, argumentos });
      return { error: null };
    },
  }),
}));

import { criarLinkSelecao } from "@/app/corretor/actions";

beforeEach(() => {
  estado.autorizado = true;
  estado.rpc = [];
  estado.publicados = [A, B];
});

describe("link da seleção", () => {
  it("usa a função do site e grava somente código e ids de imóveis", async () => {
    const resultado = await criarLinkSelecao([A, B, A]);

    expect(estado.rpc).toHaveLength(1);
    expect(estado.rpc[0].nome).toBe("criar_selecao_compartilhada");
    expect(Object.keys(estado.rpc[0].argumentos).sort()).toEqual(["p_codigo", "p_imovel_ids"]);
    expect(estado.rpc[0].argumentos.p_imovel_ids).toEqual([A, B]);

    // O link tem só o código aleatório: nada sobre cliente.
    const { p_codigo } = estado.rpc[0].argumentos;
    expect(p_codigo).toMatch(/^[0-9A-Za-z]{10}$/);
    expect(resultado).toEqual({
      ok: true,
      url: `https://www.brunoviniciusimoveis.com.br/selecao/${p_codigo}`,
      quantidade: 2,
    });
  });

  it("deixa de fora não publicados e ids inválidos", async () => {
    const resultado = await criarLinkSelecao([A, RASCUNHO, "nome do cliente"]);
    expect(resultado).toMatchObject({ ok: true, quantidade: 1 });
    expect(estado.rpc[0].argumentos.p_imovel_ids).toEqual([A]);
  });

  it("não cria nada quando não há imóvel publicado", async () => {
    expect((await criarLinkSelecao([RASCUNHO])).ok).toBe(false);
    expect((await criarLinkSelecao([])).ok).toBe(false);
    expect(estado.rpc).toHaveLength(0);
  });

  it("quem não está autorizado não gera link", async () => {
    estado.autorizado = false;
    await expect(criarLinkSelecao([A])).rejects.toThrow("negado");
    expect(estado.rpc).toHaveLength(0);
  });
});
