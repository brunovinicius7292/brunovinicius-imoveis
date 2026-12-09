"use server";

// Seleção dos imóveis anunciados nos portais (feed VRSync). A seleção é
// independente da integração: pode ser montada antes de o endereço do feed ser
// cadastrado no Grupo OLX; ela só vale nos portais quando o Canal Pro ler o feed.

import { revalidatePath } from "next/cache";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { atualizarImovel, ehUuid } from "@/lib/corretor/repositorio";
import { AVISO_LEITURA, LIMITE_ANUNCIOS_PORTAIS } from "@/lib/portais/limite";
import { lerConfiguracaoFeed } from "@/lib/portais/configuracao";
import { avaliarImovelPorId, ehColunaAusente, lerIdsSelecionados } from "@/lib/portais/dados";
import { normalizarCep } from "@/lib/portais/vrsync";

export type ResultadoPortais =
  | { ok: true; selecionados: string[]; mensagem: string; apto?: boolean; pendencias?: string[] }
  | { ok: false; erro: string; selecionados?: string[] };

const SEM_MIGRACAO =
  "O banco ainda não tem o campo de portais. Aplique a migração 20261209120000_imoveis_anunciar_portais.sql.";

function revalidar(id: string) {
  revalidatePath("/corretor", "layout");
  revalidatePath(`/corretor/imoveis/${id}`);
}

export async function definirAnunciarPortais(id: string, ligar: boolean): Promise<ResultadoPortais> {
  const banco = await exigirCorretor();
  if (!ehUuid(id) || typeof ligar !== "boolean") return { ok: false, erro: "Dados inválidos." };

  try {
    const atuais = await lerIdsSelecionados(banco);
    if (atuais === null) return { ok: false, erro: SEM_MIGRACAO };

    if (!ligar) {
      const { error } = await banco.from("imoveis").update({ anunciar_portais: false }).eq("id", id);
      if (error) throw new Error(error.message);
      revalidar(id);
      return {
        ok: true,
        selecionados: atuais.filter((outro) => outro !== id),
        mensagem: "Removido da seleção. Ele sai dos portais na próxima leitura do feed pelo Canal Pro.",
      };
    }

    const avaliado = await avaliarImovelPorId(banco, id);
    if (!avaliado) return { ok: false, erro: "Imóvel não encontrado.", selecionados: atuais };
    if (atuais.includes(id)) {
      return { ok: true, selecionados: atuais, mensagem: "Este imóvel já está na seleção." };
    }
    if (avaliado.avaliacao.semFoto) {
      return { ok: false, erro: "Sem foto, não pode ser anunciado.", selecionados: atuais };
    }
    if (!avaliado.imovel.publicado) {
      return { ok: false, erro: "Publique o imóvel no site antes de anunciar nos portais.", selecionados: atuais };
    }
    // Nunca o 41º: confere no servidor, com a lista lida agora do banco.
    if (atuais.length >= LIMITE_ANUNCIOS_PORTAIS) {
      return {
        ok: false,
        erro: `Limite de ${LIMITE_ANUNCIOS_PORTAIS} imóveis nos portais atingido. Remova um da seleção antes.`,
        selecionados: atuais,
      };
    }

    const { error } = await banco
      .from("imoveis")
      .update({ anunciar_portais: true })
      .eq("id", id)
      .eq("publicado", true);
    if (error) throw new Error(error.message);

    // Confere de novo depois de gravar (duas marcações ao mesmo tempo).
    const depois = (await lerIdsSelecionados(banco)) ?? [];
    if (depois.length > LIMITE_ANUNCIOS_PORTAIS) {
      await banco.from("imoveis").update({ anunciar_portais: false }).eq("id", id);
      revalidar(id);
      return {
        ok: false,
        erro: `Limite de ${LIMITE_ANUNCIOS_PORTAIS} imóveis nos portais atingido. Remova um da seleção antes.`,
        selecionados: depois.filter((outro) => outro !== id),
      };
    }

    revalidar(id);
    const { apto, pendencias } = (await avaliarImovelPorId(banco, id))?.avaliacao ?? avaliado.avaliacao;
    const semEmail = !lerConfiguracaoFeed().email;
    const mensagem = apto
      ? `Selecionado e pronto para o feed. ${AVISO_LEITURA}`
      : `Selecionado, mas ainda não entra no feed. Falta: ${pendencias.join("; ")}.`;
    return {
      ok: true,
      selecionados: depois,
      apto,
      pendencias,
      mensagem: semEmail
        ? `${mensagem} O feed ainda não está ativo: falta configurar o e-mail do anunciante (VRSYNC_EMAIL).`
        : mensagem,
    };
  } catch (erro) {
    console.error("Erro ao alterar a seleção dos portais:", (erro as Error).message);
    return { ok: false, erro: "Não foi possível alterar a seleção. Tente de novo." };
  }
}

// CEP do imóvel (o VRSync exige em todo anúncio). Texto vazio remove.
export async function salvarCepPortais(
  id: string,
  cep: string
): Promise<{ ok: true; cep: string | null } | { ok: false; erro: string }> {
  const banco = await exigirCorretor();
  if (!ehUuid(id) || typeof cep !== "string") return { ok: false, erro: "Dados inválidos." };

  const limpo = cep.trim();
  const normalizado = limpo ? normalizarCep(limpo) : null;
  if (limpo && (!normalizado || limpo.replace(/[\d\s.-]/g, ""))) {
    return { ok: false, erro: "CEP inválido: use 8 números, como 45600-000." };
  }

  try {
    await atualizarImovel(banco, id, { cep: normalizado });
  } catch (erro) {
    const mensagem = (erro as Error).message;
    if (/\bcep\b/.test(mensagem) || ehColunaAusente({ message: mensagem })) {
      return { ok: false, erro: SEM_MIGRACAO.replace("de portais", "de CEP") };
    }
    console.error("Erro ao salvar o CEP:", mensagem);
    return { ok: false, erro: "Não foi possível salvar o CEP." };
  }
  revalidar(id);
  return { ok: true, cep: normalizado };
}
