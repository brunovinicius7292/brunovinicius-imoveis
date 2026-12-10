import { readFileSync } from "fs";
import path from "path";
import { metadata as metadataSite } from "./layout";
import { metadata as metadataCorretor } from "./corretor/layout";
import robots from "./robots";

const publico = (arquivo: string) => path.join(__dirname, "..", "public", arquivo);

function ladoDoPng(arquivo: string) {
  const dados = readFileSync(publico(arquivo));
  expect(dados.readUInt32BE(0)).toBe(0x89504e47);
  return [dados.readUInt32BE(16), dados.readUInt32BE(20)];
}

type Icone = { url: string | URL; sizes?: string };
const urls = (lista: unknown) => (lista as Icone[]).map((icone) => String(icone.url));

describe("ícone BV do site", () => {
  it("tem os arquivos nos tamanhos que o Google e o iPhone pedem", () => {
    expect(ladoDoPng("icon-192.png")).toEqual([192, 192]);
    expect(ladoDoPng("icon-512.png")).toEqual([512, 512]);
    expect(ladoDoPng("apple-icon.png")).toEqual([180, 180]);

    const ico = readFileSync(publico("favicon.ico"));
    expect(ico.readUInt16LE(2)).toBe(1); // tipo ícone
    const lados = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico.readUInt8(6 + 16 * i));
    expect(lados).toEqual([16, 32, 48]);
  });

  it("é declarado no layout do site", () => {
    const icons = metadataSite.icons as { icon: unknown; apple: unknown };
    expect(urls(icons.icon)).toEqual(["/favicon.ico", "/icon-192.png", "/icon-512.png"]);
    expect(urls(icons.apple)).toEqual(["/apple-icon.png"]);
  });

  it("não muda o ícone do app do corretor", () => {
    expect(metadataCorretor.icons).toEqual({
      apple: [{ url: "/corretor-icones/apple-touch-icon.png?v=2", sizes: "180x180" }],
    });
    expect(metadataCorretor.manifest).toBe("/corretor.webmanifest?v=2");
  });

  it("fica liberado para os robôs", () => {
    const [regra] = [robots().rules].flat();
    const bloqueados = [regra.disallow ?? []].flat();
    for (const caminho of ["/favicon.ico", "/icon-192.png", "/icon-512.png", "/apple-icon.png"]) {
      expect(bloqueados.some((prefixo) => caminho.startsWith(prefixo))).toBe(false);
    }
    expect(regra.allow).toBe("/");
  });
});
