import { describe, expect, it } from "vitest";
import {
  linkEnvio,
  linkWhatsappSemDestinatario,
  mensagemCompartilhamento,
  mensagemImovel,
  mensagemSelecao,
  whatsappValido,
} from "@/lib/corretor/mensagens";
import { obterUrlImovel } from "@/lib/utils/site";

const LINK = "https://www.brunoviniciusimoveis.com.br/imovel/casa";

describe("mensagens do WhatsApp", () => {
  it("imóvel: primeiro nome, título e link", () => {
    expect(mensagemImovel("  Maria da Silva ", "Casa no Centro", LINK)).toBe(
      `Oi Maria, dá uma olhadinha nesse imóvel, vê se é o perfil que você procura: Casa no Centro ${LINK}`
    );
  });

  it("sem nome começa com 'Oi,'", () => {
    for (const nome of ["", "   ", null, undefined]) {
      expect(mensagemImovel(nome, "Casa", LINK).startsWith("Oi, dá uma olhadinha")).toBe(true);
      expect(mensagemSelecao(nome, 2, LINK).startsWith("Oi, separei")).toBe(true);
    }
  });

  it("seleção: quantidade no plural e no singular", () => {
    expect(mensagemSelecao("João Souza", 3, LINK)).toBe(
      `Oi João, separei 3 imóveis para você ver: ${LINK}`
    );
    expect(mensagemSelecao("João", 1, LINK)).toContain("separei 1 imóvel para");
  });

  it.each(["(73) 99999-8888", "73999998888", "5573999998888", "+55 73 99999-8888"])(
    "número %s vira wa.me com 55 e texto codificado",
    (numero) => {
      const href = linkEnvio(numero, "Oi Maria, veja & compare: 1")!;
      expect(href.split("?")[0]).toBe("https://wa.me/5573999998888");
      expect(new URL(href).searchParams.get("text")).toBe("Oi Maria, veja & compare: 1");
    }
  );

  it.each(["", "99999-8888", "sem número", null])("número inválido (%s) não gera link", (numero) => {
    expect(whatsappValido(numero)).toBe(false);
    expect(linkEnvio(numero, "x")).toBeNull();
  });

  it("o link do imóvel é sempre absoluto, mesmo sem NEXT_PUBLIC_SITE_URL válida", () => {
    const original = process.env.NEXT_PUBLIC_SITE_URL;
    for (const valor of ["", "   ", "/", "www.site.com"]) {
      process.env.NEXT_PUBLIC_SITE_URL = valor;
      expect(obterUrlImovel("casa")).toBe(LINK);
    }
    delete process.env.NEXT_PUBLIC_SITE_URL;
    expect(obterUrlImovel("casa")).toBe(LINK);
    if (original !== undefined) process.env.NEXT_PUBLIC_SITE_URL = original;
  });
});

describe("compartilhamento sem cadastro", () => {
  it("monta a mensagem no plural e no singular, sem saudação", () => {
    expect(mensagemCompartilhamento(3, LINK)).toBe(`Separei 3 imóveis para você ver: ${LINK}`);
    expect(mensagemCompartilhamento(1, LINK)).toBe(`Separei 1 imóvel para você ver: ${LINK}`);
  });

  it("wa.me sem destinatário leva o texto codificado", () => {
    const href = linkWhatsappSemDestinatario("Casa & quintal: " + LINK);
    expect(href.split("?")[0]).toBe("https://wa.me/");
    expect(new URL(href).searchParams.get("text")).toBe("Casa & quintal: " + LINK);
  });
});
