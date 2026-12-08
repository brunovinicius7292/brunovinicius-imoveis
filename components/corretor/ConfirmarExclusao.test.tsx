import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ConfirmarExclusao from "@/components/corretor/ConfirmarExclusao";

const selecao = vi.hoisted(() => ({
  estaSelecionado: vi.fn(() => true),
  removerDaSelecao: vi.fn(),
  alternarSelecao: vi.fn(),
}));
vi.mock("@/components/public/SelecaoProvider", () => ({ useSelecao: () => selecao }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const botao = (nome: string) => screen.getByRole("button", { name: nome }) as HTMLButtonElement;

describe("confirmar exclusão", () => {
  it("exige abrir o aviso e digitar EXCLUIR", async () => {
    const excluir = vi.fn().mockResolvedValue(undefined);
    const usuario = userEvent.setup();
    render(<ConfirmarExclusao rotulo="Excluir imóvel" nome="Casa" avisos={["Links param de abrir."]} excluir={excluir} />);

    await usuario.click(botao("Excluir imóvel"));
    expect(screen.getByText("Links param de abrir.")).toBeTruthy();
    expect(botao("Excluir de vez").disabled).toBe(true);

    const campo = screen.getByLabelText("Digite EXCLUIR para confirmar");
    await usuario.type(campo, "exclui");
    expect(botao("Excluir de vez").disabled).toBe(true);
    expect(excluir).not.toHaveBeenCalled();

    await usuario.type(campo, "r");
    await usuario.click(botao("Excluir de vez"));
    expect(excluir).toHaveBeenCalledWith("EXCLUIR");
  });

  it("se falhar, mostra o erro e devolve o imóvel à seleção", async () => {
    const excluir = vi.fn().mockResolvedValue({ ok: false, erro: "Não deu." });
    const usuario = userEvent.setup();
    render(<ConfirmarExclusao rotulo="Excluir imóvel" nome="Casa" avisos={[]} excluir={excluir} retirarDaSelecao="i1" />);
    await usuario.click(botao("Excluir imóvel"));
    await usuario.type(screen.getByLabelText("Digite EXCLUIR para confirmar"), "EXCLUIR");
    await usuario.click(botao("Excluir de vez"));

    expect(selecao.removerDaSelecao).toHaveBeenCalledWith("i1");
    expect(selecao.alternarSelecao).toHaveBeenCalledWith("i1");
    expect(screen.getByRole("alert").textContent).toBe("Não deu.");
  });
});
