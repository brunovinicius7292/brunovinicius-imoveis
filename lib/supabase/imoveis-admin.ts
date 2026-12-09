import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Imovel } from "@/lib/types/imovel";
import { capitalizarPalavras, chaveNormalizada } from "@/lib/utils/texto";
import { obterUrlPublicaFoto } from "@/lib/supabase/storage";
import { ordenarFotosPorOrdem } from "@/lib/utils/fotos";
import { buscarTodas } from "@/lib/supabase/paginado";

type ClienteSupabase = ReturnType<typeof createSupabaseServerClient>;

// Mesma lógica de capa usada no site público (lib/supabase/imoveis.ts): a
// foto com a menor `ordem` é a capa. Precisa da linha com `imovel_fotos`
// incluído na consulta (ver `select` abaixo).
export function mapRowParaImovelAdmin(row: any, supabase: ClienteSupabase): Imovel {
  const fotos = (row.imovel_fotos ?? []) as { url: string; ordem: number }[];
  const capa = fotos.length > 0 ? ordenarFotosPorOrdem(fotos)[0] : null;

  return {
    id: row.id,
    codigo: row.codigo ?? undefined,
    titulo: row.titulo,
    descricao: row.descricao ?? undefined,
    tipo: row.tipo,
    finalidade: row.finalidade,
    preco: Number(row.preco),
    precoAluguel: row.preco_aluguel != null ? Number(row.preco_aluguel) : undefined,
    aceitaFinanciamento: row.aceita_financiamento ?? false,
    cidade: row.cidade,
    bairro: row.bairro,
    quartos: row.quartos,
    banheiros: row.banheiros,
    vagas: row.vagas,
    areaM2: Number(row.area_m2),
    fotoCapaUrl: capa ? obterUrlPublicaFoto(supabase, capa.url) : "",
    videoYoutubeUrl: row.video_youtube_url ?? undefined,
    destaque: row.destaque,
    publicado: row.publicado,
    status: row.status,
    slug: row.slug,
    criadoEm: row.criado_em,
    // Ausentes até a migração dos portais ser aplicada.
    anunciarPortais: row.anunciar_portais === true,
    cep: typeof row.cep === "string" ? row.cep : undefined,
  };
}

// Todos os imóveis, para a tabela do painel (sem filtro de status/destaque —
// isso é o que diferencia da busca usada no site público).
// Todos os imóveis, do mais recente para o mais antigo. Lança em caso de falha.
export async function lerImoveis(supabase: ClienteSupabase): Promise<Imovel[]> {
  const { data, error } = await buscarTodas((inicio, fim) =>
    supabase
      .from("imoveis")
      .select("*, imovel_fotos(url, ordem)")
      .order("criado_em", { ascending: false })
      .order("id")
      .range(inicio, fim)
  );

  if (error) throw new Error(error.message);

  return data.map((row: any) => mapRowParaImovelAdmin(row, supabase));
}

export async function getImoveisAdmin(
  supabase: ClienteSupabase = createSupabaseServerClient()
): Promise<Imovel[]> {
  try {
    return await lerImoveis(supabase);
  } catch (erro) {
    console.error("Erro ao buscar imóveis (admin):", (erro as Error).message);
    return [];
  }
}

// Um imóvel pelo id. Lança em caso de falha; null quando não existe.
export async function lerImovelPorId(
  id: string,
  supabase: ClienteSupabase
): Promise<Imovel | null> {
  const { data, error } = await supabase
    .from("imoveis")
    .select("*, imovel_fotos(url, ordem)")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);

  return data ? mapRowParaImovelAdmin(data, supabase) : null;
}

// Um imóvel pelo id, para a tela de edição do painel.
export async function getImovelPorId(
  id: string,
  supabase: ClienteSupabase = createSupabaseServerClient()
): Promise<Imovel | null> {
  try {
    return await lerImovelPorId(id, supabase);
  } catch (erro) {
    console.error("Erro ao buscar imóvel pelo id:", (erro as Error).message);
    return null;
  }
}

export interface FotoImovel {
  id: string;
  url: string; // caminho salvo no Storage, não a URL pública
}

// Fotos de um imóvel com id (necessário para excluir), diferente da versão
// pública em lib/supabase/imoveis.ts que retorna só as URLs.
export async function getFotosAdmin(imovelId: string): Promise<FotoImovel[]> {
  const supabase = createSupabaseServerClient();

  const { data, error } = await supabase
    .from("imovel_fotos")
    .select("id, url")
    .eq("imovel_id", imovelId)
    .order("ordem", { ascending: true });

  if (error) {
    console.error("Erro ao buscar fotos do imóvel (admin):", error.message);
    return [];
  }

  return data ?? [];
}

export interface SugestoesFormulario {
  tipos: string[];
  cidades: string[];
  bairros: string[];
}

// Categorias comerciais oferecidas como sugestão mesmo antes de existir algum
// imóvel cadastrado com esse tipo — apenas rótulos de texto para ajudar o
// preenchimento do campo (que continua livre), não cria nenhum imóvel.
const TIPOS_SUGERIDOS_BASE = [
  "Casa",
  "Apartamento",
  "Terreno",
  "Loja",
  "Galpão",
  "Sala Comercial",
  "Ponto Comercial",
  "Lançamentos",
];

// Deduplica ignorando maiúsculas/minúsculas e espaços, mantendo o rótulo
// capitalizado por palavra.
function listaUnica(valores: (string | null | undefined)[]): string[] {
  const mapa = new Map<string, string>();

  for (const valor of valores) {
    if (!valor) continue;
    const chave = chaveNormalizada(valor);
    if (!mapa.has(chave)) {
      mapa.set(chave, capitalizarPalavras(valor));
    }
  }

  return Array.from(mapa.values()).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

// Sugestões (autocomplete) para os campos Categoria, Cidade e Bairro do
// formulário de cadastro/edição — valores distintos entre TODOS os imóveis
// já cadastrados (sem filtro de status/publicado, diferente das versões
// usadas no site público), já que o admin deve poder reaproveitar qualquer
// valor já usado. O campo continua sendo texto livre; isto é só sugestão.
export async function getSugestoesFormulario(
  supabase: ClienteSupabase = createSupabaseServerClient()
): Promise<SugestoesFormulario> {

  const { data, error } = await supabase.from("imoveis").select("tipo, cidade, bairro");

  if (error) {
    console.error("Erro ao buscar sugestões do formulário:", error.message);
    return { tipos: listaUnica(TIPOS_SUGERIDOS_BASE), cidades: [], bairros: [] };
  }

  return {
    tipos: listaUnica([...TIPOS_SUGERIDOS_BASE, ...(data ?? []).map((linha) => linha.tipo)]),
    cidades: listaUnica((data ?? []).map((linha) => linha.cidade)),
    bairros: listaUnica((data ?? []).map((linha) => linha.bairro)),
  };
}
