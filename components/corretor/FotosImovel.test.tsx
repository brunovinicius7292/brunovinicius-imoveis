import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import FotosImovel from "@/components/corretor/FotosImovel";

const acoes = vi.hoisted(() => ({
  apagarFoto: vi.fn(),
  apagarTodasFotos: vi.fn(),
  ordenarFotos: vi.fn(),
  salvarLegenda: vi.fn(),
  trocarArquivoFoto: vi.fn(),
  enviarFoto: vi.fn(),
}));
vi.mock("@/app/corretor/actions", () => acoes);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {} }) }));
vi.mock("@/components/corretor/Miniatura", () => ({
  default: ({ alt }: { alt: string }) => <span>{alt}</span>,
}));

const FOTOS = ["a", "b", "c"].map((id) => ({ id, caminho: `${id}.jpg`, url: `/${id}.jpg`, legenda: "" }));

beforeEach(() => {
  for (const acao of Object.values(acoes)) acao.mockResolvedValue({ ok: true });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

const montar = (temLegenda = true) => {
  render(<FotosImovel imovelId="i1" fotos={FOTOS} temLegenda={temLegenda} />);
  return userEvent.setup();
};
const naFoto = (n: number, nome: string) =>
  within(screen.getByRole("listitem", { name: `Foto ${n}` })).getByRole("button", { name: nome });

describe("fotos no app", () => {
  it("subir, descer e mover para o início mandam a ordem completa", async () => {
    const usuario = montar();
    await usuario.click(naFoto(2, "↑ Subir"));
    expect(acoes.ordenarFotos).toHaveBeenLastCalledWith("i1", ["b", "a", "c"]);
    await usuario.click(naFoto(1, "↓ Descer"));
    expect(acoes.ordenarFotos).toHaveBeenLastCalledWith("i1", ["a", "b", "c"]);
    await usuario.click(naFoto(3, "Mover para o início (capa)"));
    expect(acoes.ordenarFotos).toHaveBeenLastCalledWith("i1", ["c", "a", "b"]);
  });

  it("arrastar uma foto (computador) manda a ordem completa", async () => {
    montar();
    const transferencia = { setData: vi.fn(), effectAllowed: "", dropEffect: "" };
    const alca = screen.getByLabelText("Arrastar foto 3");
    expect(alca.getAttribute("draggable")).toBe("true");
    fireEvent.dragStart(alca, { dataTransfer: transferencia });
    const primeira = screen.getByRole("listitem", { name: "Foto 1" });
    fireEvent.dragOver(primeira, { dataTransfer: transferencia });
    fireEvent.drop(primeira, { dataTransfer: transferencia });
    await waitFor(() => expect(acoes.ordenarFotos).toHaveBeenCalledWith("i1", ["c", "a", "b"]));
    expect(await screen.findByText("Capa atualizada.")).toBeTruthy();
  });

  it("soltar na mesma foto ou algo vindo de fora não grava", () => {
    montar();
    const transferencia = { setData: vi.fn(), effectAllowed: "", dropEffect: "" };
    const segunda = screen.getByRole("listitem", { name: "Foto 2" });
    // Arquivo arrastado do computador: nenhuma foto foi pega.
    fireEvent.drop(segunda, { dataTransfer: transferencia });
    fireEvent.dragStart(screen.getByLabelText("Arrastar foto 2"), { dataTransfer: transferencia });
    fireEvent.drop(segunda, { dataTransfer: transferencia });
    expect(acoes.ordenarFotos).not.toHaveBeenCalled();
  });

  it("apagar pede confirmação", async () => {
    const confirmar = vi.spyOn(window, "confirm").mockReturnValue(false);
    const usuario = montar();
    await usuario.click(naFoto(2, "Apagar"));
    expect(acoes.apagarFoto).not.toHaveBeenCalled();

    confirmar.mockReturnValue(true);
    await usuario.click(naFoto(2, "Apagar"));
    expect(acoes.apagarFoto).toHaveBeenCalledWith("i1", "b");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("salva a legenda só quando ela muda", async () => {
    const usuario = montar();
    expect(screen.queryByRole("button", { name: "Salvar legenda" })).toBeNull();
    await usuario.type(screen.getByLabelText("Legenda da foto 1"), "Fachada");
    await usuario.click(screen.getByRole("button", { name: "Salvar legenda" }));
    expect(acoes.salvarLegenda).toHaveBeenCalledWith("i1", "a", "Fachada");
    expect(screen.queryByRole("button", { name: "Salvar legenda" })).toBeNull();
  });

  it("sem a coluna no banco, não mostra o campo de legenda", () => {
    montar(false);
    expect(screen.queryByLabelText("Legenda da foto 1")).toBeNull();
    expect(screen.getByText(/depois de atualizar o banco/)).toBeTruthy();
  });
});
