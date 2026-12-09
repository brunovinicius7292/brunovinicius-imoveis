// Categoria do imóvel (campo livre `tipo`) -> PropertyType oficial do VRSync.
// Único lugar com esse mapeamento. Fonte: tabela "PropertyType" da
// documentação oficial (developers.grupozap.com/feeds/vrsync/elements/details),
// colunas "Filtro VivaReal" / "Filtro Zap Imóveis" -> "Elemento VRSync".
// Categoria sem equivalente claro fica fora do feed e é sinalizada.

import { semAcentos } from "@/lib/corretor/busca";

export type UsageType = "Residential" | "Commercial";

export type PropertyType =
  | "Residential / Apartment"
  | "Residential / Home"
  | "Residential / Condo"
  | "Residential / Village House"
  | "Residential / Farm Ranch"
  | "Residential / Penthouse"
  | "Residential / Flat"
  | "Residential / Kitnet"
  | "Residential / Studio"
  | "Residential / Loft"
  | "Residential / Land Lot"
  | "Residential / Agricultural"
  | "Residential / Sobrado"
  | "Commercial / Consultorio"
  | "Commercial / Edificio Residencial"
  | "Commercial / Industrial"
  | "Commercial / Garage"
  | "Commercial / Hotel"
  | "Commercial / Building"
  | "Commercial / Corporate Floor"
  | "Commercial / Land Lot"
  | "Commercial / Business"
  | "Commercial / Edificio Comercial"
  | "Commercial / Office";

export interface TipoPortal {
  propertyType: PropertyType;
  usageType: UsageType;
}

export type ResultadoTipo =
  | ({ ok: true } & TipoPortal)
  | { ok: false; motivo: "lancamento" | "sem_equivalente" | "vazio" };

const r = (propertyType: PropertyType): TipoPortal => ({ propertyType, usageType: "Residential" });
const c = (propertyType: PropertyType, usageType: UsageType = "Commercial"): TipoPortal => ({
  propertyType,
  usageType,
});

// Chaves já sem acento, minúsculas e com espaços simples.
const MAPA: Record<string, TipoPortal> = {
  apartamento: r("Residential / Apartment"),
  apartamentos: r("Residential / Apartment"),
  casa: r("Residential / Home"),
  casas: r("Residential / Home"),
  "casa de condominio": r("Residential / Condo"),
  "casa em condominio": r("Residential / Condo"),
  "casa de vila": r("Residential / Village House"),
  cobertura: r("Residential / Penthouse"),
  flat: r("Residential / Flat"),
  kitnet: r("Residential / Kitnet"),
  kitinete: r("Residential / Kitnet"),
  conjugado: r("Residential / Kitnet"),
  studio: r("Residential / Studio"),
  estudio: r("Residential / Studio"),
  loft: r("Residential / Loft"),
  sobrado: r("Residential / Sobrado"),
  terreno: r("Residential / Land Lot"),
  terrenos: r("Residential / Land Lot"),
  lote: r("Residential / Land Lot"),
  "terreno comercial": c("Commercial / Land Lot"),
  "lote comercial": c("Commercial / Land Lot"),
  chacara: r("Residential / Farm Ranch"),
  fazenda: r("Residential / Agricultural"),
  sitio: r("Residential / Agricultural"),
  loja: c("Commercial / Business"),
  lojas: c("Commercial / Business"),
  "ponto comercial": c("Commercial / Business"),
  "pontos comerciais": c("Commercial / Business"),
  "sala comercial": c("Commercial / Office"),
  "salas comerciais": c("Commercial / Office"),
  sala: c("Commercial / Office"),
  "conjunto comercial": c("Commercial / Office"),
  galpao: c("Commercial / Industrial"),
  galpoes: c("Commercial / Industrial"),
  deposito: c("Commercial / Industrial"),
  armazem: c("Commercial / Industrial"),
  "predio inteiro": c("Commercial / Edificio Comercial"),
  "predio comercial": c("Commercial / Edificio Comercial"),
  "edificio comercial": c("Commercial / Edificio Comercial"),
  "predio residencial": c("Commercial / Edificio Residencial", "Residential"),
  "edificio residencial": c("Commercial / Edificio Residencial", "Residential"),
  "imovel comercial": c("Commercial / Building"),
  consultorio: c("Commercial / Consultorio"),
  hotel: c("Commercial / Hotel"),
  pousada: c("Commercial / Hotel"),
  motel: c("Commercial / Hotel"),
  garagem: c("Commercial / Garage"),
  "andar corporativo": c("Commercial / Corporate Floor"),
  "laje corporativa": c("Commercial / Corporate Floor"),
};

// "Lançamentos" é uma vitrine do site, não um tipo de imóvel: o portal
// precisa saber se é apartamento, casa etc.
const LANCAMENTOS = new Set(["lancamento", "lancamentos"]);

export function mapearTipoPortal(tipo: string | null | undefined): ResultadoTipo {
  const chave = semAcentos(tipo ?? "");
  if (!chave) return { ok: false, motivo: "vazio" };
  if (LANCAMENTOS.has(chave)) return { ok: false, motivo: "lancamento" };
  const encontrado = MAPA[chave];
  return encontrado ? { ok: true, ...encontrado } : { ok: false, motivo: "sem_equivalente" };
}

// Tipos em que a área informada é a do terreno (LotArea); nos demais é a
// área útil (LivingArea). Regra "Area" da documentação.
export const USA_AREA_DO_TERRENO = new Set<PropertyType>([
  "Residential / Land Lot",
  "Commercial / Land Lot",
  "Commercial / Industrial",
  "Residential / Agricultural",
  "Residential / Farm Ranch",
]);

// Quartos e banheiros obrigatórios por tipo (tabelas Bedrooms e Bathrooms).
// Studio e Kitnet aceitam 0 quartos.
export const EXIGE_QUARTOS = new Set<PropertyType>([
  "Residential / Apartment",
  "Residential / Home",
  "Residential / Condo",
  "Residential / Village House",
  "Residential / Farm Ranch",
  "Residential / Penthouse",
  "Residential / Flat",
  "Residential / Loft",
  "Residential / Sobrado",
  "Residential / Agricultural",
  "Commercial / Edificio Residencial",
]);

export const ACEITA_ZERO_QUARTOS = new Set<PropertyType>([
  "Residential / Studio",
  "Residential / Kitnet",
]);

export const EXIGE_BANHEIROS = new Set<PropertyType>([
  "Residential / Apartment",
  "Residential / Home",
  "Residential / Condo",
  "Residential / Village House",
  "Residential / Farm Ranch",
  "Residential / Penthouse",
  "Residential / Flat",
  "Residential / Kitnet",
  "Residential / Loft",
  "Residential / Sobrado",
  "Residential / Agricultural",
  "Commercial / Consultorio",
  "Commercial / Edificio Residencial",
  "Commercial / Office",
]);
