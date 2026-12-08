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

import {
  alterarMomento,
  apagarFoto,
  apagarTodasFotos,
  duplicar,
  editarCliente,
  editarImovel,
  excluirClienteDoApp,
  excluirImovelDoApp,
  ordenarFotos,
  salvarLegenda,
  trocarArquivoFoto,
} from "@/app/corretor/actions";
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

const formularioCliente = (mudancas: Record<string, unknown> = {}) => ({
  nome: "Maria Souza",
  whatsapp: "(73) 99999-8888",
  finalidade: "aluguel",
  interesse_tipos: ["Casa"],
  valor_min: 500,
  valor_max: 1500,
  forma_pagamento: "a_vista",
  quartos_min: 2,
  vagas_min: 1,
  financiamento: "nao_aceita",
  temperatura: "quente",
  observacoes: "Prefere o centro",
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
  fake.db.imovel_fotos.push(
    { id: "f1", imovel_id: A, url: `${A}/1.jpg`, ordem: 0, legenda: null },
    { id: "f2", imovel_id: A, url: `${A}/2.jpg`, ordem: 1, legenda: "Sala" },
    { id: "f3", imovel_id: B, url: `${B}/3.jpg`, ordem: 0, legenda: null }
  );
  fake.db.clientes = [
    { id: A, nome: "Maria", whatsapp: "(73) 99999-8888", momento: "buscando" },
    { id: B, nome: "João", whatsapp: "73988887777", momento: "buscando" },
  ];
});

const fotos = () => fake.db.imovel_fotos;
const foto = (id: string) => fotos().find((f) => f.id === id);
function arquivo(fotoId: string) {
  const dados = new FormData();
  dados.set("imovelId", A);
  dados.set("fotoId", fotoId);
  dados.set("foto", new File(["x"], "nova.jpg", { type: "image/jpeg" }));
  return dados;
}

const linha = (id: string) => fake.db.imoveis.find((i) => i.id === id)!;

describe("acesso", () => {
  const chamadas: [string, () => Promise<unknown>][] = [
    ["editarImovel", () => editarImovel(A, formulario(), true)],
    ["duplicar", () => duplicar(A)],
    ["apagarFoto", () => apagarFoto(A, "f1")],
    ["apagarTodasFotos", () => apagarTodasFotos(A)],
    ["trocarArquivoFoto", () => trocarArquivoFoto(arquivo("f1"))],
    ["ordenarFotos", () => ordenarFotos(A, ["f2", "f1"])],
    ["salvarLegenda", () => salvarLegenda(A, "f1", "Fachada")],
    ["excluirImovelDoApp", () => excluirImovelDoApp(A, "EXCLUIR")],
    ["excluirClienteDoApp", () => excluirClienteDoApp(A, "EXCLUIR")],
    ["editarCliente", () => editarCliente(A, formularioCliente(), true)],
    ["alterarMomento", () => alterarMomento(A, "fechado")],
  ];

  it.each(chamadas)("%s: fora de CORRETOR_USER_IDS não grava nada", async (_nome, chamar) => {
    const antes = JSON.stringify(fake.db);
    for (const usuario of ["intruso", null]) {
      estado.usuario = usuario;
      await expect(chamar()).rejects.toThrow("NEXT_REDIRECT");
    }
    expect(JSON.stringify(fake.db)).toBe(antes);
    expect(fake.storage.remove).not.toHaveBeenCalled();
    expect(fake.storage.upload).not.toHaveBeenCalled();
  });
});

describe("fotos", () => {
  it("apagar remove o arquivo do storage e o registro", async () => {
    expect(await apagarFoto(A, "f1")).toEqual({ ok: true });
    expect(fake.storage.remove).toHaveBeenCalledWith([`${A}/1.jpg`]);
    expect(fotos().map((f) => f.id)).toEqual(["f2", "f3"]);
  });

  it("não apaga foto de outro imóvel", async () => {
    expect(await apagarFoto(A, "f3")).toMatchObject({ ok: false });
    expect(fake.storage.remove).not.toHaveBeenCalled();
    expect(fotos()).toHaveLength(3);
  });

  it("se o storage falhar, o registro fica", async () => {
    fake.storage.remove.mockResolvedValueOnce({ data: null, error: { message: "sem rede" } });
    expect(await apagarFoto(A, "f1")).toMatchObject({ ok: false });
    expect(fotos()).toHaveLength(3);
  });

  it("apagar todas só afeta o imóvel", async () => {
    expect(await apagarTodasFotos(A)).toEqual({ ok: true });
    expect(fake.storage.remove).toHaveBeenCalledWith([`${A}/1.jpg`, `${A}/2.jpg`]);
    expect(fotos().map((f) => f.id)).toEqual(["f3"]);
  });

  it("a primeira posição vira a capa", async () => {
    expect(await ordenarFotos(A, ["f2", "f1"])).toEqual({ ok: true });
    expect([foto("f2")!.ordem, foto("f1")!.ordem]).toEqual([0, 1]);
  });

  it.each([[["f2"]], [["f1", "f1"]], [["f1", "f3"]]])("recusa ordem inconsistente %j", async (ids) => {
    expect(await ordenarFotos(A, ids)).toMatchObject({ ok: false });
    expect([foto("f1")!.ordem, foto("f2")!.ordem]).toEqual([0, 1]);
  });

  it("substituir mantém posição e legenda", async () => {
    expect(await trocarArquivoFoto(arquivo("f2"))).toEqual({ ok: true });
    expect(foto("f2")).toMatchObject({ ordem: 1, legenda: "Sala" });
    expect(foto("f2")!.url).not.toBe(`${A}/2.jpg`);
    expect(fake.storage.remove).toHaveBeenCalledWith([`${A}/2.jpg`]);
  });

  it("grava, apara e remove a legenda", async () => {
    expect(await salvarLegenda(A, "f1", "  Fachada ")).toEqual({ ok: true });
    expect(foto("f1")!.legenda).toBe("Fachada");
    await salvarLegenda(A, "f1", " ");
    expect(foto("f1")!.legenda).toBeNull();
    expect(await salvarLegenda(A, "f1", "x".repeat(201))).toMatchObject({ ok: false });
  });

  it("sem a coluna no banco, não tenta gravar legenda", async () => {
    fotos().forEach((f) => delete f.legenda);
    expect(await salvarLegenda(A, "f1", "Fachada")).toMatchObject({ ok: false });
    expect("legenda" in foto("f1")!).toBe(false);
  });

  it("duplicar leva as legendas para a cópia", async () => {
    const resultado = (await duplicar(A)) as { id: string };
    const copiadas = fotos().filter((f) => f.imovel_id === resultado.id);
    expect(copiadas.map((f) => f.legenda ?? null)).toEqual([null, "Sala"]);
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

describe("exclusões", () => {
  it("sem a palavra EXCLUIR nada é apagado", async () => {
    for (const palavra of ["", "excluir", "sim"]) {
      expect(await excluirImovelDoApp(A, palavra)).toMatchObject({ ok: false });
      expect(await excluirClienteDoApp(A, palavra)).toMatchObject({ ok: false });
    }
    expect(fake.db.imoveis).toHaveLength(2);
    expect(fake.db.clientes).toHaveLength(2);
    expect(fake.storage.remove).not.toHaveBeenCalled();
  });

  it("excluir imóvel apaga os arquivos das fotos e depois o imóvel", async () => {
    await expect(excluirImovelDoApp(A, "EXCLUIR")).rejects.toThrow("NEXT_REDIRECT");
    expect(fake.storage.remove).toHaveBeenCalledWith([`${A}/1.jpg`, `${A}/2.jpg`]);
    expect(fake.db.imoveis.map((i) => i.id)).toEqual([B]);
    expect(fotos().map((f) => f.id)).toEqual(["f3"]);
  });

  it("se as fotos não saírem do storage, o imóvel não é excluído", async () => {
    fake.storage.remove.mockResolvedValueOnce({ data: null, error: { message: "sem rede" } });
    expect(await excluirImovelDoApp(A, "EXCLUIR")).toMatchObject({ ok: false });
    expect(fake.db.imoveis).toHaveLength(2);
    expect(fotos()).toHaveLength(3);
  });

  it("excluir cliente", async () => {
    await expect(excluirClienteDoApp(A, "EXCLUIR")).rejects.toThrow("NEXT_REDIRECT");
    expect(fake.db.clientes.map((c) => c.id)).toEqual([B]);
  });
});

describe("editar cliente", () => {
  const maria = () => fake.db.clientes.find((c) => c.id === A)!;

  it("grava todos os campos do painel admin", async () => {
    expect(await editarCliente(A, formularioCliente(), false)).toEqual({ ok: true, id: A });
    expect(maria()).toMatchObject({
      nome: "Maria Souza",
      finalidade: "aluguel",
      interesse_tipos: ["Casa"],
      valor_min: 500,
      valor_max: 1500,
      forma_pagamento: "a_vista",
      quartos_min: 2,
      vagas_min: 1,
      financiamento: "nao_aceita",
      temperatura: "quente",
      observacoes: "Prefere o centro",
      momento: "buscando",
    });
  });

  it.each([
    ["nome vazio", { nome: "" }],
    ["WhatsApp curto", { whatsapp: "123" }],
    ["mínimo maior que o máximo", { valor_min: 2000 }],
    ["quartos fora das opções", { quartos_min: 7 }],
  ])("recusa %s", async (_caso, mudancas) => {
    expect(await editarCliente(A, formularioCliente(mudancas), true)).toMatchObject({ ok: false });
    expect(maria().nome).toBe("Maria");
  });

  it("o próprio WhatsApp não conta; o de outro cliente avisa", async () => {
    expect(await editarCliente(A, formularioCliente({ whatsapp: "73999998888" }), false)).toMatchObject({ ok: true });
    const doJoao = formularioCliente({ whatsapp: "(73) 98888-7777" });
    expect(await editarCliente(A, doJoao, false)).toMatchObject({ duplicados: [{ id: B }] });
    expect(await editarCliente(A, doJoao, true)).toMatchObject({ ok: true });
  });

  it("momento: encerrar exige o motivo e registra no histórico", async () => {
    expect(await alterarMomento(A, "encerrado_sem_negocio")).toMatchObject({ ok: false });
    expect(maria().momento).toBe("buscando");
    expect(await alterarMomento(A, "encerrado_sem_negocio", "desistiu")).toEqual({ ok: true });
    expect(maria()).toMatchObject({ momento: "encerrado_sem_negocio", motivo_encerramento: "desistiu" });
    expect(fake.db.cliente_atividades).toHaveLength(1);
    expect(await alterarMomento(A, "inventado" as never)).toMatchObject({ ok: false });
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
