// Busca de clientes — mesma regra na interface (/corretor) e na API — e
// normalização de texto. Módulo puro (roda também no navegador). Os filtros de
// imóveis ficam em filtros-imoveis.ts e consulta-imoveis.ts.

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
