// @vitest-environment node
// Radar do cliente, histórico e notas no app: regras de gravação (as mesmas do
// admin), validação e bloqueio de quem está fora de CORRETOR_USER_IDS.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { criarSupabaseFake, SupabaseFake } from "@/test/fakeSupabaseClient";

const estado = vi.hoisted(() => ({ usuario: "corretor" as string | null, revalidados: [] as string[] }));
let fake: SupabaseFake;

vi.mock("next/cache", () => ({ revalidatePath: (caminho: string) => estado.revalidados.push(caminho) }));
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

import {
  adicionarAoRadar,
  adicionarNota,
  definirEstadoNoRadar,
  editarNota,
  registrarOfertaWhatsapp,
} from "@/app/corretor/radar-actions";

const CLIENTE = "11111111-1111-4111-8111-111111111111";
const OUTRO_CLIENTE = "22222222-2222-4222-8222-222222222222";
const IMOVEL = "33333333-3333-4333-8333-333333333333";
const NOTA = "44444444-4444-4444-8444-444444444444";
const FAVORITADO = "55555555-5555-4555-8555-555555555555";

const relacoes = () => fake.db.cliente_imoveis ?? [];
const atividades = () => (fake.db.cliente_atividades ?? []).map((a) => a.tipo);

const original = process.env.CORRETOR_USER_IDS;
afterAll(() => {
  process.env.CORRETOR_USER_IDS = original;
});

beforeEach(() => {
  process.env.CORRETOR_USER_IDS = "corretor";
  estado.usuario = "corretor";
  estado.revalidados = [];
  fake = criarSupabaseFake();
});

describe("estados do radar", () => {
  it("favoritar cria o par e registra no histórico; desfavoritar volta a sugerido sem registro", async () => {
    expect(await definirEstadoNoRadar(CLIENTE, IMOVEL, "favorito")).toEqual({ ok: true });
    expect(relacoes()).toEqual([
      expect.objectContaining({ cliente_id: CLIENTE, imovel_id: IMOVEL, estado: "favorito", origem: "automatica" }),
    ]);
    expect(atividades()).toEqual(["favoritado"]);

    expect(await definirEstadoNoRadar(CLIENTE, IMOVEL, "sugerido")).toEqual({ ok: true });
    expect(relacoes()).toHaveLength(1);
    expect(relacoes()[0].estado).toBe("sugerido");
    expect(atividades()).toEqual(["favoritado"]);
    expect(estado.revalidados).toContain(`/corretor/clientes/${CLIENTE}`);
    expect(estado.revalidados).toContain(`/corretor/imoveis/${IMOVEL}`);
  });

  it("ocultar e reexibir registram as duas atividades", async () => {
    await definirEstadoNoRadar(CLIENTE, IMOVEL, "oculto");
    await definirEstadoNoRadar(CLIENTE, IMOVEL, "sugerido");
    expect(atividades()).toEqual(["ocultado", "reexibido"]);
  });

  it("marcar como enviado registra 'marcado_enviado'", async () => {
    await definirEstadoNoRadar(CLIENTE, IMOVEL, "enviado");
    expect(relacoes()[0].estado).toBe("enviado");
    expect(atividades()).toEqual(["marcado_enviado"]);
  });

  it("recusa estado desconhecido e ids que não são do banco", async () => {
    expect((await definirEstadoNoRadar(CLIENTE, IMOVEL, "vendido" as any)).ok).toBe(false);
    expect((await definirEstadoNoRadar("abc", IMOVEL, "favorito")).ok).toBe(false);
    expect((await definirEstadoNoRadar(CLIENTE, "1 or 1=1", "favorito")).ok).toBe(false);
    expect(relacoes()).toEqual([]);
    expect(atividades()).toEqual([]);
  });
});

describe("adicionar à mão", () => {
  it("entra como manual e continua manual depois de favoritar e ocultar", async () => {
    expect(await adicionarAoRadar(CLIENTE, IMOVEL)).toEqual({ ok: true });
    expect(relacoes()[0]).toMatchObject({ origem: "manual", estado: "sugerido" });

    await definirEstadoNoRadar(CLIENTE, IMOVEL, "favorito");
    await definirEstadoNoRadar(CLIENTE, IMOVEL, "oculto");
    expect(relacoes()).toHaveLength(1);
    expect(relacoes()[0]).toMatchObject({ origem: "manual", estado: "oculto" });
    expect(atividades()).toEqual(["adicionado_manual", "favoritado", "ocultado"]);
  });
});

describe("oferta enviada", () => {
  it("marca como enviado e registra UMA atividade de oferta", async () => {
    expect(await registrarOfertaWhatsapp(CLIENTE, IMOVEL)).toEqual({ ok: true });
    expect(relacoes()[0].estado).toBe("enviado");
    expect(atividades()).toEqual(["oferta_whatsapp"]);
  });
});

describe("notas", () => {
  beforeEach(() => {
    fake.db.cliente_atividades = [
      { id: NOTA, cliente_id: CLIENTE, tipo: "nota_manual", descricao: "Ligar amanhã", imovel_id: null },
      { id: FAVORITADO, cliente_id: CLIENTE, tipo: "favoritado", descricao: null, imovel_id: IMOVEL },
    ];
  });

  it("cria nota sem espaços sobrando", async () => {
    expect(await adicionarNota(CLIENTE, "  Visita marcada  ")).toEqual({ ok: true });
    expect(fake.db.cliente_atividades.at(-1)).toMatchObject({
      cliente_id: CLIENTE,
      tipo: "nota_manual",
      descricao: "Visita marcada",
      imovel_id: null,
    });
  });

  it("recusa nota vazia ou longa demais", async () => {
    expect(await adicionarNota(CLIENTE, "   ")).toEqual({ ok: false, erro: "Escreva uma nota antes de salvar." });
    expect((await adicionarNota(CLIENTE, "x".repeat(1001))).ok).toBe(false);
    expect(fake.db.cliente_atividades).toHaveLength(2);
  });

  it("edita só o texto da nota do próprio cliente", async () => {
    expect(await editarNota(CLIENTE, NOTA, "Ligar sexta")).toEqual({ ok: true });
    expect(fake.db.cliente_atividades[0]).toMatchObject({ descricao: "Ligar sexta", tipo: "nota_manual", cliente_id: CLIENTE });
  });

  it("não edita registros automáticos nem nota de outro cliente", async () => {
    const automatico = await editarNota(CLIENTE, FAVORITADO, "mudou");
    expect(automatico.ok).toBe(false);
    expect(fake.db.cliente_atividades[1].descricao).toBeNull();

    const deOutro = await editarNota(OUTRO_CLIENTE, NOTA, "mudou");
    expect(deOutro.ok).toBe(false);
    expect(fake.db.cliente_atividades[0].descricao).toBe("Ligar amanhã");
  });

  it("recusa edição vazia", async () => {
    expect((await editarNota(CLIENTE, NOTA, " ")).ok).toBe(false);
    expect(fake.db.cliente_atividades[0].descricao).toBe("Ligar amanhã");
  });
});

describe("autorização", () => {
  const acoes: [string, () => Promise<unknown>][] = [
    ["favoritar", () => definirEstadoNoRadar(CLIENTE, IMOVEL, "favorito")],
    ["adicionar à mão", () => adicionarAoRadar(CLIENTE, IMOVEL)],
    ["ofertar", () => registrarOfertaWhatsapp(CLIENTE, IMOVEL)],
    ["criar nota", () => adicionarNota(CLIENTE, "oi")],
    ["editar nota", () => editarNota(CLIENTE, NOTA, "oi")],
  ];

  it.each(acoes)("%s: fora de CORRETOR_USER_IDS não grava nada", async (_nome, acao) => {
    fake.db.cliente_atividades = [{ id: NOTA, cliente_id: CLIENTE, tipo: "nota_manual", descricao: "antes" }];
    estado.usuario = "intruso";
    await expect(acao()).rejects.toThrow("redirect:/corretor/login?negado=1");
    estado.usuario = null;
    await expect(acao()).rejects.toThrow("redirect:/corretor/login");
    expect(relacoes()).toEqual([]);
    expect(fake.db.cliente_atividades).toEqual([{ id: NOTA, cliente_id: CLIENTE, tipo: "nota_manual", descricao: "antes" }]);
  });
});
