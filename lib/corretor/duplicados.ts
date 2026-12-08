// Detecção de cadastros duplicados — usada pela interface e pela API.

import { normalizarWhatsapp } from "@/lib/utils/whatsapp";
import { semAcentos } from "@/lib/corretor/busca";

export function encontrarClientesDuplicados<T extends { id: string; whatsapp: string }>(
  clientes: T[],
  whatsapp: string,
  ignorarId?: string // o próprio registro, na edição
): T[] {
  const alvo = normalizarWhatsapp(whatsapp);
  if (!alvo) return [];
  return clientes.filter(
    (cliente) => cliente.id !== ignorarId && normalizarWhatsapp(cliente.whatsapp) === alvo
  );
}

export function encontrarImoveisDuplicados<
  T extends { id: string; titulo: string; preco: number },
>(imoveis: T[], novo: { titulo: string; preco: number }, ignorarId?: string): T[] {
  const titulo = semAcentos(novo.titulo);
  return imoveis.filter(
    (imovel) =>
      imovel.id !== ignorarId &&
      semAcentos(imovel.titulo) === titulo &&
      Number(imovel.preco) === novo.preco
  );
}
