// Leitura dos imóveis para os portais: linha do banco + fotos (na ordem do
// app) + formato e tamanho de cada arquivo no Storage (o portal só aceita JPG
// de até 7 MB). Usada pelo feed público (cliente anônimo: o próprio RLS só
// deixa ver imóveis publicados) e pela tela "Portais" do corretor.

import "server-only";
import type { Banco } from "@/lib/corretor/repositorio";
import { obterUrlPublicaFoto } from "@/lib/supabase/storage";
import { ordenarFotosPorOrdem } from "@/lib/utils/fotos";
import { obterUrlImovel } from "@/lib/utils/site";
import {
  AnuncioFeed,
  avaliarImovel,
  codigosRepetidos,
  FotoEntrada,
  ImovelPortal,
} from "@/lib/portais/vrsync";

export class ColunaPortaisAusente extends Error {
  constructor() {
    super("A coluna anunciar_portais ainda não existe no banco.");
  }
}

// Erro do PostgREST/Postgres para coluna inexistente (migração não aplicada).
export function ehColunaAusente(erro: { code?: string; message?: string } | null | undefined): boolean {
  if (!erro) return false;
  return erro.code === "42703" || erro.code === "PGRST204" || /anunciar_portais/.test(erro.message ?? "");
}

// Mesmo caso para a coluna destaque_portais (migração 20261210120000).
export function ehColunaDestaqueAusente(erro: { code?: string; message?: string } | null | undefined): boolean {
  if (!erro) return false;
  return erro.code === "42703" || erro.code === "PGRST204" || /destaque_portais/.test(erro.message ?? "");
}

const numeroOuNulo = (valor: unknown) =>
  valor == null || valor === "" || !Number.isFinite(Number(valor)) ? null : Number(valor);

// Só os campos permitidos no feed (lista fechada): nada além disto sai da linha.
export function linhaParaImovelPortal(linha: any, fotos: FotoEntrada[]): ImovelPortal {
  return {
    id: String(linha.id),
    codigo: linha.codigo ?? null,
    titulo: String(linha.titulo ?? ""),
    descricao: linha.descricao ?? null,
    tipo: String(linha.tipo ?? ""),
    finalidade: linha.finalidade,
    preco: numeroOuNulo(linha.preco),
    precoAluguel: numeroOuNulo(linha.preco_aluguel),
    cidade: linha.cidade ?? null,
    bairro: linha.bairro ?? null,
    cep: typeof linha.cep === "string" ? linha.cep : null,
    quartos: numeroOuNulo(linha.quartos),
    banheiros: numeroOuNulo(linha.banheiros),
    vagas: numeroOuNulo(linha.vagas),
    areaM2: numeroOuNulo(linha.area_m2),
    publicado: linha.publicado === true,
    status: linha.status ?? null,
    anunciarPortais: linha.anunciar_portais === true,
    // Sem a coluna no banco (migração pendente) o valor não vem: sem destaque.
    destaquePortais: linha.anunciar_portais === true && linha.destaque_portais === true,
    slug: String(linha.slug ?? ""),
    videoYoutubeUrl: linha.video_youtube_url ?? null,
    fotos,
    criadoEm: typeof linha.criado_em === "string" ? linha.criado_em : undefined,
  };
}

const LOTE_IDS = 150;
const PASTAS_EM_PARALELO = 8;

async function lerLinhasFotos(banco: Banco, ids: string[]): Promise<any[]> {
  const linhas: any[] = [];
  for (let i = 0; i < ids.length; i += LOTE_IDS) {
    const { data, error } = await banco
      .from("imovel_fotos")
      .select("*") // inclui a legenda, quando a coluna existe
      .in("imovel_id", ids.slice(i, i + LOTE_IDS))
      .order("ordem", { ascending: true });
    if (error) throw new Error(error.message);
    linhas.push(...(data ?? []));
  }
  return linhas;
}

export interface MetadadoFoto {
  mime: string | null;
  bytes: number | null;
}

// Formato e tamanho de cada arquivo, listando as pastas do bucket (uma chamada
// por pasta, não uma por foto). Falha na listagem lança erro: sem conferir, o
// feed não é gerado.
export async function lerMetadadosFotos(banco: Banco, caminhos: string[]): Promise<Map<string, MetadadoFoto>> {
  const pastas = [...new Set(caminhos.map((caminho) => caminho.slice(0, Math.max(0, caminho.lastIndexOf("/")))))];
  const mapa = new Map<string, MetadadoFoto>();

  for (let i = 0; i < pastas.length; i += PASTAS_EM_PARALELO) {
    await Promise.all(
      pastas.slice(i, i + PASTAS_EM_PARALELO).map(async (pasta) => {
        const { data, error } = await banco.storage.from("imoveis").list(pasta, { limit: 1000 });
        if (error) throw new Error(error.message);
        for (const objeto of data ?? []) {
          const meta = (objeto as any).metadata ?? {};
          const bytes = Number(meta.size ?? meta.contentLength);
          mapa.set(pasta ? `${pasta}/${objeto.name}` : objeto.name, {
            mime: typeof meta.mimetype === "string" ? meta.mimetype.toLowerCase() : null,
            bytes: Number.isFinite(bytes) ? bytes : null,
          });
        }
      })
    );
  }
  return mapa;
}

// Linhas de `imoveis` -> imóveis prontos para avaliar, com fotos e metadados.
export async function montarImoveisPortal(banco: Banco, linhas: any[]): Promise<ImovelPortal[]> {
  if (!linhas.length) return [];
  const fotosLinhas = await lerLinhasFotos(banco, linhas.map((linha) => String(linha.id)));
  const metadados = await lerMetadadosFotos(banco, fotosLinhas.map((foto) => String(foto.url)));

  const porImovel = new Map<string, any[]>();
  for (const foto of fotosLinhas) {
    const lista = porImovel.get(foto.imovel_id) ?? [];
    lista.push(foto);
    porImovel.set(foto.imovel_id, lista);
  }

  return linhas.map((linha) => {
    const fotos = ordenarFotosPorOrdem(porImovel.get(linha.id) ?? []).map((foto): FotoEntrada => {
      const meta = metadados.get(foto.url);
      return {
        url: obterUrlPublicaFoto(banco, foto.url),
        legenda: typeof foto.legenda === "string" ? foto.legenda : null,
        mime: meta?.mime ?? null,
        bytes: meta?.bytes ?? null,
      };
    });
    return linhaParaImovelPortal(linha, fotos);
  });
}

// Ids marcados para anunciar. `null`: a migração ainda não foi aplicada.
export async function lerIdsSelecionados(banco: Banco): Promise<string[] | null> {
  const { data, error } = await banco.from("imoveis").select("id").eq("anunciar_portais", true);
  if (ehColunaAusente(error)) return null;
  if (error) throw new Error(error.message);
  return (data ?? []).map((linha: any) => String(linha.id));
}

// Ids em destaque. Só contam os que também estão selecionados (um destaque
// esquecido em imóvel fora da seleção não ocupa vaga). `null`: a coluna
// destaque_portais ainda não existe no banco.
export async function lerIdsDestaques(banco: Banco): Promise<string[] | null> {
  const { data, error } = await banco
    .from("imoveis")
    .select("id")
    .eq("anunciar_portais", true)
    .eq("destaque_portais", true);
  if (ehColunaDestaqueAusente(error)) return null;
  if (error) throw new Error(error.message);
  return (data ?? []).map((linha: any) => String(linha.id));
}

async function lerLinhas(banco: Banco, coluna: "anunciar_portais" | "publicado"): Promise<any[]> {
  const { data, error } = await banco
    .from("imoveis")
    .select("*")
    .eq(coluna, true)
    .order("criado_em", { ascending: false })
    .order("id");
  if (ehColunaAusente(error)) throw new ColunaPortaisAusente();
  if (error) throw new Error(error.message);
  return data ?? [];
}

export function paraAnuncio(imovel: ImovelPortal, repetidos: Set<string>): AnuncioFeed {
  return { imovel, avaliacao: avaliarImovel(imovel, repetidos), urlPublica: obterUrlImovel(imovel.slug) };
}

// Selecionados (publicados ou não) e publicados ainda não selecionados.
export async function lerPainelPortais(banco: Banco): Promise<{
  selecionados: AnuncioFeed[];
  candidatos: AnuncioFeed[];
}> {
  const [marcadas, publicadas] = await Promise.all([
    lerLinhas(banco, "anunciar_portais"),
    lerLinhas(banco, "publicado"),
  ]);
  const ids = new Set(marcadas.map((linha) => linha.id));
  const linhas = [...marcadas, ...publicadas.filter((linha) => !ids.has(linha.id))];
  const imoveis = await montarImoveisPortal(banco, linhas);
  const repetidos = codigosRepetidos(imoveis.filter((imovel) => imovel.anunciarPortais));

  const anuncios = imoveis.map((imovel) =>
    paraAnuncio(imovel, imovel.anunciarPortais ? repetidos : new Set())
  );
  return {
    selecionados: anuncios.filter((anuncio) => anuncio.imovel.anunciarPortais),
    candidatos: anuncios.filter((anuncio) => !anuncio.imovel.anunciarPortais),
  };
}

// Avaliação de um imóvel só (ficha e resposta ao marcar), conferindo código
// repetido contra os demais selecionados.
export async function avaliarImovelPorId(banco: Banco, id: string): Promise<AnuncioFeed | null> {
  const { data, error } = await banco.from("imoveis").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const [imovel] = await montarImoveisPortal(banco, [data]);

  let repetidos = new Set<string>();
  const codigo = imovel.codigo?.trim();
  if (codigo && imovel.anunciarPortais) {
    const { data: outros, error: erroOutros } = await banco
      .from("imoveis")
      .select("id, codigo")
      .eq("anunciar_portais", true);
    if (erroOutros && !ehColunaAusente(erroOutros)) throw new Error(erroOutros.message);
    repetidos = codigosRepetidos([imovel, ...(outros ?? []).filter((o: any) => o.id !== id)]);
  }
  return paraAnuncio(imovel, repetidos);
}
