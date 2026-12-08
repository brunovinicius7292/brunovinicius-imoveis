// Botões e campos grandes. text-base (16px) evita o zoom automático do iPhone.
export const campo =
  "w-full min-h-[48px] rounded-xl border border-navy-200 bg-white px-3 py-2 text-base text-navy-900 focus:border-gold-400 focus:outline-none";
export const botao =
  "flex min-h-[52px] w-full items-center justify-center rounded-xl bg-navy-800 px-4 text-base font-semibold text-white active:bg-navy-700 disabled:opacity-60";
export const botaoClaro =
  "flex min-h-[52px] w-full items-center justify-center rounded-xl border border-navy-200 bg-white px-4 text-base font-semibold text-navy-800 active:bg-navy-50";
export const cartao = "rounded-2xl border border-navy-100 bg-white p-4";

export function chip(ativo: boolean) {
  return `min-h-[44px] rounded-full border px-4 text-sm font-medium ${
    ativo ? "border-gold-400 bg-gold-50 text-navy-900" : "border-navy-200 bg-white text-navy-600"
  }`;
}
