// Regras puras do Radar do cliente no app do corretor. Os dados vêm das mesmas
// funções do painel admin (getRadarDoCliente, getClientesCompativeis); aqui só
// se escolhe o que vai para o navegador e quais imóveis podem ser adicionados.
// Sem acesso ao banco: pode ser usado no servidor e no navegador.

import { ROTULOS_CLASSIFICACAO } from "@/lib/matching/compatibilidade";
import type { ClienteComRelacao, ImovelComRelacao, RadarDoCliente } from "@/lib/supabase/compatibilidade-admin";
import type { Classificacao, EstadoRelacao } from "@/lib/types/compatibilidade";
import type { Imovel } from "@/lib/types/imovel";
import type { TipoAtividade } from "@/lib/types/atividade";

export const ESTADOS_RADAR: readonly EstadoRelacao[] = ["sugerido", "favorito", "enviado", "oculto"];

export const LIMITE_NOTA = 1000;

// Mesmos textos do histórico no painel admin.
export const ROTULOS_ATIVIDADE: Record<TipoAtividade, string> = {
  oferta_whatsapp: "Oferta enviada pelo WhatsApp",
  marcado_enviado: "Marcado como enviado",
  favoritado: "Favoritado",
  ocultado: "Ocultado para este cliente",
  reexibido: "Voltou a aparecer nas sugestões",
  adicionado_manual: "Adicionado manualmente",
  nota_manual: "Nota",
  momento_alterado: "Momento comercial alterado",
};

export interface ImovelDoRadar {
  id: string;
  titulo: string;
  tipo: string;
  bairro: string;
  cidade: string;
  finalidade: Imovel["finalidade"];
  preco: number;
  precoAluguel?: number;
  quartos: number;
  vagas: number;
  publicado?: boolean;
  fotoCapaUrl: string;
  videoYoutubeUrl?: string;
  slug: string;
  criadoEm?: string;
}

export interface ItemRadar {
  imovel: ImovelDoRadar;
  compativel: boolean;
  classificacao: Classificacao;
  motivos: string[];
  estado: EstadoRelacao | null;
  manual: boolean;
}

export interface RadarResumido {
  sugeridos: ItemRadar[];
  manuais: ItemRadar[];
  ocultos: ItemRadar[];
}

function resumirImovelDoRadar(i: Imovel): ImovelDoRadar {
  const { id, titulo, tipo, bairro, cidade, finalidade, preco, precoAluguel, quartos, vagas } = i;
  const { publicado, fotoCapaUrl, videoYoutubeUrl, slug, criadoEm } = i;
  return { id, titulo, tipo, bairro, cidade, finalidade, preco, precoAluguel, quartos, vagas, publicado, fotoCapaUrl, videoYoutubeUrl, slug, criadoEm };
}

function paraItem({ imovel, resultado, relacao }: ImovelComRelacao): ItemRadar {
  return {
    imovel: resumirImovelDoRadar(imovel),
    compativel: resultado.compativel,
    classificacao: resultado.classificacao,
    motivos: resultado.motivos,
    estado: relacao?.estado ?? null,
    manual: relacao?.origem === "manual",
  };
}

// Só o necessário para os cartões (sem descrição, endereço, etc.).
export function resumirRadar(radar: RadarDoCliente): RadarResumido {
  return {
    sugeridos: radar.sugeridos.map(paraItem),
    manuais: radar.manuais.map(paraItem),
    ocultos: radar.ocultos.map(paraItem),
  };
}

export interface OpcaoRadar {
  id: string;
  titulo: string;
  tipo: string;
  bairro: string;
  cidade: string;
  codigo?: string;
}

// Mesma regra da tela do cliente no admin: imóveis disponíveis e publicados
// que ainda não estão em nenhuma lista do radar.
export function opcoesParaAdicionar(todos: Imovel[], radar: RadarDoCliente): OpcaoRadar[] {
  const jaListados = new Set(
    [...radar.sugeridos, ...radar.manuais, ...radar.ocultos].map((item) => item.imovel.id)
  );
  return todos
    .filter((i) => i.status === "disponivel" && i.publicado === true && !jaListados.has(i.id))
    .map(({ id, titulo, tipo, bairro, cidade, codigo }) => ({ id, titulo, tipo, bairro, cidade, codigo }));
}

export interface ClienteDoImovel {
  id: string;
  nome: string;
  whatsapp: string;
  finalidade: "venda" | "aluguel";
  criadoEm: string;
  compativel: boolean;
  classificacao: Classificacao;
  motivos: string[];
  estado: EstadoRelacao | null;
  manual: boolean;
}

// Lista "Clientes compatíveis" da ficha do imóvel: compatíveis pelo radar e
// os ligados à mão a partir da ficha do cliente (como no admin).
export function resumirClientesDoImovel(lista: ClienteComRelacao[]): ClienteDoImovel[] {
  return lista.map(({ cliente, resultado, relacao }) => ({
    id: cliente.id,
    nome: cliente.nome,
    whatsapp: cliente.whatsapp,
    finalidade: cliente.finalidade,
    criadoEm: cliente.criadoEm,
    compativel: resultado.compativel,
    classificacao: resultado.classificacao,
    motivos: resultado.motivos,
    estado: relacao?.estado ?? null,
    manual: relacao?.origem === "manual",
  }));
}

// Linha curta do cartão: "Alta compatibilidade: Apartamento, financiável · Favorito".
export function descreverItem(item: {
  compativel: boolean;
  classificacao: Classificacao;
  motivos: string[];
  estado: EstadoRelacao | null;
  manual: boolean;
}): string {
  const partes: string[] = [];
  if (item.compativel) {
    const motivos = item.motivos.join(", ");
    partes.push(`${ROTULOS_CLASSIFICACAO[item.classificacao]}${motivos ? `: ${motivos}` : ""}`);
  }
  if (item.manual) partes.push("Adicionado à mão");
  if (item.estado === "favorito") partes.push("Favorito");
  if (item.estado === "enviado") partes.push("Enviado");
  return partes.join(" · ");
}
