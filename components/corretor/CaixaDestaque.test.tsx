import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LIMITE_DESTAQUES_PORTAIS } from "@/lib/portais/limite";

const acao = vi.hoisted(() => ({ definirAnunciarPortais: vi.fn(), definirDestaquePortais: vi.fn() }));
vi.mock("@/app/corretor/portais-actions", () => acao);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import CaixaDestaque, { ContadorDestaques } from "@/components/corretor/CaixaDestaque";
import { PortaisProvider } from "@/components/corretor/PortaisProvider";

const ids = (n: number, prefixo = "id") => Array.from({ length: n }, (_, i) => `${prefixo}-${i}`);

function montar(selecionados: string[] | null, destaques: string[] | null, alvo = "alvo") {
  return render(
    <PortaisProvider selecionados={selecionados} destaques={destaques}>
      <ContadorDestaques />
      <CaixaDestaque id={alvo} />
    </PortaisProvider>
  );
}

beforeEach(() => {
  acao.definirAnunciarPortais.mockReset();
  acao.definirDestaquePortais.mockReset();
});

describe("CaixaDestaque", () => {
  it("mostra o contador X de 5", () => {
    montar([...ids(3), "alvo"], ids(2));
    expect(screen.getByText("2 de 5")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Destaque · 2 de 5/ })).not.toBeChecked();
  });

  it("imóvel fora da seleção: caixinha desabilitada, com a explicação, sem chamar o servidor", async () => {
    montar(ids(3), []);
    const caixa = screen.getByRole("checkbox", { name: /Destaque/ });
    expect(caixa).toBeDisabled();
    await userEvent.click(caixa);
    expect(acao.definirDestaquePortais).not.toHaveBeenCalled();
    expect(screen.getByText(/Selecione para os portais para poder marcar como destaque/)).toBeInTheDocument();
  });

  it(`com ${LIMITE_DESTAQUES_PORTAIS} destaques, tentar o próximo mostra a mensagem e não chama o servidor`, async () => {
    const destaques = ids(LIMITE_DESTAQUES_PORTAIS);
    montar([...destaques, "alvo"], destaques);
    await userEvent.click(screen.getByRole("checkbox", { name: /Destaque · 5 de 5/ }));
    expect(acao.definirDestaquePortais).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Limite de 5 destaques atingido. Tire o destaque de outro imóvel antes."
    );
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  it("no limite, um destaque continua podendo ser tirado", async () => {
    const destaques = [...ids(LIMITE_DESTAQUES_PORTAIS - 1), "alvo"];
    acao.definirDestaquePortais.mockResolvedValue({ ok: true, destaques: ids(4), mensagem: "Destaque removido (4 de 5)." });
    montar(destaques, destaques);
    const caixa = screen.getByRole("checkbox", { name: /Destaque · 5 de 5/ });
    expect(caixa).toBeChecked();
    await userEvent.click(caixa);
    expect(acao.definirDestaquePortais).toHaveBeenCalledWith("alvo", false);
    expect(await screen.findByRole("status")).toHaveTextContent("Destaque removido");
    expect(screen.getByRole("checkbox", { name: /4 de 5/ })).not.toBeChecked();
  });

  it("ao marcar, atualiza o contador", async () => {
    acao.definirDestaquePortais.mockResolvedValue({ ok: true, destaques: ["alvo"], mensagem: "Em destaque (1 de 5)." });
    montar(["alvo"], []);
    await userEvent.click(screen.getByRole("checkbox"));
    expect(acao.definirDestaquePortais).toHaveBeenCalledWith("alvo", true);
    expect(await screen.findByRole("checkbox", { name: /1 de 5/ })).toBeChecked();
    expect(screen.getByText("1 de 5")).toBeInTheDocument();
  });

  it("migração do destaque pendente: sem caixinha, com aviso", () => {
    montar(["alvo"], null);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByText(/20261210120000_imoveis_destaque_portais\.sql/)).toBeInTheDocument();
  });
});
