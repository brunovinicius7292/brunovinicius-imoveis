import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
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
