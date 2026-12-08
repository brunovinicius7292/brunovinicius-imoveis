import { describe, expect, it } from "vitest";
import { ehLinkYoutubeValido } from "@/lib/utils/youtube";
import { validarImovel } from "@/lib/corretor/validacao";

const VALIDOS = [
  "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  "https://youtube.com/watch?v=dQw4w9WgXcQ&t=10",
  "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
  "https://youtu.be/dQw4w9WgXcQ?si=abc",
  "https://www.youtube.com/shorts/dQw4w9WgXcQ",
  "https://www.youtube.com/embed/dQw4w9WgXcQ",
];

const INVALIDOS = [
  "https://vimeo.com/123456",
  "https://youtube.com.outro-site.com/watch?v=abc",
  "https://outro-site.com/?u=https://youtu.be/abc",
  "https://www.youtube.com/",
  "https://www.youtube.com/watch",
  "youtu.be/dQw4w9WgXcQ",
  "javascript://youtube.com/watch?v=%0Aalert(1)",
  "ftp://youtu.be/abc",
  "qualquer texto",
];

const validar = (video_youtube_url: unknown) => validarImovel({ video_youtube_url }, {});

describe("link de vídeo do YouTube", () => {
  it.each(VALIDOS)("aceita %s", (link) => {
    expect(ehLinkYoutubeValido(link)).toBe(true);
    expect(validar(link)).toEqual({ ok: true, linha: { video_youtube_url: link } });
  });

  it.each(INVALIDOS)("rejeita %s", (link) => {
    expect(ehLinkYoutubeValido(link)).toBe(false);
    expect(validar(link).ok).toBe(false);
  });

  it("é opcional: vazio ou null removem o vídeo", () => {
    for (const vazio of ["", "   ", null]) {
      expect(validar(vazio)).toEqual({ ok: true, linha: { video_youtube_url: null } });
    }
    expect(validar(123).ok).toBe(false);
  });

  it("remove espaços ao redor do link colado", () => {
    expect(validar("  https://youtu.be/abc  ")).toEqual({
      ok: true,
      linha: { video_youtube_url: "https://youtu.be/abc" },
    });
  });
});
