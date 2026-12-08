// "250.000", "250000", "R$ 250.000,50" e "80,5" -> número; vazio -> null.
export function lerNumero(texto: string): number | null {
  let limpo = texto.replace(/[^\d.,]/g, "");
  if (!limpo) return null;

  if (limpo.includes(",")) {
    limpo = limpo.replace(/\./g, "").replace(",", ".");
  } else if (!/^\d+\.\d{1,2}$/.test(limpo)) {
    limpo = limpo.replace(/\./g, ""); // ponto de milhar
  }

  const numero = Number(limpo);
  return Number.isFinite(numero) ? numero : null;
}

// Para preencher um campo: vírgula decimal, que lerNumero não confunde com
// ponto de milhar.
export const numeroParaCampo = (numero?: number) =>
  numero == null ? "" : String(numero).replace(".", ",");
