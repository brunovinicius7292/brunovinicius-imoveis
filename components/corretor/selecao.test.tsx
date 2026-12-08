import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SelecaoProvider, useSelecao } from "@/components/public/SelecaoProvider";
import BotaoSelecionar from "@/components/corretor/BotaoSelecionar";

const CHAVE = "teste:selecao-corretor";

function Painel() {
  const { selecionados, limparSelecao } = useSelecao();
  return (
    <>
      <p data-testid="ids">{selecionados.join(",")}</p>
      <button onClick={limparSelecao}>Limpar</button>
    </>
  );
}

function montar() {
  return render(
    <SelecaoProvider chave={CHAVE}>
      <BotaoSelecionar id="a" publicado />
      <BotaoSelecionar id="b" publicado />
      <BotaoSelecionar id="rascunho" publicado={false} />
      <Painel />
    </SelecaoProvider>
  );
}

const ids = () => screen.getByTestId("ids").textContent;

// No Node 26 o jsdom dos testes fica sem localStorage: usa um em memória.
const memoria = new Map<string, string>();
Object.defineProperty(window, "localStorage", {
  configurable: true,
  value: {
    getItem: (chave: string) => memoria.get(chave) ?? null,
    setItem: (chave: string, valor: string) => void memoria.set(chave, valor),
  },
});

afterEach(() => {
  cleanup();
  memoria.clear();
});

describe("seleção do corretor", () => {
  it("adiciona, remove e limpa, guardando só ids", async () => {
    const usuario = userEvent.setup();
    montar();
    const [a, b] = screen.getAllByRole("button", { name: "Selecionar" });

    await usuario.click(a);
    await usuario.click(b);
    expect(ids()).toBe("a,b");
    expect(JSON.parse(window.localStorage.getItem(CHAVE)!)).toEqual(["a", "b"]);

    await usuario.click(a); // o mesmo botão desmarca
    expect(ids()).toBe("b");

    await usuario.click(screen.getByRole("button", { name: "Limpar" }));
    expect(ids()).toBe("");
    expect(JSON.parse(window.localStorage.getItem(CHAVE)!)).toEqual([]);
  });

  it("mantém a seleção ao remontar a tela", async () => {
    window.localStorage.setItem(CHAVE, JSON.stringify(["b"]));
    montar();
    expect(ids()).toBe("b");
  });

  it("imóvel não publicado não pode ser selecionado", () => {
    montar();
    expect(screen.getAllByRole("button", { name: "Selecionar" })).toHaveLength(2);
    expect(screen.getByText("Publique para poder selecionar.")).toBeInTheDocument();
  });
});
