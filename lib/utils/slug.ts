// Slug da página pública do imóvel — usado pelo painel admin, pela área do
// corretor e pela API.
export function gerarSlug(titulo: string, codigo: string) {
  const base = `${titulo}-${codigo || ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-+|-+$)/g, "");

  return `${base || "imovel"}-${Date.now().toString(36)}`;
}
