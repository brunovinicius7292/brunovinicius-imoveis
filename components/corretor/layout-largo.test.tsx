// Layout para computador: atalhos de teclado, menu lateral e filtros ao lado
// da lista. No celular nada disso aparece nem muda o que já existia.
import { useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ehCampoDeTexto, useAtalhoBusca, useEscFecha } from "@/components/corretor/teclado";
import { secaoAtiva } from "@/components/corretor/Navegacao";
import PainelFiltros from "@/components/corretor/PainelFiltros";
import ConfirmarExclusao from "@/components/corretor/ConfirmarExclusao";

vi.mock("@/components/public/SelecaoProvider", () => ({
  useSelecao: () => ({ estaSelecionado: () => false, removerDaSelecao: vi.fn(), alternarSelecao: vi.fn() }),
}));
vi.mock("@/lib/supabase/client", () => ({ createSupabaseBrowserClient: () => ({}) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/corretor", useRouter: () => ({}) }));

afterEach(cleanup);

function TelaComBusca({ ativo = true }: { ativo?: boolean }) {
  const busca = useRef<HTMLInputElement>(null);
  useAtalhoBusca(busca, ativo);
  return (
    <>
      <input aria-label="Busca" ref={busca} />
      <textarea aria-label="Nota" />
      <button type="button">Outro</button>
    </>
  );
}

describe("atalho /", () => {
  it("leva o cursor para a busca", async () => {
    render(<TelaComBusca />);
    screen.getByRole("button", { name: "Outro" }).focus();
    await userEvent.keyboard("/");
    expect(document.activeElement).toBe(screen.getByLabelText("Busca"));
    // A barra não é digitada na busca.
    expect((screen.getByLabelText("Busca") as HTMLInputElement).value).toBe("");
  });

  it("não rouba a barra de quem está digitando num campo", async () => {
    render(<TelaComBusca />);
    const nota = screen.getByLabelText("Nota") as HTMLTextAreaElement;
    nota.focus();
    await userEvent.keyboard("1/2");
    expect(document.activeElement).toBe(nota);
    expect(nota.value).toBe("1/2");
  });

  it("fica desligado com um painel aberto", async () => {
    render(<TelaComBusca ativo={false} />);
    screen.getByRole("button", { name: "Outro" }).focus();
    await userEvent.keyboard("/");
    expect(document.activeElement).not.toBe(screen.getByLabelText("Busca"));
  });

  it("reconhece campos de texto", () => {
    render(<TelaComBusca />);
    expect(ehCampoDeTexto(screen.getByLabelText("Busca"))).toBe(true);
    expect(ehCampoDeTexto(screen.getByLabelText("Nota"))).toBe(true);
    expect(ehCampoDeTexto(screen.getByRole("button"))).toBe(false);
    expect(ehCampoDeTexto(null)).toBe(false);
  });
});

describe("Esc", () => {
  function Painel() {
    const [aberto, setAberto] = useState(true);
    useEscFecha(() => setAberto(false), aberto);
    return <p>{aberto ? "aberto" : "fechado"}</p>;
  }

  it("fecha o painel", () => {
    render(<Painel />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByText("fechado")).toBeTruthy();
  });

  it("fecha o painel de filtros do celular", () => {
    const aoFechar = vi.fn();
    render(<PainelFiltros filtros={{ ordem: "recentes" }} categorias={[]} bairros={[]} aoAplicar={vi.fn()} aoLimpar={vi.fn()} aoFechar={aoFechar} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(aoFechar).toHaveBeenCalledTimes(1);
  });

  it("cancela a confirmação de exclusão", async () => {
    const usuario = userEvent.setup();
    render(<ConfirmarExclusao rotulo="Excluir cliente" nome="Ana" avisos={[]} excluir={vi.fn()} />);
    await usuario.click(screen.getByRole("button", { name: "Excluir cliente" }));
    expect(screen.getByLabelText("Digite EXCLUIR para confirmar")).toBeTruthy();
    await usuario.keyboard("{Escape}");
    expect(screen.queryByLabelText("Digite EXCLUIR para confirmar")).toBeNull();
    expect(screen.getByRole("button", { name: "Excluir cliente" })).toBeTruthy();
  });
});

describe("filtros ao lado da lista (tela larga)", () => {
  it("não é um painel sobreposto, não tem Fechar e aplica com um clique", async () => {
    const aoAplicar = vi.fn();
    const usuario = userEvent.setup();
    render(
      <PainelFiltros
        embutido
        filtros={{ ordem: "recentes", q: "praia" }}
        categorias={["Casa"]}
        bairros={["Centro"]}
        aoAplicar={aoAplicar}
        aoLimpar={vi.fn()}
      />
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("region", { name: "Filtros" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Fechar" })).toBeNull();

    await usuario.selectOptions(screen.getByLabelText("Categoria"), "Casa");
    await usuario.click(screen.getByRole("button", { name: "Aplicar filtros" }));
    expect(aoAplicar).toHaveBeenCalledWith(expect.objectContaining({ categoria: "Casa", q: "praia" }));
  });

  it("Esc não faz nada nos filtros fixos", () => {
    const aoFechar = vi.fn();
    render(<PainelFiltros embutido filtros={{ ordem: "recentes" }} categorias={[]} bairros={[]} aoAplicar={vi.fn()} aoLimpar={vi.fn()} aoFechar={aoFechar} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(aoFechar).not.toHaveBeenCalled();
  });
});

describe("menu lateral", () => {
  it("marca a seção da tela atual", () => {
    expect(secaoAtiva("/corretor", "/corretor")).toBe(true);
    expect(secaoAtiva("/corretor/clientes", "/corretor")).toBe(false);
    expect(secaoAtiva("/corretor/clientes/abc", "/corretor/clientes")).toBe(true);
    expect(secaoAtiva("/corretor/imoveis/novo", "/corretor/imoveis")).toBe(true);
    expect(secaoAtiva("/corretor/imoveisx", "/corretor/imoveis")).toBe(false);
  });
});
