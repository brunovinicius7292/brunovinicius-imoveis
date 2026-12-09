import { describe, expect, it } from "vitest";
import {
  formatarCodigo,
  normalizarCategoria,
  numeroDoCodigo,
  PREFIXO_GENERICO,
  PREFIXOS,
  prefixoDaCategoria,
  proximoCodigoDaLista,
} from "@/lib/imoveis/codigo";

describe("formato do código", () => {
  it("prefixo + no mínimo 3 dígitos", () => {
    expect(formatarCodigo("AP", 1)).toBe("AP001");
    expect(formatarCodigo("AP", 42)).toBe("AP042");
    expect(formatarCodigo("AP", 999)).toBe("AP999");
    expect(formatarCodigo("AP", 1000)).toBe("AP1000");
  });

  it("lê o número de códigos do prefixo", () => {
    expect(numeroDoCodigo("AP007", "AP")).toBe(7);
    expect(numeroDoCodigo(" ap1000 ", "AP")).toBe(1000);
    expect(numeroDoCodigo("AP0050", "AP")).toBe(50);
    expect(numeroDoCodigo("CA001", "AP")).toBeNull();
    expect(numeroDoCodigo("AP-101", "AP")).toBeNull();
    expect(numeroDoCodigo("TMP-abc", "AP")).toBeNull();
    expect(numeroDoCodigo(null, "AP")).toBeNull();
  });
});

describe("prefixos e categoria", () => {
  it.each([
    ["Apartamento", "AP"],
    ["Casa", "CA"],
    ["Ponto Comercial", "PC"],
    ["Sala Comercial", "SC"],
    ["Prédio Inteiro", "PI"],
    ["Terreno", "TE"],
    ["Loja", "LO"],
    ["Galpão", "GA"],
    ["Lançamentos", "LA"],
  ])("%s -> %s", (categoria, prefixo) => {
    expect(prefixoDaCategoria(categoria)).toBe(prefixo);
  });

  it("ignora maiúsculas, acentos, espaços e plural", () => {
    expect(prefixoDaCategoria("Sala comercial")).toBe("SC");
    expect(prefixoDaCategoria("  SALA   COMERCIAL ")).toBe("SC");
    expect(prefixoDaCategoria("predio inteiro")).toBe("PI");
    expect(prefixoDaCategoria("GALPAO")).toBe("GA");
    expect(prefixoDaCategoria("galpões")).toBe("GA");
    expect(prefixoDaCategoria("Lançamento")).toBe("LA");
    expect(prefixoDaCategoria("apartamentos")).toBe("AP");
    expect(normalizarCategoria("Prédio  Inteiro")).toBe("predio inteiro");
  });

  it("categoria sem prefixo definido usa o genérico", () => {
    expect(PREFIXO_GENERICO).toBe("IM");
    expect(prefixoDaCategoria("Cobertura")).toBe("IM");
    expect(prefixoDaCategoria("")).toBe("IM");
    expect(prefixoDaCategoria(null)).toBe("IM");
  });

  it("nenhum prefixo se repete nem colide com o genérico", () => {
    const prefixos = Object.values(PREFIXOS).map((p) => p.prefixo);
    expect(new Set(prefixos).size).toBe(prefixos.length);
    expect(prefixos).not.toContain(PREFIXO_GENERICO);
    for (const prefixo of prefixos) expect(prefixo).toMatch(/^[A-Z]{2}$/);
  });
});

describe("próximo número por prefixo", () => {
  it("é o maior existente + 1, só do mesmo prefixo", () => {
    expect(proximoCodigoDaLista("AP", ["AP001", "AP007", "CA050", null, "AP-999", "ap010"])).toBe("AP011");
    expect(proximoCodigoDaLista("CA", ["AP001"])).toBe("CA001");
    expect(proximoCodigoDaLista("AP", ["AP999"])).toBe("AP1000");
    expect(proximoCodigoDaLista("TE", [])).toBe("TE001");
  });
});
