import { describe, expect, it } from "vitest";
import { avaliarCompatibilidade, sugerirClientes, sugerirImoveis } from "@/lib/matching/compatibilidade";
import { Cliente } from "@/lib/types/cliente";
import { Imovel } from "@/lib/types/imovel";

const cliente: Cliente = {
  id: "c1",
  nome: "Cliente",
  whatsapp: "73999998888",
  finalidade: "venda",
  interesseTipos: [],
  valorMax: 300000,
  formaPagamento: "indefinido",
  quartosMin: 2,
  vagasMin: 1,
  financiamento: "indiferente",
  temperatura: "morno",
  momento: "buscando",
  criadoEm: "2026-01-01T00:00:00Z",
};

const imovel: Imovel = {
  id: "i1",
  titulo: "Casa",
  tipo: "casa",
  finalidade: "venda",
  preco: 250000,
  cidade: "Itabuna",
  bairro: "Centro",
  quartos: 2,
  banheiros: 1,
  vagas: 1,
  areaM2: 80,
  fotoCapaUrl: "",
  publicado: true,
  status: "disponivel",
  slug: "casa",
};

const compativel = (i: Partial<Imovel>) =>
  avaliarCompatibilidade(cliente, { ...imovel, ...i }).compativel;

describe("regra de compatibilidade", () => {
  it("quartos e vagas são mínimos: mais continua compatível, menos não", () => {
    expect(compativel({})).toBe(true);
    expect(compativel({ quartos: 5, vagas: 3 })).toBe(true);
    expect(compativel({ quartos: 1 })).toBe(false);
    expect(compativel({ vagas: 0 })).toBe(false);
  });

  it("respeita o valor máximo", () => {
    expect(compativel({ preco: 300001 })).toBe(false);
  });

  it("só imóveis publicados, nos dois sentidos", () => {
    const rascunho = { ...imovel, id: "i2", publicado: false };

    expect(sugerirImoveis(cliente, [imovel, rascunho]).map((s) => s.item.id)).toEqual(["i1"]);
    expect(sugerirClientes(rascunho, [cliente])).toEqual([]);
    expect(sugerirClientes(imovel, [cliente])).toHaveLength(1);
  });

  it("traz o motivo em texto curto e ignora pares ocultados", () => {
    expect(sugerirImoveis(cliente, [imovel])[0].motivo).toBe(
      "2 quartos, 1 vaga, dentro do orçamento"
    );
    expect(sugerirImoveis(cliente, [imovel], new Set(["i1"]))).toEqual([]);
  });
});
