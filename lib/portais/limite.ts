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
