// Só o necessário vai para o navegador nas listas.
import { Cliente } from "@/lib/types/cliente";
import { Imovel } from "@/lib/types/imovel";
import type { ClienteResumo, ImovelResumo } from "@/components/corretor/Cartoes";

export function resumirCliente(c: Cliente): ClienteResumo {
  const { id, nome, whatsapp, finalidade, criadoEm } = c;
  return { id, nome, whatsapp, finalidade, criadoEm };
}

export function resumirImovel(i: Imovel): ImovelResumo {
  const { id, codigo, titulo, bairro, finalidade, preco, precoAluguel } = i;
  const { quartos, vagas, publicado, fotoCapaUrl, videoYoutubeUrl, criadoEm } = i;
  return { id, codigo, titulo, bairro, finalidade, preco, precoAluguel, quartos, vagas, publicado, fotoCapaUrl, videoYoutubeUrl, criadoEm };
}
