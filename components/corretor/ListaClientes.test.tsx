import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ListaClientes from "@/components/corretor/ListaClientes";
import type { ClienteDaLista } from "@/components/corretor/resumos";

afterEach(cleanup);

const cliente = (id: string, nome: string, extra: Partial<ClienteDaLista> = {}): ClienteDaLista => ({
  id,
  nome,
  whatsapp: "73999998888",
  finalidade: "venda",
  criadoEm: "2026-12-01T12:00:00Z",
  momento: "buscando",
  temperatura: "morno",
  formaPagamento: "indefinido",
  interesseTipos: [],
  ...extra,
});

const CLIENTES = [
  cliente("1", "Ana", { temperatura: "quente", interesseTipos: ["Casa"] }),
  cliente("2", "Bia", { finalidade: "aluguel", momento: "em_negociacao" }),
  cliente("3", "Caio", { momento: "fechado" }),
];

describe("lista de clientes", () => {
  it("começa com todos e filtra por momento e temperatura, como no admin", async () => {
    const usuario = userEvent.setup();
    render(<ListaClientes clientes={CLIENTES} />);
    expect(screen.getByRole("status").textContent).toBe("3 cliente(s)");

    await usuario.click(screen.getByRole("button", { name: "Filtros" }));
    await usuario.selectOptions(screen.getByLabelText("Momento"), "buscando");
    expect(screen.getByRole("status").textContent).toBe("1 cliente(s)");
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filtros (1)" })).toBeTruthy();

    await usuario.selectOptions(screen.getByLabelText("Temperatura"), "frio");
    expect(screen.getByRole("status").textContent).toBe("0 cliente(s)");

    await usuario.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(screen.getByRole("status").textContent).toBe("3 cliente(s)");
  });

  it("filtra por finalidade e interesse junto com a busca", async () => {
    const usuario = userEvent.setup();
    render(<ListaClientes clientes={CLIENTES} />);
    await usuario.selectOptions(screen.getByLabelText("Finalidade"), "aluguel");
    expect(screen.getByRole("status").textContent).toBe("1 cliente(s)");
    await usuario.selectOptions(screen.getByLabelText("Finalidade"), "");
    await usuario.selectOptions(screen.getByLabelText("Interesse"), "casa");
    await usuario.type(screen.getByLabelText("Buscar cliente por nome ou WhatsApp"), "an");
    expect(screen.getByRole("status").textContent).toBe("1 cliente(s)");
    expect(screen.getByText("Ana")).toBeTruthy();
  });
});
