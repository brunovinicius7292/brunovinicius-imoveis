import { describe, expect, it } from "vitest";
import { descreverItem, opcoesParaAdicionar, resumirClientesDoImovel, resumirRadar } from "@/lib/corretor/radar";
import type { Imovel } from "@/lib/types/imovel";
import type { ImovelComRelacao, RadarDoCliente } from "@/lib/supabase/compatibilidade-admin";

const imovel = (id: string, extra: Partial<Imovel> = {}): Imovel => ({
  id,
  titulo: `Imóvel ${id}`,
  descricao: "texto longo que não precisa ir para o navegador",
  tipo: "Casa",
  finalidade: "venda",
  preco: 100,
  cidade: "Ilhéus",
  bairro: "Centro",
  quartos: 2,
  banheiros: 1,
  vagas: 1,
  areaM2: 50,
  fotoCapaUrl: "",
  publicado: true,
  status: "disponivel",
  slug: `imovel-${id}`,
  ...extra,
});

const item = (id: string, relacao: Partial<ImovelComRelacao["relacao"]> | null = null): ImovelComRelacao => ({
  imovel: imovel(id),
  resultado: { compativel: true, classificacao: "alta", motivos: ["Casa", "até R$ 100"] },
  relacao: relacao
    ? { id: `r${id}`, clienteId: "c", imovelId: id, origem: "automatica", estado: "sugerido", criadoEm: "", atualizadoEm: "", ...relacao }
    : null,
});

describe("opções para adicionar à mão", () => {
  it("só disponíveis, publicados e fora de todas as listas do radar", () => {
    const radar: RadarDoCliente = {
      sugeridos: [item("a")],
      manuais: [item("b", { origem: "manual" })],
      ocultos: [item("c", { estado: "oculto" })],
    };
    const todos = [
      imovel("a"),
      imovel("b"),
      imovel("c"),
      imovel("d", { codigo: "CA004" }),
      imovel("e", { publicado: false }),
      imovel("f", { status: "vendido" }),
    ];
    expect(opcoesParaAdicionar(todos, radar)).toEqual([
      { id: "d", titulo: "Imóvel d", tipo: "Casa", bairro: "Centro", cidade: "Ilhéus", codigo: "CA004" },
    ]);
  });
});

describe("resumo do radar", () => {
  it("leva estado e origem, sem a descrição do imóvel", () => {
    const resumo = resumirRadar({ sugeridos: [item("a", { estado: "favorito" })], manuais: [item("b", { origem: "manual" })], ocultos: [] });
    expect(resumo.sugeridos[0]).toMatchObject({ estado: "favorito", manual: false, compativel: true, classificacao: "alta" });
    expect(resumo.manuais[0]).toMatchObject({ estado: "sugerido", manual: true });
    expect("descricao" in resumo.sugeridos[0].imovel).toBe(false);
    expect(resumo.sugeridos[0].imovel.slug).toBe("imovel-a");
  });

  it("clientes do imóvel incluem os ligados à mão", () => {
    const [cliente] = resumirClientesDoImovel([
      {
        cliente: { id: "c1", nome: "Ana", whatsapp: "73999998888", finalidade: "venda", criadoEm: "x" } as any,
        resultado: { compativel: false, classificacao: "baixa", motivos: [] },
        relacao: { id: "r", clienteId: "c1", imovelId: "a", origem: "manual", estado: "enviado", criadoEm: "", atualizadoEm: "" },
      },
    ]);
    expect(cliente).toMatchObject({ id: "c1", nome: "Ana", manual: true, estado: "enviado", compativel: false });
    expect(descreverItem(cliente)).toBe("Adicionado à mão · Enviado");
  });
});

describe("descrição do cartão", () => {
  it("mostra compatibilidade, motivos e marcações", () => {
    expect(
      descreverItem({ compativel: true, classificacao: "alta", motivos: ["Casa", "financiável"], estado: "favorito", manual: false })
    ).toBe("Alta compatibilidade: Casa, financiável · Favorito");
    expect(descreverItem({ compativel: false, classificacao: "baixa", motivos: [], estado: null, manual: false })).toBe("");
  });
});
