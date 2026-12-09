import { describe, expect, it } from "vitest";
import { calcularPlano, conteudoDoPlano, gerarCsvReferencia, ImovelParaCodigo } from "@/lib/imoveis/renumeracao";

const imovel = (id: string, tipo: string, criadoEm: string | null, codigo: string | null = null): ImovelParaCodigo => ({
  id,
  titulo: `Imóvel ${id}`,
  tipo,
  codigo,
  criadoEm,
});

describe("calcularPlano", () => {
  const base = [
    imovel("c", "Casa", "2026-03-01T10:00:00Z", "CA001"),
    imovel("a2", "Apartamento", "2026-02-01T10:00:00Z", "AP-77"), // fora do padrão
    imovel("a1", "apartamento", "2026-01-01T10:00:00Z", "AP002"), // já tem código
    imovel("b", "Sala comercial", "2026-01-15T10:00:00Z", null),
    imovel("a3", "Apartamento", "2026-02-01T10:00:00Z", "AP001"), // mesmo horário de a2: desempate por id
    imovel("x", "Cobertura", "2026-04-01T10:00:00Z", "COB-1"),
  ];

  it("renumera todos pela ordem de cadastro, por prefixo, inclusive os que já têm código", () => {
    const { itens } = calcularPlano(base);
    const novo = Object.fromEntries(itens.map((i) => [i.id, i.codigoNovo]));
    expect(novo).toEqual({ a1: "AP001", a2: "AP002", a3: "AP003", b: "SC001", c: "CA001", x: "IM001" });
    expect(itens.map((i) => i.id)).toEqual(["a1", "b", "a2", "a3", "c", "x"]);
    expect(itens.find((i) => i.id === "c")?.muda).toBe(false);
    expect(itens.find((i) => i.id === "a1")?.muda).toBe(true); // AP002 -> AP001
  });

  it("nunca repete código", () => {
    const { itens } = calcularPlano(base);
    expect(new Set(itens.map((i) => i.codigoNovo)).size).toBe(itens.length);
  });

  it("resume quantidades, categorias sem prefixo e repetidos de hoje", () => {
    const { resumo } = calcularPlano([...base, imovel("d", "Casa", "2026-05-01T00:00:00Z", "ca001 ")]);
    expect(resumo.total).toBe(7);
    expect(resumo.comCodigo).toBe(6);
    expect(resumo.mudam).toBe(6);
    expect(resumo.jaCertos).toBe(1);
    expect(resumo.porPrefixo).toEqual([
      { prefixo: "AP", quantidade: 3 },
      { prefixo: "CA", quantidade: 2 },
      { prefixo: "IM", quantidade: 1 },
      { prefixo: "SC", quantidade: 1 },
    ]);
    expect(resumo.categoriasSemPrefixo).toEqual([{ categoria: "Cobertura", quantidade: 1 }]);
    expect(resumo.repetidosHoje).toEqual([{ codigo: "CA001", quantidade: 2 }]);
  });

  it("é determinístico: o estado final não depende dos códigos atuais", () => {
    const depoisDeInterromper = base.map((i) => ({ ...i, codigo: i.id === "a1" ? "TMP-a1" : i.codigo }));
    expect(conteudoDoPlano(calcularPlano(depoisDeInterromper).itens)).toBe(conteudoDoPlano(calcularPlano(base).itens));
    // Já renumerado: nada muda.
    const final = calcularPlano(base).itens.map((i) => imovel(i.id, i.tipo, base.find((b) => b.id === i.id)!.criadoEm, i.codigoNovo));
    expect(calcularPlano(final).resumo.mudam).toBe(0);
  });

  it("código com espaço ou minúsculo também é corrigido", () => {
    const { itens } = calcularPlano([imovel("a", "Casa", "2026-01-01T00:00:00Z", " ca001")]);
    expect(itens[0]).toMatchObject({ codigoNovo: "CA001", muda: true });
  });
});

describe("CSV de referência", () => {
  it("tem cabeçalho, BOM, separador ; e escapa texto", () => {
    const { itens } = calcularPlano([
      { id: "1", titulo: 'Casa "boa"; centro', tipo: "Casa", codigo: "X1", criadoEm: "2026-01-01" },
      { id: "2", titulo: "Terreno", tipo: "Terreno", codigo: null, criadoEm: "2026-01-02" },
    ]);
    const csv = gerarCsvReferencia(itens);
    expect(csv.startsWith("﻿id;titulo;codigo_antigo;codigo_novo\r\n")).toBe(true);
    expect(csv).toContain('1;"Casa ""boa""; centro";X1;CA001\r\n');
    expect(csv).toContain("2;Terreno;;TE001\r\n");
  });
});
