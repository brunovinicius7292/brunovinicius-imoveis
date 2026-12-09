import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LIMITE_ANUNCIOS_PORTAIS } from "@/lib/portais/limite";

const acao = vi.hoisted(() => ({ definirAnunciarPortais: vi.fn() }));
vi.mock("@/app/corretor/portais-actions", () => acao);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import BotaoAnunciarPortais from "@/components/corretor/BotaoAnunciarPortais";
import { PortaisProvider } from "@/components/corretor/PortaisProvider";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `id-${i}`);

function montar(selecionados: string[] | null, props: Partial<Parameters<typeof BotaoAnunciarPortais>[0]> = {}) {
  return render(
    <PortaisProvider selecionados={selecionados}>
      <BotaoAnunciarPortais id="alvo" publicado temFoto {...props} />
      <BotaoAnunciarPortais id="outro" publicado temFoto compacto />
    </PortaisProvider>
  );
}

beforeEach(() => acao.definirAnunciarPortais.mockReset());

describe("BotaoAnunciarPortais", () => {
  it("mostra o tamanho da seleção em todos os botões", () => {
    montar(ids(3));
    expect(screen.getAllByRole("button", { name: /Anunciar nos portais · 3 de 40/ })).toHaveLength(2);
  });

  it(`com ${LIMITE_ANUNCIOS_PORTAIS} selecionados, bloqueia o próximo sem chamar o servidor`, async () => {
    montar(ids(LIMITE_ANUNCIOS_PORTAIS));
    const [botao] = screen.getAllByRole("button", { name: /Anunciar nos portais · 40 de 40/ });
    expect(botao).toBeDisabled();
    await userEvent.click(botao);
    expect(acao.definirAnunciarPortais).not.toHaveBeenCalled();
    expect(screen.getAllByText(/Limite de 40 atingido/).length).toBeGreaterThan(0);
  });

  it("no limite, o selecionado continua podendo ser removido", () => {
    montar([...ids(LIMITE_ANUNCIOS_PORTAIS - 1), "alvo"]);
    expect(screen.getByRole("button", { name: /Nos portais \(tocar para remover\) · 40 de 40/ })).toBeEnabled();
  });

  it("sem foto: bloqueado, com a explicação", () => {
    montar([], { temFoto: false });
    expect(screen.getByText("Sem foto, não pode ser anunciado.")).toBeInTheDocument();
    expect(screen.getAllByRole("button")[0]).toBeDisabled();
  });

  it("ao selecionar, atualiza o contador de todos e mostra o aviso da leitura", async () => {
    acao.definirAnunciarPortais.mockResolvedValue({
      ok: true,
      selecionados: [...ids(3), "alvo"],
      apto: true,
      mensagem: "Selecionado e pronto para o feed. Ele só aparece nos portais quando o Canal Pro ler o feed.",
    });
    montar(ids(3));
    await userEvent.click(screen.getAllByRole("button")[0]);
    expect(acao.definirAnunciarPortais).toHaveBeenCalledWith("alvo", true);
    expect(await screen.findByText(/quando o Canal Pro ler o feed/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Nos portais .* · 4 de 40/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Anunciar nos portais · 4 de 40/ })).toBeInTheDocument();
  });

  it("migração pendente: avisa na ficha e some nos cartões", () => {
    montar(null);
    expect(screen.getByText(/aplique a migração/)).toBeInTheDocument();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});
