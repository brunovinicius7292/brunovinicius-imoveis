import { describe, expect, it } from "vitest";
import {
  avaliarImovel,
  cdata,
  codigosRepetidos,
  compararCompletude,
  formatarDataFeed,
  FotoEntrada,
  gerarXmlVrsync,
  ImovelPortal,
  normalizarCep,
} from "@/lib/portais/vrsync";
import { lerConfiguracaoFeed } from "@/lib/portais/configuracao";
import {
  LIMITE_DESTAQUES_PORTAIS,
  PUBLICATION_TYPE_DESTAQUE,
  PUBLICATION_TYPE_PADRAO,
} from "@/lib/portais/limite";

const NS = "http://www.vivareal.com/schemas/1.0/VRSync";
const MB = 1024 * 1024;

export const jpg = (n: number, extra: Partial<FotoEntrada> = {}): FotoEntrada => ({
  url: `https://x.supabase.co/storage/v1/object/public/imoveis/a/${n}.jpg`,
  mime: "image/jpeg",
  bytes: 2 * MB,
  ...extra,
});

export function imovelApto(mudancas: Partial<ImovelPortal> = {}): ImovelPortal {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    codigo: "AP-101",
    titulo: "Apartamento com varanda no Góes Calmon",
    descricao:
      "Apartamento ventilado, com 3 quartos, varanda, cozinha planejada e vaga coberta. Perto de escolas & mercados.",
    tipo: "Apartamento",
    finalidade: "venda",
    preco: 350000.4,
    precoAluguel: null,
    cidade: "Itabuna",
    bairro: "Góes Calmon",
    cep: "45600000",
    quartos: 3,
    banheiros: 2,
    vagas: 1,
    areaM2: 92.6,
    publicado: true,
    status: "disponivel",
    anunciarPortais: true,
    destaquePortais: false,
    slug: "apartamento-goes-calmon-ap-101",
    videoYoutubeUrl: "https://youtu.be/dQw4w9WgXcQ",
    fotos: [1, 2, 3, 4, 5, 6].map((n) => jpg(n)),
    ...mudancas,
  };
}

const config = { ...lerConfiguracaoFeed({ NEXT_PUBLIC_WHATSAPP_NUMERO: "5573999998888" }), email: "contato@exemplo.com.br" };

function gerar(imoveis: ImovelPortal[]) {
  const repetidos = codigosRepetidos(imoveis);
  const anuncios = imoveis.map((imovel) => ({
    imovel,
    avaliacao: avaliarImovel(imovel, repetidos),
    urlPublica: `https://www.exemplo.com.br/imovel/${imovel.slug}`,
  }));
  return gerarXmlVrsync(anuncios, config, new Date("2026-12-09T18:30:05Z"));
}

function ler(xml: string): Document {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const erro = doc.getElementsByTagName("parsererror")[0];
  if (erro) throw new Error(`XML malformado: ${erro.textContent}`);
  return doc;
}

const filhos = (el: Element, nome: string) => Array.from(el.children).filter((c) => c.localName === nome);
const texto = (el: Element, nome: string) => filhos(el, nome)[0]?.textContent ?? null;

// Regras da documentação do VRSync conferidas no XML pronto.
function conferirRegras(doc: Document) {
  const raiz = doc.documentElement;
  expect(raiz.localName).toBe("ListingDataFeed");
  expect(raiz.namespaceURI).toBe(NS);
  const header = filhos(raiz, "Header")[0];
  for (const campo of ["Provider", "Email", "ContactName", "PublishDate"]) {
    expect(texto(header, campo)).toBeTruthy();
  }
  const listings = filhos(filhos(raiz, "Listings")[0], "Listing");
  const ids = listings.map((l) => texto(l, "ListingID"));
  expect(new Set(ids).size).toBe(ids.length);

  for (const listing of listings) {
    const id = texto(listing, "ListingID")!;
    expect(id.length).toBeGreaterThanOrEqual(1);
    expect(id.length).toBeLessThanOrEqual(50);
    const titulo = texto(listing, "Title")!;
    expect(titulo.length).toBeGreaterThanOrEqual(10);
    expect(titulo.length).toBeLessThanOrEqual(100);
    expect(["For Sale", "For Rent", "Sale/Rent"]).toContain(texto(listing, "TransactionType"));

    const itens = filhos(filhos(listing, "Media")[0], "Item");
    const imagens = itens.filter((i) => i.getAttribute("medium") === "image");
    expect(imagens.length).toBeGreaterThanOrEqual(5);
    expect(imagens.filter((i) => i.getAttribute("primary") === "true")).toHaveLength(1);
    expect(imagens[0].getAttribute("primary")).toBe("true");
    for (const imagem of imagens) expect(imagem.textContent).toMatch(/^https:\/\/\S+\.jpe?g$/);
    const videos = itens.filter((i) => i.getAttribute("medium") === "video");
    expect(videos.length).toBeLessThanOrEqual(1);
    for (const video of videos) expect(video.textContent).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]+$/);

    const details = filhos(listing, "Details")[0];
    expect(texto(details, "PropertyType")).toMatch(/^(Residential|Commercial) \/ /);
    const descricao = texto(details, "Description")!;
    expect(descricao.length).toBeGreaterThanOrEqual(50);
    expect(descricao.length).toBeLessThanOrEqual(3000);
    const transacao = texto(listing, "TransactionType");
    for (const [preco, exigido] of [
      ["ListPrice", transacao !== "For Rent"],
      ["RentalPrice", transacao !== "For Sale"],
    ] as const) {
      const el = filhos(details, preco)[0];
      if (!exigido) {
        expect(el).toBeUndefined();
        continue;
      }
      expect(el.getAttribute("currency")).toBe("BRL");
      expect(el.textContent).toMatch(/^[1-9]\d*$/);
    }
    const area = filhos(details, "LivingArea")[0] ?? filhos(details, "LotArea")[0];
    expect(area.getAttribute("unit")).toBe("square metres");
    expect(area.textContent).toMatch(/^[1-9]\d*$/);

    const location = filhos(listing, "Location")[0];
    expect(location.getAttribute("displayAddress")).toBe("Neighborhood");
    for (const campo of ["Country", "State", "City", "Neighborhood", "PostalCode"]) {
      expect(texto(location, campo)).toBeTruthy();
    }
    expect(texto(location, "PostalCode")).toMatch(/^\d{5}-\d{3}$/);
    expect(filhos(location, "Address")).toHaveLength(0);
    expect(filhos(location, "StreetNumber")).toHaveLength(0);

    const contato = filhos(listing, "ContactInfo")[0];
    expect(texto(contato, "Name")).toBeTruthy();
    expect(texto(contato, "Email")).toMatch(/@/);
  }
  return listings;
}

describe("avaliarImovel", () => {
  it("imóvel completo é apto", () => {
    const avaliacao = avaliarImovel(imovelApto());
    expect(avaliacao.pendencias).toEqual([]);
    expect(avaliacao.apto).toBe(true);
  });

  it("aponta tudo o que falta", () => {
    const avaliacao = avaliarImovel(
      imovelApto({
        codigo: null,
        titulo: "Casa",
        descricao: "Curta",
        preco: 0,
        bairro: " ",
        cep: null,
        areaM2: 0,
        fotos: [jpg(1), jpg(2)],
      })
    );
    expect(avaliacao.apto).toBe(false);
    expect(avaliacao.pendencias).toEqual(
      expect.arrayContaining([
        "Falta o código do imóvel",
        "Título curto: 4 de 10 caracteres no mínimo",
        "Descrição curta: 5 de 50 caracteres no mínimo",
        "Falta o preço de venda",
        "Falta o bairro",
        "Falta o CEP",
        "Falta a área (m²)",
        "Faltam fotos: 2 de 5 no mínimo (JPG de até 7 MB)",
      ])
    );
  });

  it("sem foto não pode ser anunciado", () => {
    const avaliacao = avaliarImovel(imovelApto({ fotos: [] }));
    expect(avaliacao.semFoto).toBe(true);
    expect(avaliacao.pendencias).toContain("Sem foto, não pode ser anunciado");
  });

  it("Lançamentos pede para definir o tipo", () => {
    const avaliacao = avaliarImovel(imovelApto({ tipo: "Lançamentos" }));
    expect(avaliacao.apto).toBe(false);
    expect(avaliacao.pendencias).toContain("Defina o tipo do imóvel (Lançamentos não é um tipo nos portais)");
  });

  it("categoria sem equivalente é sinalizada", () => {
    const avaliacao = avaliarImovel(imovelApto({ tipo: "Box de feira" }));
    expect(avaliacao.pendencias).toContain('Tipo "Box de feira" sem equivalente nos portais: defina o tipo do imóvel');
  });

  it("só aceita fotos JPG de até 7 MB e exige capa válida", () => {
    const fotos = [
      jpg(1, { mime: "image/png" }),
      jpg(2),
      jpg(3, { bytes: 8 * MB }),
      jpg(4, { mime: null, bytes: null }),
      jpg(5),
      jpg(6),
      jpg(7),
      jpg(8),
    ];
    const avaliacao = avaliarImovel(imovelApto({ fotos }));
    expect(avaliacao.fotosValidas).toHaveLength(5);
    expect(avaliacao.pendencias).toContain("A capa precisa ser JPG de até 7 MB");
    expect(avaliacao.avisos).toContain("3 fotos ficam de fora: o portal só aceita JPG de até 7 MB");
  });

  it("título e descrição longos ou com HTML não passam", () => {
    const avaliacao = avaliarImovel(
      imovelApto({ titulo: "x".repeat(101), descricao: `<b>Ótimo</b> ${"a".repeat(3000)}` })
    );
    expect(avaliacao.pendencias).toEqual(
      expect.arrayContaining([
        "Título longo: 101 caracteres (máximo 100)",
        "Descrição longa: 3013 caracteres (máximo 3000)",
        "Tire as tags HTML da descrição",
      ])
    );
  });

  it("aluguel e venda+aluguel exigem o preço do aluguel", () => {
    expect(avaliarImovel(imovelApto({ finalidade: "aluguel", preco: 0 })).pendencias).toContain("Falta o preço do aluguel");
    expect(
      avaliarImovel(imovelApto({ finalidade: "venda_aluguel", precoAluguel: null })).pendencias
    ).toContain("Falta o preço do aluguel");
  });

  it("despublicado, vendido e código repetido ficam de fora", () => {
    expect(avaliarImovel(imovelApto({ publicado: false })).pendencias).toContain("Não está publicado no site");
    expect(avaliarImovel(imovelApto({ status: "vendido" })).pendencias).toContain("Está marcado como vendido");
    expect(avaliarImovel(imovelApto(), new Set(["AP-101"])).pendencias).toContain(
      "Código repetido em outro imóvel da seleção"
    );
  });

  it("exige quartos e banheiros onde a documentação exige", () => {
    const casa = avaliarImovel(imovelApto({ tipo: "Casa", quartos: 0, banheiros: 0 }));
    expect(casa.pendencias).toEqual(
      expect.arrayContaining(["Informe o número de quartos", "Informe o número de banheiros"])
    );
    const terreno = avaliarImovel(imovelApto({ tipo: "Terreno", quartos: 0, banheiros: 0 }));
    expect(terreno.apto).toBe(true);
  });
});

describe("ordenação por completude", () => {
  it("aptos primeiro, sem foto por último", () => {
    const itens = [
      { nome: "sem foto", avaliacao: avaliarImovel(imovelApto({ fotos: [] })) },
      { nome: "falta muito", avaliacao: avaliarImovel(imovelApto({ cep: null, bairro: "", areaM2: 0 })) },
      { nome: "apto", avaliacao: avaliarImovel(imovelApto()) },
      { nome: "falta cep", avaliacao: avaliarImovel(imovelApto({ cep: null })) },
    ];
    expect(itens.sort(compararCompletude).map((i) => i.nome)).toEqual([
      "apto",
      "falta cep",
      "falta muito",
      "sem foto",
    ]);
  });
});

describe("gerarXmlVrsync", () => {
  it("gera XML bem formado e dentro das regras", () => {
    const xml = gerar([
      imovelApto(),
      imovelApto({
        id: "b",
        codigo: "TR-7",
        tipo: "Terreno",
        finalidade: "venda_aluguel",
        precoAluguel: 1800.6,
        slug: "terreno",
        videoYoutubeUrl: null,
      }),
      imovelApto({ id: "c", codigo: "AL-3", finalidade: "aluguel", preco: 1500, slug: "aluguel" }),
    ]);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    const listings = conferirRegras(ler(xml));
    expect(listings).toHaveLength(3);

    const [ap, terreno, aluguel] = listings;
    expect(texto(ap, "TransactionType")).toBe("For Sale");
    expect(texto(filhos(ap, "Details")[0], "ListPrice")).toBe("350000");
    expect(texto(filhos(ap, "Details")[0], "LivingArea")).toBe("93");
    expect(texto(filhos(ap, "Location")[0], "Neighborhood")).toBe("Góes Calmon");
    expect(texto(filhos(ap, "Location")[0], "PostalCode")).toBe("45600-000");
    expect(texto(filhos(ap, "Location")[0], "State")).toBe("Bahia");
    expect(texto(terreno, "TransactionType")).toBe("Sale/Rent");
    expect(texto(filhos(terreno, "Details")[0], "RentalPrice")).toBe("1801");
    expect(texto(filhos(terreno, "Details")[0], "LotArea")).toBe("93");
    expect(filhos(filhos(terreno, "Details")[0], "Bedrooms")).toHaveLength(1); // 3 quartos informados
    expect(texto(aluguel, "TransactionType")).toBe("For Rent");
    expect(texto(filhos(aluguel, "Details")[0], "RentalPrice")).toBe("1500");
  });

  it("textos com acento ficam em CDATA e caracteres especiais não quebram o XML", () => {
    const xml = gerar([
      imovelApto({
        titulo: "Casa ]]> & ótima \u0007no Centro",
        descricao: `Descrição com ]]> e & ${"á".repeat(60)}`,
      }),
    ]);
    expect(xml).toContain("<![CDATA[Góes Calmon]]>");
    expect(xml).toContain("<Provider><![CDATA[Bruno Vinícius Imóveis]]></Provider>");
    const doc = ler(xml);
    expect(doc.getElementsByTagName("Title")[0].textContent).toBe("Casa ]]> & ótima no Centro");
    expect(doc.getElementsByTagName("Description")[0].textContent).toContain("Descrição com ]]> e &");

    // Título com tag HTML: não é apto e não entra.
    const comTag = ler(gerar([imovelApto({ titulo: "Casa <b>linda</b> no Centro" })]));
    expect(comTag.getElementsByTagName("Listing")).toHaveLength(0);
  });

  it("exclui incompletos e despublicados; nunca gera anúncio inválido", () => {
    const xml = gerar([
      imovelApto(),
      imovelApto({ id: "b", codigo: "X2", cep: null }),
      imovelApto({ id: "c", codigo: "X3", publicado: false }),
      imovelApto({ id: "d", codigo: "X4", tipo: "Lançamentos" }),
      imovelApto({ id: "e", codigo: "X5", fotos: [jpg(1)] }),
    ]);
    const ids = conferirRegras(ler(xml)).map((l) => texto(l, "ListingID"));
    expect(ids).toEqual(["AP-101"]);
  });

  it("ListingID repetido: nenhum dos dois entra", () => {
    const xml = gerar([imovelApto(), imovelApto({ id: "b", slug: "outro" }), imovelApto({ id: "c", codigo: "OK-1" })]);
    expect(conferirRegras(ler(xml)).map((l) => texto(l, "ListingID"))).toEqual(["OK-1"]);
  });

  it("sem anúncios aptos ainda gera um XML válido", () => {
    const doc = ler(gerar([]));
    expect(doc.getElementsByTagName("Listings")).toHaveLength(1);
    expect(doc.getElementsByTagName("Listing")).toHaveLength(0);
  });

  it("vídeo do YouTube vira um Item medium=video", () => {
    const doc = ler(gerar([imovelApto({ videoYoutubeUrl: "https://www.youtube.com/shorts/abcDEF12345" })]));
    const video = Array.from(doc.getElementsByTagName("Item")).find((i) => i.getAttribute("medium") === "video");
    expect(video?.textContent).toBe("https://www.youtube.com/watch?v=abcDEF12345");
  });

  it("legenda vai em caption, com escape", () => {
    const fotos = [jpg(1, { legenda: 'Sala "ampla" & clara' }), jpg(2), jpg(3), jpg(4), jpg(5)];
    const doc = ler(gerar([imovelApto({ fotos })]));
    expect(doc.getElementsByTagName("Item")[0].getAttribute("caption")).toBe('Sala "ampla" & clara');
  });

  const tiposPorId = (xml: string) =>
    Object.fromEntries(conferirRegras(ler(xml)).map((l) => [texto(l, "ListingID"), texto(l, "PublicationType")]));

  it("PublicationType de destaque só para imóvel selecionado e em destaque; os outros vão como padrão", () => {
    const xml = gerar([
      imovelApto({ destaquePortais: true }),
      imovelApto({ id: "b", codigo: "AP-2", slug: "b" }),
      // Destaque sem estar selecionado não vale.
      imovelApto({ id: "c", codigo: "AP-3", slug: "c", destaquePortais: true, anunciarPortais: false }),
    ]);
    expect(tiposPorId(xml)).toEqual({
      "AP-101": PUBLICATION_TYPE_DESTAQUE,
      "AP-2": PUBLICATION_TYPE_PADRAO,
      "AP-3": PUBLICATION_TYPE_PADRAO,
    });
    expect(PUBLICATION_TYPE_DESTAQUE).not.toBe(PUBLICATION_TYPE_PADRAO);
  });

  it(`nunca manda mais de ${LIMITE_DESTAQUES_PORTAIS} destaques, mesmo que o banco tenha mais`, () => {
    const imoveis = Array.from({ length: LIMITE_DESTAQUES_PORTAIS + 2 }, (_, i) =>
      imovelApto({ id: `d${i}`, codigo: `D-${i}`, slug: `d${i}`, destaquePortais: true })
    );
    const tipos = Object.values(tiposPorId(gerar(imoveis)));
    expect(tipos.filter((t) => t === PUBLICATION_TYPE_DESTAQUE)).toHaveLength(LIMITE_DESTAQUES_PORTAIS);
    expect(tipos.filter((t) => t === PUBLICATION_TYPE_PADRAO)).toHaveLength(2);
  });
});

describe("utilitários", () => {
  it("CEP com hífen", () => {
    expect(normalizarCep("45600000")).toBe("45600-000");
    expect(normalizarCep("45.600-000")).toBe("45600-000");
    expect(normalizarCep("4560")).toBeNull();
  });
  it("data no horário da Bahia, sem fuso", () => {
    expect(formatarDataFeed(new Date("2026-12-09T18:30:05Z"))).toBe("2026-12-09T15:30:05");
  });
  it("cdata divide ]]>", () => {
    expect(cdata("a]]>b")).toBe("<![CDATA[a]]]]><![CDATA[>b]]>");
  });
});
