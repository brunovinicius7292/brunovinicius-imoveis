// Regras e geração do feed VRSync (Grupo OLX: OLX, ZAP Imóveis e Viva Real).
// Módulo puro: recebe os dados já lidos do banco e não acessa nada.
//
// Regras tiradas da documentação oficial (developers.grupozap.com/feeds/vrsync):
//   - ListingID único, de 1 a 50 caracteres;
//   - Title de 10 a 100 caracteres e Description de 50 a 3.000, sem tags HTML;
//   - preços inteiros, com currency="BRL";
//   - Location com Country, State, City e Neighborhood; PostalCode em todos;
//   - no mínimo 5 imagens, somente JPG, até 7 MB cada, uma única primary;
//   - vídeo só do YouTube, um por imóvel;
//   - ContactInfo com Name e Email.
// Imóvel que não cumpre tudo NÃO entra no feed: nunca sai XML inválido.

import {
  ACEITA_ZERO_QUARTOS,
  EXIGE_BANHEIROS,
  EXIGE_QUARTOS,
  mapearTipoPortal,
  TipoPortal,
  USA_AREA_DO_TERRENO,
} from "@/lib/portais/tipos-portal";
import type { ConfiguracaoFeed } from "@/lib/portais/configuracao";
import {
  LIMITE_DESTAQUES_PORTAIS,
  PUBLICATION_TYPE_DESTAQUE,
  PUBLICATION_TYPE_PADRAO,
} from "@/lib/portais/limite";
import { extrairIdYoutube } from "@/lib/utils/youtube";

export const TITULO_MIN = 10;
export const TITULO_MAX = 100;
export const DESCRICAO_MIN = 50;
export const DESCRICAO_MAX = 3000;
export const LISTING_ID_MAX = 50;
export const FOTOS_MINIMAS = 5;
export const FOTO_BYTES_MAX = 7 * 1024 * 1024;

export interface FotoEntrada {
  url: string; // endereço público e estável (muda quando a foto é trocada)
  legenda?: string | null;
  mime: string | null; // null: não foi possível conferir no Storage
  bytes: number | null;
}

// Só os campos que o feed pode usar. Nada de cliente nem de uso interno.
export interface ImovelPortal {
  id: string;
  codigo: string | null;
  titulo: string;
  descricao: string | null;
  tipo: string;
  finalidade: "venda" | "aluguel" | "venda_aluguel";
  preco: number | null;
  precoAluguel: number | null;
  cidade: string | null;
  bairro: string | null;
  cep: string | null;
  quartos: number | null;
  banheiros: number | null;
  vagas: number | null;
  areaM2: number | null;
  publicado: boolean;
  status: string | null;
  anunciarPortais: boolean;
  destaquePortais: boolean; // destaque do plano; só vale junto com anunciarPortais
  slug: string;
  videoYoutubeUrl: string | null;
  fotos: FotoEntrada[]; // na ordem do app; a primeira é a capa
  criadoEm?: string; // só para as telas do app; não vai para o XML
}

export interface Avaliacao {
  apto: boolean;
  pendencias: string[]; // o que impede o anúncio de ser aceito
  avisos: string[]; // não impedem, mas é bom saber
  semFoto: boolean;
  tipoPortal: TipoPortal | null;
  fotosValidas: FotoEntrada[];
}

const TEM_TAG_HTML = /<\/?[a-z][^>]*>/i;

export function normalizarCep(valor: string | null | undefined): string | null {
  const digitos = (valor ?? "").replace(/\D/g, "");
  return digitos.length === 8 ? `${digitos.slice(0, 5)}-${digitos.slice(5)}` : null;
}

export function fotoAceita(foto: FotoEntrada): boolean {
  return foto.mime === "image/jpeg" && foto.bytes != null && foto.bytes > 0 && foto.bytes <= FOTO_BYTES_MAX;
}

const inteiroPositivo = (valor: number | null | undefined) =>
  valor != null && Number.isFinite(valor) && Math.round(valor) > 0;

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

// `codigosRepetidos`: códigos usados por mais de um imóvel da seleção (o
// portal processa só um anúncio por ListingID).
export function avaliarImovel(imovel: ImovelPortal, codigosRepetidos: Set<string> = new Set()): Avaliacao {
  const pendencias: string[] = [];
  const avisos: string[] = [];

  if (!imovel.publicado) pendencias.push("Não está publicado no site");
  if (imovel.status === "vendido") pendencias.push("Está marcado como vendido");
  if (imovel.status === "alugado") pendencias.push("Está marcado como alugado");

  const fotos = imovel.fotos;
  const semFoto = fotos.length === 0;
  const fotosValidas = fotos.filter(fotoAceita);
  if (semFoto) {
    pendencias.push("Sem foto, não pode ser anunciado");
  } else {
    if (!fotoAceita(fotos[0])) pendencias.push("A capa precisa ser JPG de até 7 MB");
    if (fotosValidas.length < FOTOS_MINIMAS) {
      pendencias.push(
        `Faltam fotos: ${fotosValidas.length} de ${FOTOS_MINIMAS} no mínimo (JPG de até 7 MB)`
      );
    }
    const fora = fotos.length - fotosValidas.length;
    if (fora > 0) {
      avisos.push(
        `${fora} ${plural(fora, "foto fica", "fotos ficam")} de fora: o portal só aceita JPG de até 7 MB`
      );
    }
  }

  const tipo = mapearTipoPortal(imovel.tipo);
  if (!tipo.ok) {
    pendencias.push(
      tipo.motivo === "lancamento"
        ? "Defina o tipo do imóvel (Lançamentos não é um tipo nos portais)"
        : tipo.motivo === "vazio"
          ? "Defina o tipo do imóvel"
          : `Tipo "${imovel.tipo}" sem equivalente nos portais: defina o tipo do imóvel`
    );
  }
  const tipoPortal: TipoPortal | null = tipo.ok
    ? { propertyType: tipo.propertyType, usageType: tipo.usageType }
    : null;

  const codigo = imovel.codigo?.trim() ?? "";
  if (!codigo) pendencias.push("Falta o código do imóvel");
  else if (codigo.length > LISTING_ID_MAX) pendencias.push(`Código com mais de ${LISTING_ID_MAX} caracteres`);
  else if (codigosRepetidos.has(codigo)) pendencias.push("Código repetido em outro imóvel da seleção");

  const titulo = imovel.titulo?.trim() ?? "";
  if (titulo.length < TITULO_MIN) pendencias.push(`Título curto: ${titulo.length} de ${TITULO_MIN} caracteres no mínimo`);
  if (titulo.length > TITULO_MAX) pendencias.push(`Título longo: ${titulo.length} caracteres (máximo ${TITULO_MAX})`);
  if (TEM_TAG_HTML.test(titulo)) pendencias.push("Tire as tags HTML do título");

  const descricao = imovel.descricao?.trim() ?? "";
  if (!descricao) pendencias.push(`Falta a descrição (mínimo ${DESCRICAO_MIN} caracteres)`);
  else if (descricao.length < DESCRICAO_MIN) {
    pendencias.push(`Descrição curta: ${descricao.length} de ${DESCRICAO_MIN} caracteres no mínimo`);
  } else if (descricao.length > DESCRICAO_MAX) {
    pendencias.push(`Descrição longa: ${descricao.length} caracteres (máximo ${DESCRICAO_MAX})`);
  }
  if (TEM_TAG_HTML.test(descricao)) pendencias.push("Tire as tags HTML da descrição");

  const venda = imovel.finalidade === "venda" || imovel.finalidade === "venda_aluguel";
  if (venda && !inteiroPositivo(imovel.preco)) pendencias.push("Falta o preço de venda");
  const precoAluguel = imovel.finalidade === "aluguel" ? imovel.preco : imovel.precoAluguel;
  if (imovel.finalidade !== "venda" && !inteiroPositivo(precoAluguel)) {
    pendencias.push("Falta o preço do aluguel");
  }

  if (!imovel.bairro?.trim()) pendencias.push("Falta o bairro");
  if (!imovel.cidade?.trim()) pendencias.push("Falta a cidade");
  if (!normalizarCep(imovel.cep)) pendencias.push("Falta o CEP");

  if (!inteiroPositivo(imovel.areaM2)) pendencias.push("Falta a área (m²)");
  if (tipoPortal) {
    const quartos = imovel.quartos ?? 0;
    if (EXIGE_QUARTOS.has(tipoPortal.propertyType) && quartos < 1) {
      pendencias.push("Informe o número de quartos");
    }
    if (EXIGE_BANHEIROS.has(tipoPortal.propertyType) && (imovel.banheiros ?? 0) < 1) {
      pendencias.push("Informe o número de banheiros");
    }
  }

  if (imovel.videoYoutubeUrl && !extrairIdYoutube(imovel.videoYoutubeUrl)) {
    avisos.push("O vídeo não é um link válido do YouTube e fica de fora");
  }

  return {
    apto: pendencias.length === 0,
    pendencias,
    avisos,
    semFoto,
    tipoPortal,
    fotosValidas,
  };
}

// Códigos que aparecem em mais de um imóvel (comparação sem espaços nas pontas).
export function codigosRepetidos(imoveis: Pick<ImovelPortal, "codigo">[]): Set<string> {
  const contagem = new Map<string, number>();
  for (const { codigo } of imoveis) {
    const chave = codigo?.trim();
    if (chave) contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
  }
  return new Set([...contagem].filter(([, n]) => n > 1).map(([chave]) => chave));
}

// Aptos primeiro; depois quem tem menos pendências; depois mais fotos válidas.
export function compararCompletude(
  a: { avaliacao: Avaliacao },
  b: { avaliacao: Avaliacao }
): number {
  return (
    Number(b.avaliacao.apto) - Number(a.avaliacao.apto) ||
    Number(a.avaliacao.semFoto) - Number(b.avaliacao.semFoto) ||
    a.avaliacao.pendencias.length - b.avaliacao.pendencias.length ||
    b.avaliacao.fotosValidas.length - a.avaliacao.fotosValidas.length
  );
}

// ---------------------------------------------------------------------------
// XML

// Remove caracteres proibidos no XML 1.0 (controles e surrogates soltos).
function limparTexto(texto: string): string {
  return texto
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
}

export function cdata(texto: string): string {
  // "]]>" encerraria o bloco: é dividido em dois blocos CDATA.
  return `<![CDATA[${limparTexto(texto).replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
}

export function escaparXml(texto: string): string {
  return limparTexto(texto)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// "2026-12-09T15:04:05" no horário de Brasília/Bahia (o exemplo oficial não
// tem fuso).
export function formatarDataFeed(data: Date): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bahia",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(data);
  const p = (tipo: string) => partes.find((parte) => parte.type === tipo)?.value ?? "00";
  return `${p("year")}-${p("month")}-${p("day")}T${p("hour")}:${p("minute")}:${p("second")}`;
}

const TRANSACAO = {
  venda: "For Sale",
  aluguel: "For Rent",
  venda_aluguel: "Sale/Rent",
} as const;

export interface AnuncioFeed {
  imovel: ImovelPortal;
  avaliacao: Avaliacao;
  urlPublica: string; // página do imóvel no site
}

function listingXml(
  { imovel, avaliacao, urlPublica }: AnuncioFeed,
  config: ConfiguracaoFeed & { email: string },
  publicationType: string
): string {
  const tipo = avaliacao.tipoPortal!;
  const fotos = avaliacao.fotosValidas;
  const capa = imovel.fotos[0];
  const linhas: string[] = [];
  const add = (linha: string) => linhas.push(linha);

  add("    <Listing>");
  add(`      <ListingID>${escaparXml(imovel.codigo!.trim())}</ListingID>`);
  add(`      <Title>${cdata(imovel.titulo.trim())}</Title>`);
  add(`      <TransactionType>${TRANSACAO[imovel.finalidade]}</TransactionType>`);
  add(`      <PublicationType>${escaparXml(publicationType)}</PublicationType>`);
  add(`      <DetailViewUrl>${escaparXml(urlPublica)}</DetailViewUrl>`);

  add("      <Media>");
  for (const foto of fotos) {
    const legenda = foto.legenda?.trim();
    const atributos = [
      'medium="image"',
      legenda ? `caption="${escaparXml(legenda)}"` : null,
      foto === capa ? 'primary="true"' : null,
    ].filter(Boolean);
    add(`        <Item ${atributos.join(" ")}>${escaparXml(foto.url)}</Item>`);
  }
  const idVideo = imovel.videoYoutubeUrl ? extrairIdYoutube(imovel.videoYoutubeUrl) : null;
  if (idVideo && /^[\w-]{6,20}$/.test(idVideo)) {
    add(`        <Item medium="video">https://www.youtube.com/watch?v=${idVideo}</Item>`);
  }
  add("      </Media>");

  add("      <Details>");
  add(`        <UsageType>${tipo.usageType}</UsageType>`);
  add(`        <PropertyType>${tipo.propertyType}</PropertyType>`);
  add(`        <Description>${cdata(imovel.descricao!.trim())}</Description>`);
  if (imovel.finalidade !== "aluguel") {
    add(`        <ListPrice currency="BRL">${Math.round(imovel.preco!)}</ListPrice>`);
  }
  if (imovel.finalidade !== "venda") {
    const aluguel = imovel.finalidade === "aluguel" ? imovel.preco! : imovel.precoAluguel!;
    add(`        <RentalPrice currency="BRL" period="Monthly">${Math.round(aluguel)}</RentalPrice>`);
  }
  const area = Math.round(imovel.areaM2!);
  if (USA_AREA_DO_TERRENO.has(tipo.propertyType)) {
    add(`        <LotArea unit="square metres">${area}</LotArea>`);
  } else {
    add(`        <LivingArea unit="square metres">${area}</LivingArea>`);
  }
  const quartos = Math.max(0, Math.round(imovel.quartos ?? 0));
  const banheiros = Math.max(0, Math.round(imovel.banheiros ?? 0));
  const vagas = Math.max(0, Math.round(imovel.vagas ?? 0));
  if (EXIGE_QUARTOS.has(tipo.propertyType) || ACEITA_ZERO_QUARTOS.has(tipo.propertyType) || quartos > 0) {
    add(`        <Bedrooms>${quartos}</Bedrooms>`);
  }
  if (EXIGE_BANHEIROS.has(tipo.propertyType) || banheiros > 0) {
    add(`        <Bathrooms>${banheiros}</Bathrooms>`);
  }
  if (vagas > 0) add(`        <Garage type="Parking Space">${vagas}</Garage>`);
  add("      </Details>");

  // Só bairro e cidade aparecem no anúncio (rua e número não são enviados).
  add('      <Location displayAddress="Neighborhood">');
  add('        <Country abbreviation="BR">Brasil</Country>');
  add(`        <State abbreviation="${config.uf}">${cdata(config.estado)}</State>`);
  add(`        <City>${cdata(imovel.cidade!.trim())}</City>`);
  add(`        <Neighborhood>${cdata(imovel.bairro!.trim())}</Neighborhood>`);
  add(`        <PostalCode>${normalizarCep(imovel.cep)}</PostalCode>`);
  add("      </Location>");

  add("      <ContactInfo>");
  add(`        <Name>${cdata(config.nome)}</Name>`);
  add(`        <Email>${escaparXml(config.email)}</Email>`);
  add(`        <Website>${escaparXml(config.site)}</Website>`);
  if (config.telefone) add(`        <Telephone>${escaparXml(config.telefone)}</Telephone>`);
  add("      </ContactInfo>");
  add("    </Listing>");
  return linhas.join("\n");
}

// Recebe só anúncios aptos (os demais são descartados aqui também, por
// garantia) e o e-mail já configurado.
export function gerarXmlVrsync(
  anuncios: AnuncioFeed[],
  config: ConfiguracaoFeed & { email: string },
  geradoEm: Date
): string {
  const aptos = anuncios.filter((anuncio) => anuncio.avaliacao.apto && anuncio.imovel.publicado);
  const cabecalho = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<ListingDataFeed xmlns="http://www.vivareal.com/schemas/1.0/VRSync" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.vivareal.com/schemas/1.0/VRSync http://xml.vivareal.com/vrsync.xsd">',
    "  <Header>",
    `    <Provider>${cdata(config.nome)}</Provider>`,
    `    <Email>${escaparXml(config.email)}</Email>`,
    `    <ContactName>${cdata(config.nome)}</ContactName>`,
    `    <PublishDate>${formatarDataFeed(geradoEm)}</PublishDate>`,
    ...(config.telefone ? [`    <Telephone>${escaparXml(config.telefone)}</Telephone>`] : []),
    "  </Header>",
  ];
  // Destaque só para imóvel selecionado e marcado como destaque, e nunca mais
  // que LIMITE_DESTAQUES_PORTAIS (o servidor já confere; aqui é a garantia).
  let destaques = 0;
  const tipos = aptos.map(({ imovel }) => {
    if (!imovel.anunciarPortais || !imovel.destaquePortais || destaques >= LIMITE_DESTAQUES_PORTAIS) {
      return PUBLICATION_TYPE_PADRAO;
    }
    destaques++;
    return PUBLICATION_TYPE_DESTAQUE;
  });
  const corpo = aptos.length
    ? ["  <Listings>", ...aptos.map((anuncio, i) => listingXml(anuncio, config, tipos[i])), "  </Listings>"]
    : ["  <Listings></Listings>"];
  return [...cabecalho, ...corpo, "</ListingDataFeed>", ""].join("\n");
}
