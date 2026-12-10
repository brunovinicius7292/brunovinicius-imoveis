import { describe, expect, it } from "vitest";
import { contarFiltrosCliente, filtrarClientes, opcoesDeInteresse } from "@/lib/corretor/filtros-clientes";

const cliente = (nome: string, extra: Partial<Parameters<typeof filtrarClientes>[0][number]> = {}) => ({
  nome,
  finalidade: "venda" as const,
  momento: "buscando" as const,
  temperatura: "morno" as const,
  formaPagamento: "indefinido" as const,
  interesseTipos: [] as string[],
  ...extra,
});

const lista = [
  cliente("Ana", { interesseTipos: ["Apartamento"], temperatura: "quente" }),
  cliente("Bia", { finalidade: "aluguel", momento: "em_negociacao", interesseTipos: [" apartamento ", "Casa"] }),
  cliente("Caio", { momento: "fechado", formaPagamento: "financiado", interesseTipos: ["casa"] }),
];
const nomes = (l: { nome: string }[]) => l.map((c) => c.nome);

describe("filtros de clientes", () => {
  it("sem filtro mostra todos", () => {
    expect(nomes(filtrarClientes(lista, {}))).toEqual(["Ana", "Bia", "Caio"]);
  });

  it("finalidade, momento, temperatura e pagamento", () => {
    expect(nomes(filtrarClientes(lista, { finalidade: "aluguel" }))).toEqual(["Bia"]);
    expect(nomes(filtrarClientes(lista, { momento: "buscando" }))).toEqual(["Ana"]);
    expect(nomes(filtrarClientes(lista, { temperatura: "quente" }))).toEqual(["Ana"]);
    expect(nomes(filtrarClientes(lista, { formaPagamento: "financiado" }))).toEqual(["Caio"]);
    expect(nomes(filtrarClientes(lista, { finalidade: "venda", momento: "fechado" }))).toEqual(["Caio"]);
  });

  it("interesse ignora maiúsculas e espaços", () => {
    expect(nomes(filtrarClientes(lista, { interesse: "apartamento" }))).toEqual(["Ana", "Bia"]);
    expect(nomes(filtrarClientes(lista, { interesse: "casa" }))).toEqual(["Bia", "Caio"]);
  });

  it("opções de interesse sem repetição, em ordem alfabética", () => {
    expect(opcoesDeInteresse(lista)).toEqual([
      { chave: "apartamento", rotulo: "Apartamento" },
      { chave: "casa", rotulo: "Casa" },
    ]);
  });

  it("conta só os filtros preenchidos", () => {
    expect(contarFiltrosCliente({})).toBe(0);
    expect(contarFiltrosCliente({ finalidade: "venda", momento: undefined, interesse: "casa" })).toBe(2);
  });
});
