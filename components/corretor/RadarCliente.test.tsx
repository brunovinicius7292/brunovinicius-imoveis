// Radar e histórico na tela: cada botão chama a ação certa com os ids certos.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RadarCliente from "@/components/corretor/RadarCliente";
import HistoricoCliente from "@/components/corretor/HistoricoCliente";
import BotaoEnviarImovel from "@/components/corretor/BotaoEnviarImovel";
import type { ItemRadar } from "@/lib/corretor/radar";

const acoes = vi.hoisted(() => ({
  definirEstadoNoRadar: vi.fn(async () => ({ ok: true })),
  adicionarAoRadar: vi.fn(async () => ({ ok: true })),
  registrarOfertaWhatsapp: vi.fn(async () => ({ ok: true })),
  adicionarNota: vi.fn(async () => ({ ok: true })),
  editarNota: vi.fn(async () => ({ ok: true })),
}));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/app/corretor/radar-actions", () => acoes);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/public/SelecaoProvider", () => ({
  useSelecao: () => ({ estaSelecionado: () => false, alternarSelecao: vi.fn() }),
}));
vi.mock("@/components/corretor/PortaisProvider", () => ({ usePortais: () => null }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const CLIENTE = { id: "c1", nome: "Ana", whatsapp: "73999998888" };
const item = (id: string, extra: Partial<ItemRadar> = {}): ItemRadar => ({
  imovel: {
    id,
    titulo: `Casa ${id}`,
    tipo: "Casa",
    bairro: "Centro",
    cidade: "Ilhéus",
    finalidade: "venda",
    preco: 100000,
    quartos: 2,
    vagas: 1,
    publicado: true,
    fotoCapaUrl: "",
    slug: `casa-${id}`,
  },
  compativel: true,
  classificacao: "alta",
  motivos: ["Casa"],
  estado: null,
  manual: false,
  ...extra,
});

describe("Radar do cliente", () => {
  it("favoritar, marcar enviado e ocultar chamam a ação com cliente e imóvel", async () => {
    const usuario = userEvent.setup();
    render(<RadarCliente cliente={CLIENTE} radar={{ sugeridos: [item("i1")], manuais: [], ocultos: [] }} opcoes={[]} />);

    await usuario.click(screen.getByRole("button", { name: "☆ Favoritar" }));
    expect(acoes.definirEstadoNoRadar).toHaveBeenLastCalledWith("c1", "i1", "favorito");
    await usuario.click(screen.getByRole("button", { name: "Marcar enviado" }));
    expect(acoes.definirEstadoNoRadar).toHaveBeenLastCalledWith("c1", "i1", "enviado");
    await usuario.click(screen.getByRole("button", { name: "Ocultar para este cliente" }));
    expect(acoes.definirEstadoNoRadar).toHaveBeenLastCalledWith("c1", "i1", "oculto");
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it("um favorito desfavorita voltando a sugerido", async () => {
    const usuario = userEvent.setup();
    render(<RadarCliente cliente={CLIENTE} radar={{ sugeridos: [item("i1", { estado: "favorito" })], manuais: [], ocultos: [] }} opcoes={[]} />);
    await usuario.click(screen.getByRole("button", { name: "★ Favorito" }));
    expect(acoes.definirEstadoNoRadar).toHaveBeenCalledWith("c1", "i1", "sugerido");
  });

  it("ofertar abre o WhatsApp com a mensagem e registra a oferta", async () => {
    const usuario = userEvent.setup();
    render(<RadarCliente cliente={CLIENTE} radar={{ sugeridos: [item("i1")], manuais: [], ocultos: [] }} opcoes={[]} />);
    const link = screen.getByRole("link", { name: "Ofertar no WhatsApp" }) as HTMLAnchorElement;
    expect(link.href).toContain("wa.me/5573999998888");
    expect(decodeURIComponent(link.href)).toContain("Casa i1");
    link.addEventListener("click", (e) => e.preventDefault());
    await usuario.click(link);
    expect(acoes.registrarOfertaWhatsapp).toHaveBeenCalledWith("c1", "i1");
  });

  it("imóvel não publicado não oferta", () => {
    render(
      <RadarCliente
        cliente={CLIENTE}
        radar={{ sugeridos: [], manuais: [item("i2", { manual: true, imovel: { ...item("i2").imovel, publicado: false } })], ocultos: [] }}
        opcoes={[]}
      />
    );
    expect(screen.queryByRole("link", { name: "Ofertar no WhatsApp" })).toBeNull();
    expect(screen.getByText("Publique o imóvel para ofertar.")).toBeTruthy();
  });

  it("adiciona à mão o imóvel escolhido e reexibe um ocultado", async () => {
    const usuario = userEvent.setup();
    render(
      <RadarCliente
        cliente={CLIENTE}
        radar={{ sugeridos: [], manuais: [], ocultos: [item("i9", { estado: "oculto" })] }}
        opcoes={[{ id: "i5", titulo: "Sala", tipo: "Sala", bairro: "Pontal", cidade: "Ilhéus", codigo: "SC001" }]}
      />
    );
    const adicionar = screen.getByRole("button", { name: "Adicionar" }) as HTMLButtonElement;
    expect(adicionar.disabled).toBe(true);
    await usuario.selectOptions(screen.getByLabelText("Adicionar imóvel à mão"), "i5");
    await usuario.click(adicionar);
    expect(acoes.adicionarAoRadar).toHaveBeenCalledWith("c1", "i5");

    await usuario.click(screen.getByRole("button", { name: "Mostrar ocultados (1)" }));
    await usuario.click(screen.getByRole("button", { name: "Reexibir" }));
    expect(acoes.definirEstadoNoRadar).toHaveBeenCalledWith("c1", "i9", "sugerido");
  });

  it("mostra o erro da ação", async () => {
    acoes.definirEstadoNoRadar.mockResolvedValueOnce({ ok: false, erro: "Não foi possível atualizar o imóvel no radar." } as any);
    const usuario = userEvent.setup();
    render(<RadarCliente cliente={CLIENTE} radar={{ sugeridos: [item("i1")], manuais: [], ocultos: [] }} opcoes={[]} />);
    await usuario.click(screen.getByRole("button", { name: "☆ Favoritar" }));
    expect(screen.getByRole("alert").textContent).toBe("Não foi possível atualizar o imóvel no radar.");
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("Histórico e notas", () => {
  const atividades = [
    { id: "n1", clienteId: "c1", tipo: "nota_manual" as const, descricao: "Ligar amanhã", criadoEm: "2026-12-01T12:00:00Z" },
    {
      id: "a1",
      clienteId: "c1",
      tipo: "oferta_whatsapp" as const,
      criadoEm: "2026-11-30T12:00:00Z",
      imovel: { id: "i1", titulo: "Casa i1", slug: "casa-i1" },
    },
  ];

  it("lista as atividades com o imóvel e só deixa editar notas", () => {
    render(<HistoricoCliente clienteId="c1" atividades={atividades} />);
    const itens = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(itens[0].textContent).toContain("Nota");
    expect(itens[0].textContent).toContain("Ligar amanhã");
    expect(itens[1].textContent).toContain("Oferta enviada pelo WhatsApp");
    expect(within(itens[1]).getByRole("link", { name: "Casa i1" }).getAttribute("href")).toBe("/corretor/imoveis/i1");
    expect(screen.getAllByRole("button", { name: "Editar nota" })).toHaveLength(1);
  });

  it("cria uma nota", async () => {
    const usuario = userEvent.setup();
    render(<HistoricoCliente clienteId="c1" atividades={[]} />);
    expect(screen.getByText("Nenhuma atividade registrada ainda.")).toBeTruthy();
    await usuario.type(screen.getByLabelText("Nova nota"), "Visita sábado");
    await usuario.click(screen.getByRole("button", { name: "Salvar nota" }));
    expect(acoes.adicionarNota).toHaveBeenCalledWith("c1", "Visita sábado");
    expect((screen.getByLabelText("Nova nota") as HTMLTextAreaElement).value).toBe("");
  });

  it("edita uma nota; Esc cancela a edição", async () => {
    const usuario = userEvent.setup();
    render(<HistoricoCliente clienteId="c1" atividades={atividades} />);
    await usuario.click(screen.getByRole("button", { name: "Editar nota" }));
    await usuario.keyboard("{Escape}");
    expect(screen.queryByLabelText("Texto da nota")).toBeNull();

    await usuario.click(screen.getByRole("button", { name: "Editar nota" }));
    const campo = screen.getByLabelText("Texto da nota");
    await usuario.clear(campo);
    await usuario.type(campo, "Ligar sexta");
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));
    expect(acoes.editarNota).toHaveBeenCalledWith("c1", "n1", "Ligar sexta");
    expect(screen.queryByLabelText("Texto da nota")).toBeNull();
  });
});

describe("Enviar imóvel (ficha do imóvel)", () => {
  it("registra a oferta para o cliente do cartão", async () => {
    const usuario = userEvent.setup();
    render(
      <BotaoEnviarImovel
        nome="Ana"
        whatsapp="73999998888"
        titulo="Casa"
        link="https://site/imovel/casa"
        publicado
        registrar={{ clienteId: "c1", imovelId: "i1" }}
      />
    );
    const link = screen.getByRole("link", { name: "Enviar imóvel" });
    link.addEventListener("click", (e) => e.preventDefault());
    await usuario.click(link);
    expect(acoes.registrarOfertaWhatsapp).toHaveBeenCalledWith("c1", "i1");
  });
});
