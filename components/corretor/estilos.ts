// Botões e campos grandes. text-base (16px) evita o zoom automático do iPhone.
// O efeito de passar o mouse só vale em aparelhos com mouse (no celular o
// toque não deixa o botão "preso" no estado de hover).
const mouse = "[@media(hover:hover)]:hover";
const foco = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:ring-offset-2";

export const campo =
  "w-full min-h-[48px] rounded-xl border border-navy-200 bg-white px-3 py-2 text-base text-navy-900 focus:border-gold-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-300";
export const botao =
  `flex min-h-[52px] w-full items-center justify-center rounded-xl bg-navy-800 px-4 text-base font-semibold text-white transition active:bg-navy-700 ${mouse}:bg-navy-700 disabled:opacity-60 ${foco}`;
export const botaoClaro =
  `flex min-h-[52px] w-full items-center justify-center rounded-xl border border-navy-200 bg-white px-4 text-base font-semibold text-navy-800 transition active:bg-navy-50 ${mouse}:border-navy-300 ${mouse}:bg-navy-50 ${foco}`;
export const cartao = "rounded-2xl border border-navy-100 bg-white p-4";
// Cartão que é um link: realça ao passar o mouse e mostra o foco do teclado.
export const cartaoLink = `transition ${mouse}:border-navy-300 ${mouse}:shadow-sm ${foco}`;

// Fichas (imóvel e cliente): a partir de 1024 px, conteúdo à esquerda e ações
// numa coluna à direita. No celular as duas colunas "somem" (display:
// contents) e os blocos voltam a ser uma coluna só, na ordem dada por
// order-1, order-2... em cada bloco — a mesma ordem de antes do layout largo.
export const ficha =
  "flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-8";
export const colunaFicha = "contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6";
export const blocoFicha = "flex min-w-0 flex-col gap-4 lg:order-none";

export function chip(ativo: boolean) {
  return `min-h-[44px] rounded-full border px-4 text-sm font-medium transition ${mouse}:border-navy-400 ${foco} ${
    ativo ? "border-gold-400 bg-gold-50 text-navy-900" : "border-navy-200 bg-white text-navy-600"
  }`;
}
