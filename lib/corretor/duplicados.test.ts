import { describe, expect, it } from "vitest";
import { encontrarClientesDuplicados, encontrarImoveisDuplicados } from "@/lib/corretor/duplicados";

describe("duplicados", () => {
  const clientes = [
    { id: "a", whatsapp: "(73) 99999-8888" },
    { id: "b", whatsapp: "73 98888-7777" },
  ];
  const imoveis = [{ id: "i", titulo: "Casa no  São Caetano", preco: 250000 }];

  it("cliente: compara o WhatsApp normalizado", () => {
    expect(encontrarClientesDuplicados(clientes, "+55 73999998888").map((c) => c.id)).toEqual(["a"]);
    expect(encontrarClientesDuplicados(clientes, "73 91111-2222")).toEqual([]);
  });

  it("imóvel: exige título E preço iguais", () => {
    const achar = (titulo: string, preco: number) =>
      encontrarImoveisDuplicados(imoveis, { titulo, preco }).length;

    expect(achar("casa no sao caetano", 250000)).toBe(1);
    expect(achar("Casa no São Caetano", 260000)).toBe(0);
    expect(achar("Casa no Centro", 250000)).toBe(0);
  });
});
