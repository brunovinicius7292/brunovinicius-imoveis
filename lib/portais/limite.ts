// Quantos imóveis podem ficar anunciados nos portais do Grupo OLX (OLX, ZAP
// Imóveis e Viva Real) ao mesmo tempo — é o tamanho do plano contratado.
// Único lugar com este número: o app, o servidor e o feed leem daqui.
export const LIMITE_ANUNCIOS_PORTAIS = 40;

// A seleção vale nos portais só quando o Canal Pro baixa o feed. A
// documentação de conexão do Grupo OLX fala em leitura a cada 12 horas.
export const AVISO_LEITURA =
  "Ele só aparece nos portais quando o Canal Pro ler o feed, e a leitura não é imediata (o Grupo OLX lê o arquivo de tempos em tempos, em geral a cada 12 horas).";

export function textoContador(total: number): string {
  return `${total} de ${LIMITE_ANUNCIOS_PORTAIS}`;
}

// Destaques do plano (no Canal Pro aparece "Destaque 0 de 5"): quantos dos
// imóveis selecionados podem ir em destaque ao mesmo tempo.
export const LIMITE_DESTAQUES_PORTAIS = 5;

// PublicationType que o feed manda para os imóveis em destaque. Todos os
// outros vão como PUBLICATION_TYPE_PADRAO. Único lugar com este valor: se o
// suporte do Grupo OLX indicar outro (ex.: "SUPER_PREMIUM"), troque só aqui.
export const PUBLICATION_TYPE_DESTAQUE = "PREMIUM";
export const PUBLICATION_TYPE_PADRAO = "STANDARD";

export function textoContadorDestaques(total: number): string {
  return `${total} de ${LIMITE_DESTAQUES_PORTAIS}`;
}

export const MENSAGEM_LIMITE_DESTAQUES = `Limite de ${LIMITE_DESTAQUES_PORTAIS} destaques atingido. Tire o destaque de outro imóvel antes.`;
