import { describe, expect, it } from "vitest";
import { mapearTipoPortal } from "@/lib/portais/tipos-portal";

describe("mapearTipoPortal", () => {
  it.each([
    ["Apartamento", "Residential / Apartment", "Residential"],
    ["Casa", "Residential / Home", "Residential"],
    ["Terreno", "Residential / Land Lot", "Residential"],
    ["Sala Comercial", "Commercial / Office", "Commercial"],
    ["Ponto Comercial", "Commercial / Business", "Commercial"],
    ["Loja", "Commercial / Business", "Commercial"],
    ["Galpão", "Commercial / Industrial", "Commercial"],
    ["Prédio Inteiro", "Commercial / Edificio Comercial", "Commercial"],
    ["Cobertura", "Residential / Penthouse", "Residential"],
    ["Casa de Condomínio", "Residential / Condo", "Residential"],
    ["Kitnet", "Residential / Kitnet", "Residential"],
    ["Chácara", "Residential / Farm Ranch", "Residential"],
    ["Sítio", "Residential / Agricultural", "Residential"],
  ])("%s -> %s", (tipo, propertyType, usageType) => {
    expect(mapearTipoPortal(tipo)).toEqual({ ok: true, propertyType, usageType });
  });

  it("ignora maiúsculas, acentos e espaços extras", () => {
    expect(mapearTipoPortal("  GALPAO ")).toMatchObject({ ok: true, propertyType: "Commercial / Industrial" });
    expect(mapearTipoPortal("sala   comercial")).toMatchObject({ ok: true, propertyType: "Commercial / Office" });
    expect(mapearTipoPortal("apartamentos")).toMatchObject({ ok: true, propertyType: "Residential / Apartment" });
  });

  it("Lançamentos não tem tipo de portal", () => {
    expect(mapearTipoPortal("Lançamentos")).toEqual({ ok: false, motivo: "lancamento" });
    expect(mapearTipoPortal("lancamento")).toEqual({ ok: false, motivo: "lancamento" });
  });

  it("categoria sem equivalente claro fica de fora", () => {
    expect(mapearTipoPortal("Imóvel rural misto")).toEqual({ ok: false, motivo: "sem_equivalente" });
    expect(mapearTipoPortal("")).toEqual({ ok: false, motivo: "vazio" });
    expect(mapearTipoPortal(null)).toEqual({ ok: false, motivo: "vazio" });
  });
});
