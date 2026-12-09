// Dados de contato e cabeçalho do feed VRSync. Só usa o que já existe no
// projeto; o que falta vira variável de ambiente opcional (nunca inventado).
//
//   VRSYNC_EMAIL  e-mail do anunciante. Obrigatório no VRSync (ContactInfo e
//                 Header): sem ele o feed não é gerado (responde 503).
//   VRSYNC_UF     sigla do estado dos imóveis. Padrão "BA": o projeto atende
//                 "Itabuna e região" com CRECI-BA. O cadastro não tem estado.

import { obterUrlSite } from "@/lib/utils/site";

// Nome comercial já usado no site (rodapé, títulos das páginas).
export const NOME_ANUNCIANTE = "Bruno Vinícius Imóveis";

const ESTADOS: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará",
  DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão",
  MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará",
  PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima",
  SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

export interface ConfiguracaoFeed {
  nome: string;
  email: string | null; // null: falta configurar VRSYNC_EMAIL
  telefone: string | null;
  site: string;
  uf: string;
  estado: string;
}

export function emailValido(valor: string): boolean {
  return /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(valor) && valor.length <= 254;
}

// "5573999998888" ou "73999998888" -> "(73) 99999-8888".
export function formatarTelefoneFeed(bruto: string | undefined): string | null {
  let digitos = (bruto ?? "").replace(/\D/g, "");
  if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith("55")) {
    digitos = digitos.slice(2);
  }
  if (digitos.length === 11) return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
  if (digitos.length === 10) return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  return null;
}

export function lerConfiguracaoFeed(ambiente: Record<string, string | undefined> = process.env): ConfiguracaoFeed {
  const email = ambiente.VRSYNC_EMAIL?.trim() ?? "";
  const ufInformada = ambiente.VRSYNC_UF?.trim().toUpperCase() ?? "";
  const uf = ESTADOS[ufInformada] ? ufInformada : "BA";
  return {
    nome: NOME_ANUNCIANTE,
    email: emailValido(email) ? email : null,
    telefone: formatarTelefoneFeed(ambiente.NEXT_PUBLIC_WHATSAPP_NUMERO),
    site: obterUrlSite(),
    uf,
    estado: ESTADOS[uf],
  };
}

export const CAMINHO_FEED = "/feed/vrsync.xml";

export function obterUrlFeed(): string {
  return `${obterUrlSite()}${CAMINHO_FEED}`;
}
