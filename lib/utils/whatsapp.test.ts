import { describe, expect, it } from "vitest";
import { linkWhatsapp, normalizarWhatsapp } from "@/lib/utils/whatsapp";
import { clienteCorrespondeBusca } from "@/lib/corretor/busca";

describe("normalizarWhatsapp", () => {
  it.each([
    ["(73) 99999-8888", "5573999998888"],
    ["73999998888", "5573999998888"],
    ["+55 73 99999-8888", "5573999998888"],
    ["5573999998888", "5573999998888"],
    ["073 99999-8888", "5573999998888"],
    ["(73) 3211-4455", "557332114455"],
    // DDD 55 não pode ser confundido com o código do país
    ["(55) 99999-8888", "5555999998888"],
  ])("%s -> %s", (entrada, esperado) => {
    expect(normalizarWhatsapp(entrada)).toBe(esperado);
  });

  it("monta o link wa.me sem + e sem símbolos", () => {
    expect(linkWhatsapp("+55 (73) 99999-8888")).toBe("https://wa.me/5573999998888");
  });
});

describe("busca de cliente", () => {
  const cliente = { nome: "João da Silva", whatsapp: "(73) 99999-8888" };

  it("acha pelo número com e sem 55, ignorando símbolos", () => {
    for (const q of ["99999-8888", "73999998888", "5573999998888", "+55 (73) 99999 8888"]) {
      expect(clienteCorrespondeBusca(cliente, q)).toBe(true);
    }
    expect(clienteCorrespondeBusca(cliente, "98888-7777")).toBe(false);
  });

  it("acha pelo nome sem diferenciar acento e maiúsculas", () => {
    expect(clienteCorrespondeBusca(cliente, "joao")).toBe(true);
    expect(clienteCorrespondeBusca(cliente, "maria")).toBe(false);
  });
});
