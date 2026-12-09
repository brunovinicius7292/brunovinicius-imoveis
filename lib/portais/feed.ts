// Montagem do feed VRSync a partir do banco. Só entram imóveis marcados para
// anunciar, publicados e aptos; no máximo LIMITE_ANUNCIOS_PORTAIS.

import "server-only";
import type { Banco } from "@/lib/corretor/repositorio";
import { LIMITE_ANUNCIOS_PORTAIS } from "@/lib/portais/limite";
import { ConfiguracaoFeed } from "@/lib/portais/configuracao";
import { ehColunaAusente, montarImoveisPortal, paraAnuncio } from "@/lib/portais/dados";
import { codigosRepetidos, gerarXmlVrsync } from "@/lib/portais/vrsync";

export type ResultadoFeed =
  | { ok: true; xml: string; anuncios: number }
  | { ok: false; motivo: "sem_email" | "erro" };

export async function gerarFeed(banco: Banco, config: ConfiguracaoFeed, agora = new Date()): Promise<ResultadoFeed> {
  if (!config.email) return { ok: false, motivo: "sem_email" };

  try {
    const { data, error } = await banco
      .from("imoveis")
      .select("*")
      .eq("publicado", true)
      .eq("anunciar_portais", true)
      .order("criado_em", { ascending: false })
      .order("id");

    // Migração ainda não aplicada: ninguém está selecionado.
    let linhas: any[] = [];
    if (ehColunaAusente(error)) linhas = [];
    else if (error) throw new Error(error.message);
    else linhas = data ?? [];

    // Barreira dupla além do filtro na consulta.
    linhas = linhas.filter((linha) => linha.publicado === true && linha.anunciar_portais === true);

    const imoveis = await montarImoveisPortal(banco, linhas);
    const repetidos = codigosRepetidos(imoveis);
    const aptos = imoveis
      .map((imovel) => paraAnuncio(imovel, repetidos))
      .filter((anuncio) => anuncio.avaliacao.apto)
      .slice(0, LIMITE_ANUNCIOS_PORTAIS);

    return {
      ok: true,
      xml: gerarXmlVrsync(aptos, { ...config, email: config.email }, agora),
      anuncios: aptos.length,
    };
  } catch (erro) {
    console.error("Erro ao gerar o feed VRSync:", (erro as Error).message);
    return { ok: false, motivo: "erro" };
  }
}
