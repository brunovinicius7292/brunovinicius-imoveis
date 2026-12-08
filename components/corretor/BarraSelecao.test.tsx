import { afterEach, beforeEach, describe, expect, it, Mock, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BarraSelecao, {
  ClienteDaTelaProvider,
  UsarClienteNoEnvio,
} from "@/components/corretor/BarraSelecao";
import BotaoSelecionar from "@/components/corretor/BotaoSelecionar";
import { SelecaoProvider } from "@/components/public/SelecaoProvider";

const acoes = vi.hoisted(() => ({
  criarLinkSelecao: vi.fn(),
  listarClientesParaEnvio: vi.fn(),
}));
vi.mock("@/app/corretor/actions", () => acoes);

// No Node 26 o jsdom dos testes fica sem localStorage: usa um em memória.
const memoria = new Map<string, string>();
Object.defineProperty(window, "localStorage", {
  configurable: true,
  value: {
    getItem: (chave: string) => memoria.get(chave) ?? null,
    setItem: (chave: string, valor: string) => void memoria.set(chave, valor),
  },
});

const LINK = (n: number) => `https://www.brunoviniciusimoveis.com.br/selecao/codigo000${n}`;
const MARIA = { id: "c1", nome: "Maria Souza", whatsapp: "(73) 99999-8888" };

let geradas = 0;
let copiar: Mock;

beforeEach(() => {
  geradas = 0;
  acoes.criarLinkSelecao.mockImplementation(async (ids: string[]) => ({
    ok: true,
    url: LINK(++geradas),
    quantidade: ids.length,
  }));
  acoes.listarClientesParaEnvio.mockResolvedValue([MARIA]);
});

afterEach(() => {
  cleanup();
  memoria.clear();
  vi.clearAllMocks();
  delete (navigator as any).share;
});

function montar({ compartilhar }: { compartilhar?: Mock } = {}) {
  const usuario = userEvent.setup(); // instala a própria área de transferência
  copiar = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copiar } });
  if (compartilhar) {
    Object.defineProperty(navigator, "share", { configurable: true, value: compartilhar });
  }
  const tela = (cliente?: typeof MARIA) => (
    <SelecaoProvider chave="teste:envio">
      <ClienteDaTelaProvider>
        {cliente && <UsarClienteNoEnvio {...cliente} />}
        <BotaoSelecionar id="a" publicado />
        <BotaoSelecionar id="b" publicado />
        <BarraSelecao />
      </ClienteDaTelaProvider>
    </SelecaoProvider>
  );
  return { usuario, tela, ...render(tela()) };
}

type Usuario = ReturnType<typeof userEvent.setup>;
const clicar = (usuario: Usuario, nome: string) =>
  usuario.click(screen.getByRole("button", { name: nome }));
const selecionarUm = (usuario: Usuario) =>
  usuario.click(screen.getAllByRole("button", { name: "Selecionar" })[0]);
const campoDoLink = async () =>
  ((await screen.findByLabelText("Link da seleção")) as HTMLInputElement).value;

describe("enviar seleção", () => {
  it("mostra as opções na ordem e copia só o endereço, sem pedir cliente", async () => {
    const { usuario } = montar();
    await selecionarUm(usuario);
    await clicar(usuario, "Enviar seleção");

    expect(await campoDoLink()).toBe(LINK(1));
    const opcoes = Array.from(screen.getByRole("dialog").querySelectorAll("button, a"))
      .map((e) => e.textContent)
      .slice(0, 3);
    expect(opcoes).toEqual(["Copiar link", "Compartilhar", "Enviar para cliente cadastrado"]);

    await clicar(usuario, "Copiar link");
    expect(copiar).toHaveBeenCalledWith(LINK(1));
    expect(screen.getByText("✓ Link copiado")).toBeTruthy();
    expect(screen.getByText("Limpar a seleção?")).toBeTruthy();
    expect(acoes.listarClientesParaEnvio).not.toHaveBeenCalled();
  });

  it("se a cópia falhar, avisa e deixa o link no campo", async () => {
    const { usuario } = montar();
    copiar.mockRejectedValue(new Error("NotAllowedError"));
    await selecionarUm(usuario);
    await clicar(usuario, "Enviar seleção");
    await campoDoLink();
    await clicar(usuario, "Copiar link");

    expect(screen.getByRole("alert").textContent).toContain("copiar automaticamente");
    expect(await campoDoLink()).toBe(LINK(1));
    expect(screen.queryByText("Limpar a seleção?")).toBeNull();
  });

  it("compartilha a mensagem pronta pelo menu do aparelho", async () => {
    const compartilhar = vi.fn().mockResolvedValue(undefined);
    const { usuario } = montar({ compartilhar });
    await selecionarUm(usuario);
    await selecionarUm(usuario);
    await clicar(usuario, "Enviar seleção");
    await campoDoLink();
    await clicar(usuario, "Compartilhar");

    expect(compartilhar).toHaveBeenCalledWith({
      text: `Separei 2 imóveis para você ver: ${LINK(1)}`,
    });
    expect(screen.getByText("Limpar a seleção?")).toBeTruthy();
  });

  it("cancelar o menu de compartilhar não pergunta nada", async () => {
    const compartilhar = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error("cancelado"), { name: "AbortError" }));
    const { usuario } = montar({ compartilhar });
    await selecionarUm(usuario);
    await clicar(usuario, "Enviar seleção");
    await campoDoLink();
    await clicar(usuario, "Compartilhar");

    expect(screen.queryByText("Limpar a seleção?")).toBeNull();
    expect(screen.getByRole("button", { name: "Compartilhar" })).toBeTruthy();
  });

  it("sem menu de compartilhar, abre o WhatsApp sem destinatário", async () => {
    const { usuario } = montar();
    await selecionarUm(usuario);
    await clicar(usuario, "Enviar seleção");

    const href = (await screen.findByRole("link", { name: "Compartilhar" })).getAttribute("href")!;
    expect(href.startsWith("https://wa.me/?text=")).toBe(true);
    expect(new URL(href).searchParams.get("text")).toBe(
      `Separei 1 imóvel para você ver: ${LINK(1)}`
    );
  });

  it("reaproveita o link da mesma seleção e gera outro quando ela muda", async () => {
    const { usuario } = montar();
    await selecionarUm(usuario);
    await clicar(usuario, "Enviar seleção");
    await campoDoLink();
    await clicar(usuario, "Copiar link");
    await clicar(usuario, "Enviar para cliente cadastrado");
    await clicar(usuario, "Voltar");
    await clicar(usuario, "Voltar");
    await clicar(usuario, "Enviar seleção");

    expect(await campoDoLink()).toBe(LINK(1));
    expect(acoes.criarLinkSelecao).toHaveBeenCalledTimes(1);

    await clicar(usuario, "Voltar");
    await selecionarUm(usuario); // agora são dois imóveis
    await clicar(usuario, "Enviar seleção");

    expect(await campoDoLink()).toBe(LINK(2));
    expect(acoes.criarLinkSelecao).toHaveBeenCalledTimes(2);
  });

  it("falha não fica guardada: tentar de novo pede outro link", async () => {
    acoes.criarLinkSelecao.mockRejectedValueOnce(new Error("rede"));
    const { usuario } = montar();
    await selecionarUm(usuario);
    await clicar(usuario, "Enviar seleção");
    await screen.findByText("Sem conexão. Tente de novo.");
    await clicar(usuario, "Tentar de novo");

    expect(await campoDoLink()).toBe(LINK(1));
  });

  it("dados do cliente não vão para o servidor nem para o link", async () => {
    const { usuario, tela, rerender } = montar();
    rerender(tela(MARIA));
    await selecionarUm(usuario);
    await clicar(usuario, "Enviar seleção");
    await campoDoLink();
    await clicar(usuario, "Enviar para cliente cadastrado");

    // Só os ids dos imóveis chegam à criação do link.
    expect(acoes.criarLinkSelecao.mock.calls).toEqual([[["a"]]]);
    expect(await campoDoLink()).toBe(LINK(1));

    // O nome vai na mensagem e o número no destino, nunca no endereço.
    const href = new URL(screen.getByRole("link", { name: "Abrir WhatsApp" }).getAttribute("href")!);
    expect(href.pathname).toBe("/5573999998888");
    expect(href.searchParams.get("text")).toBe(
      `Oi Maria, separei 1 imóvel para você ver: ${LINK(1)}`
    );

    await clicar(usuario, "Voltar");
    await clicar(usuario, "Copiar link");
    expect(copiar).toHaveBeenCalledWith(LINK(1));
    expect(LINK(1)).not.toMatch(/maria|99999|c1\b/i);
  });
});
