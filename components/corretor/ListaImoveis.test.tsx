import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ListaImoveis, { ItemLista } from "@/components/corretor/ListaImoveis";
import { SelecaoProvider } from "@/components/public/SelecaoProvider";
import type { ImovelResumo } from "@/components/corretor/Cartoes";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

// No Node 26 o jsdom dos testes fica sem localStorage: usa um em memória.
const memoria = new Map<string, string>();
Object.defineProperty(window, "localStorage", {
  configurable: true,
  value: {
    getItem: (chave: string) => memoria.get(chave) ?? null,
    setItem: (chave: string, valor: string) => void memoria.set(chave, valor),
  },
});

const dois: ImovelResumo = {
  id: "dois",
  titulo: "Casa dos dois preços",
  bairro: "Centro",
  finalidade: "venda_aluguel",
  preco: 400000,
  precoAluguel: 1500,
  quartos: 2,
  vagas: 1,
  publicado: true,
  fotoCapaUrl: "",
};
const agrupados: ItemLista[] = [
  { grupo: "venda", imovel: dois },
  { grupo: "aluguel", imovel: dois },
];

function montar(props: Partial<React.ComponentProps<typeof ListaImoveis>> = {}) {
  return render(
    <SelecaoProvider chave="teste:busca">
      <ListaImoveis
        filtrosDaUrl={{ ordem: "recentes" }}
        itens={agrupados}
        categorias={["Casa", "Terreno"]}
        bairros={["Centro"]}
        {...props}
      />
    </SelecaoProvider>
  );
}

const ultimaUrl = () => replace.mock.calls.at(-1)?.[0];

afterEach(() => {
  cleanup();
  memoria.clear();
  replace.mockClear();
});

describe("busca de imóveis do corretor", () => {
  it("agrupa com o preço de cada finalidade e conta o imóvel uma vez", async () => {
    const usuario = userEvent.setup();
    montar();

    expect(screen.getByRole("status").textContent).toBe("1 imóvel");
    const venda = screen.getByRole("region", { name: "Venda" });
    const aluguel = screen.getByRole("region", { name: "Aluguel" });
    expect(venda.textContent).toContain("400.000");
    expect(aluguel.textContent).toContain("1.500");
    expect(aluguel.textContent).not.toContain("400.000");

    // selecionar num grupo marca o mesmo imóvel no outro
    await usuario.click(within(venda).getByRole("button", { name: "Selecionar" }));
    expect(within(aluguel).getByRole("button").getAttribute("aria-pressed")).toBe("true");
  });

  it("aplica o painel, conta os filtros ativos e limpa", async () => {
    const usuario = userEvent.setup();
    montar();

    await usuario.click(screen.getByRole("button", { name: "Filtros" }));
    await usuario.selectOptions(screen.getByLabelText("Quartos"), "2");
    await usuario.type(screen.getByLabelText("Preço máximo"), "450000");
    await usuario.click(screen.getByRole("button", { name: "Ver imóveis" }));

    expect(ultimaUrl()).toBe("/corretor/imoveis?quartos_min=2&preco_max=450000");
    expect(screen.getByRole("button", { name: "Filtros (2)" })).toBeTruthy();

    await usuario.selectOptions(screen.getByLabelText("Ordenar por"), "preco_asc");
    expect(ultimaUrl()).toBe("/corretor/imoveis?quartos_min=2&preco_max=450000&ordem=preco_asc");

    await usuario.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(ultimaUrl()).toBe("/corretor/imoveis?ordem=preco_asc");
  });

  it("não deixa aplicar mínimo maior que o máximo", async () => {
    const usuario = userEvent.setup();
    montar();

    await usuario.click(screen.getByRole("button", { name: "Filtros" }));
    await usuario.type(screen.getByLabelText("Preço mínimo"), "500");
    await usuario.type(screen.getByLabelText("Preço máximo"), "100");

    expect(screen.getByRole("alert")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Ver imóveis" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("abre já preenchida com os filtros da URL, em lista única", async () => {
    const usuario = userEvent.setup();
    montar({
      filtrosDaUrl: { finalidade: "aluguel", precoMax: 2000, ordem: "recentes" },
      itens: [{ grupo: "aluguel", imovel: dois }],
    });

    expect(screen.queryByRole("region")).toBeNull();
    await usuario.click(screen.getByRole("button", { name: "Filtros (2)" }));
    expect((screen.getByLabelText("Finalidade") as HTMLSelectElement).value).toBe("aluguel");
    expect((screen.getByLabelText("Preço máximo") as HTMLInputElement).value).toMatch(/2\.000/);
  });

  it("a busca por texto espera a digitação antes de consultar", async () => {
    const usuario = userEvent.setup();
    montar();

    await usuario.type(screen.getByLabelText("Buscar imóvel"), "casa");
    expect(replace).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(ultimaUrl()).toBe("/corretor/imoveis?q=casa"));
    expect(replace).toHaveBeenCalledTimes(1);
  });
});
