// Só o necessário vai para o navegador nas listas.
import { Cliente } from "@/lib/types/cliente";
import { Imovel } from "@/lib/types/imovel";
import type { ClienteResumo, ImovelResumo } from "@/components/corretor/Cartoes";
import type { ClienteFiltravel } from "@/lib/corretor/filtros-clientes";

// Lista de clientes: o cartão e os campos usados nos filtros.
export type ClienteDaLista = ClienteResumo & ClienteFiltravel;

export function resumirCliente(c: Cliente): ClienteResumo {
  const { id, nome, whatsapp, finalidade, criadoEm } = c;
  return { id, nome, whatsapp, finalidade, criadoEm };
}

export function resumirClienteParaLista(c: Cliente): ClienteDaLista {
  const { momento, temperatura, formaPagamento, interesseTipos } = c;
  return { ...resumirCliente(c), momento, temperatura, formaPagamento, interesseTipos };
}

export function resumirImovel(i: Imovel): ImovelResumo {
  const { id, codigo, titulo, bairro, finalidade, preco, precoAluguel } = i;
  const { quartos, vagas, publicado, fotoCapaUrl, videoYoutubeUrl, criadoEm } = i;
  return { id, codigo, titulo, bairro, finalidade, preco, precoAluguel, quartos, vagas, publicado, fotoCapaUrl, videoYoutubeUrl, criadoEm };
}
