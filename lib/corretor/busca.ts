// Busca e filtros de clientes e imóveis — mesma regra na interface (/corretor)
// e na API. Módulo puro (roda também no navegador).

import { Finalidade } from "@/lib/types/imovel";
import { normalizarWhatsapp } from "@/lib/utils/whatsapp";
import { chaveNormalizada } from "@/lib/utils/texto";

export function semAcentos(texto: string) {
  return chaveNormalizada(texto)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// Texto sem letras e com 3+ dígitos é tratado como pedaço de telefone.
export function clienteCorrespondeBusca(
  cliente: { nome: string; whatsapp: string },
  consulta: string
): boolean {
  const q = consulta.trim();
  if (!q) return true;

  const digitos = q.replace(/\D/g, "");
  if (digitos.length >= 3 && /^[\d\s()+.-]+$/.test(q)) {
    return normalizarWhatsapp(cliente.whatsapp).includes(digitos);
  }

  return semAcentos(cliente.nome).includes(semAcentos(q));
}

export interface ImovelBuscavel {
  titulo: string;
  bairro: string;
  codigo?: string;
  finalidade: Finalidade;
  preco: number;
  precoAluguel?: number;
  quartos: number;
  vagas: number;
  publicado?: boolean;
}

export interface FiltrosImovelCorretor {
  q?: string;
  finalidade?: "venda" | "aluguel";
  bairro?: string;
  quartos?: number; // mínimo
  vagas?: number; // mínimo
  precoMax?: number;
  publicado?: boolean;
}

// "250000", "250.000", "R$ 250.000,00" -> "250000"; outro texto -> null.
function digitosDePreco(q: string): string | null {
  if (!/^(r\$)?\s*[\d.\s]+(,\d{1,2})?$/i.test(q)) return null;
  const digitos = q.replace(/,\d{1,2}$/, "").replace(/\D/g, "");
  return digitos.length >= 3 ? digitos : null;
}

export function imovelAtendeFiltros(
  imovel: ImovelBuscavel,
  filtros: FiltrosImovelCorretor
): boolean {
  const q = filtros.q?.trim();
  if (q) {
    const alvo = semAcentos(q);
    const preco = digitosDePreco(q);
    const bateTexto = [imovel.titulo, imovel.bairro, imovel.codigo ?? ""].some((campo) =>
      semAcentos(campo).includes(alvo)
    );
    const batePreco =
      preco != null &&
      [imovel.preco, imovel.precoAluguel].some(
        (valor) => valor != null && String(Math.round(valor)) === preco
      );
    if (!bateTexto && !batePreco) return false;
  }

  if (filtros.finalidade) {
    if (imovel.finalidade !== filtros.finalidade && imovel.finalidade !== "venda_aluguel") {
      return false;
    }
  }
  if (filtros.bairro && !semAcentos(imovel.bairro).includes(semAcentos(filtros.bairro))) {
    return false;
  }
  if (filtros.quartos != null && imovel.quartos < filtros.quartos) return false;
  if (filtros.vagas != null && imovel.vagas < filtros.vagas) return false;
  if (filtros.precoMax != null) {
    // Em "venda e aluguel", o preço de referência depende da finalidade filtrada.
    const valor =
      filtros.finalidade === "aluguel" && imovel.finalidade === "venda_aluguel"
        ? imovel.precoAluguel
        : imovel.preco;
    if (valor == null || valor > filtros.precoMax) return false;
  }
  if (filtros.publicado != null && (imovel.publicado === true) !== filtros.publicado) {
    return false;
  }

  return true;
}
