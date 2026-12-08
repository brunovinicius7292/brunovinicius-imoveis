// O Supabase devolve no máximo 1000 linhas por consulta; isto busca todas as
// páginas. A consulta precisa ter uma ordenação estável.
const TAMANHO_PAGINA = 1000;

export async function buscarTodas(
  consulta: (
    inicio: number,
    fim: number
  ) => PromiseLike<{ data: any[] | null; error: { message: string } | null }>
): Promise<{ data: any[]; error: { message: string } | null }> {
  const linhas: any[] = [];

  for (let inicio = 0; ; inicio += TAMANHO_PAGINA) {
    const { data, error } = await consulta(inicio, inicio + TAMANHO_PAGINA - 1);
    if (error) return { data: [], error };
    linhas.push(...(data ?? []));
    if (!data || data.length < TAMANHO_PAGINA) return { data: linhas, error: null };
  }
}
