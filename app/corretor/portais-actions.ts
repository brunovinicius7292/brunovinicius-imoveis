"use server";

// Seleção dos imóveis anunciados nos portais (feed VRSync) e dos destaques do
// plano. A seleção é independente da integração: pode ser montada antes de o
// endereço do feed ser cadastrado no Grupo OLX; ela só vale nos portais quando
// o Canal Pro ler o feed.

import { revalidatePath } from "next/cache";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { atualizarImovel, Banco, ehUuid } from "@/lib/corretor/repositorio";
import {
  AVISO_LEITURA,
  LIMITE_ANUNCIOS_PORTAIS,
  LIMITE_DESTAQUES_PORTAIS,
  MENSAGEM_LIMITE_DESTAQUES,
  textoContadorDestaques,
} from "@/lib/portais/limite";
import { lerConfiguracaoFeed } from "@/lib/portais/configuracao";
import {
  avaliarImovelPorId,
  ehColunaAusente,
  ehColunaDestaqueAusente,
  lerIdsDestaques,
  lerIdsSelecionados,
} from "@/lib/portais/dados";
import { normalizarCep } from "@/lib/portais/vrsync";

// `destaques`: lista atualizada dos destaques (null: coluna ainda não existe;
// ausente: não mudou).
export type ResultadoPortais =
  | {
      ok: true;
      selecionados: string[];
      destaques?: string[] | null;
      mensagem: string;
      apto?: boolean;
      pendencias?: string[];
    }
  | { ok: false; erro: string; selecionados?: string[]; destaques?: string[] | null };

export type ResultadoDestaque =
  | { ok: true; destaques: string[]; mensagem: string }
  | { ok: false; erro: string; destaques?: string[] };

const SEM_MIGRACAO =
  "O banco ainda não tem o campo de portais. Aplique a migração 20261209120000_imoveis_anunciar_portais.sql.";

const SEM_MIGRACAO_DESTAQUE =
  "O banco ainda não tem o campo de destaque. Aplique a migração 20261210120000_imoveis_destaque_portais.sql.";

const SO_SELECIONADO = "Só imóvel selecionado para os portais pode ir em destaque. Selecione-o antes.";

function revalidar(id: string) {
  revalidatePath("/corretor", "layout");
  revalidatePath(`/corretor/imoveis/${id}`);
}

// Grava a seleção e sempre zera o destaque: quem sai da seleção perde o
// destaque, e quem entra começa sem ele (não herda um destaque antigo, como o
// de uma cópia feita no painel). Sem a coluna de destaque (migração
// pendente), grava só a seleção.
async function gravarSelecao(banco: Banco, id: string, ligar: boolean) {
  const gravar = (valores: Record<string, boolean>) => {
    const consulta = banco.from("imoveis").update(valores).eq("id", id);
    return ligar ? consulta.eq("publicado", true) : consulta;
  };
  let { error } = await gravar({ anunciar_portais: ligar, destaque_portais: false });
  if (ehColunaDestaqueAusente(error)) ({ error } = await gravar({ anunciar_portais: ligar }));
  if (error) throw new Error(error.message);
}

export async function definirAnunciarPortais(id: string, ligar: boolean): Promise<ResultadoPortais> {
  const banco = await exigirCorretor();
  if (!ehUuid(id) || typeof ligar !== "boolean") return { ok: false, erro: "Dados inválidos." };

  try {
    const atuais = await lerIdsSelecionados(banco);
    if (atuais === null) return { ok: false, erro: SEM_MIGRACAO };

    if (!ligar) {
      const destaquesAntes = await lerIdsDestaques(banco);
      await gravarSelecao(banco, id, false);
      revalidar(id);
      const tinhaDestaque = !!destaquesAntes?.includes(id);
      return {
        ok: true,
        selecionados: atuais.filter((outro) => outro !== id),
        destaques: destaquesAntes && destaquesAntes.filter((outro) => outro !== id),
        mensagem: `Removido da seleção${tinhaDestaque ? " e do destaque" : ""}. Ele sai dos portais na próxima leitura do feed pelo Canal Pro.`,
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

    await gravarSelecao(banco, id, true);

    // Confere de novo depois de gravar (duas marcações ao mesmo tempo).
    const depois = (await lerIdsSelecionados(banco)) ?? [];
    if (depois.length > LIMITE_ANUNCIOS_PORTAIS) {
      await gravarSelecao(banco, id, false);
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

// Destaque do plano (PublicationType de destaque no feed). Só para imóvel já
// selecionado e no máximo LIMITE_DESTAQUES_PORTAIS, conferido aqui no servidor.
export async function definirDestaquePortais(id: string, ligar: boolean): Promise<ResultadoDestaque> {
  const banco = await exigirCorretor();
  if (!ehUuid(id) || typeof ligar !== "boolean") return { ok: false, erro: "Dados inválidos." };

  try {
    const atuais = await lerIdsDestaques(banco);
    if (atuais === null) return { ok: false, erro: SEM_MIGRACAO_DESTAQUE };

    if (!ligar) {
      const { error } = await banco.from("imoveis").update({ destaque_portais: false }).eq("id", id);
      if (error) throw new Error(error.message);
      revalidar(id);
      const destaques = atuais.filter((outro) => outro !== id);
      return {
        ok: true,
        destaques,
        mensagem: `Destaque removido (${textoContadorDestaques(destaques.length)}). Ele volta a ser anúncio padrão na próxima leitura do feed pelo Canal Pro.`,
      };
    }

    if (atuais.includes(id)) return { ok: true, destaques: atuais, mensagem: "Este imóvel já está em destaque." };

    const { data: linha, error: erroLinha } = await banco
      .from("imoveis")
      .select("id, anunciar_portais")
      .eq("id", id)
      .maybeSingle();
    if (erroLinha) throw new Error(erroLinha.message);
    if (!linha) return { ok: false, erro: "Imóvel não encontrado.", destaques: atuais };
    if (linha.anunciar_portais !== true) return { ok: false, erro: SO_SELECIONADO, destaques: atuais };
    // Nunca o 6º: confere com a lista lida agora do banco.
    if (atuais.length >= LIMITE_DESTAQUES_PORTAIS) {
      return { ok: false, erro: MENSAGEM_LIMITE_DESTAQUES, destaques: atuais };
    }

    const { error } = await banco
      .from("imoveis")
      .update({ destaque_portais: true })
      .eq("id", id)
      .eq("anunciar_portais", true);
    if (error) throw new Error(error.message);

    // Confere de novo depois de gravar (duas marcações ao mesmo tempo, ou o
    // imóvel saiu da seleção nesse meio-tempo).
    const depois = (await lerIdsDestaques(banco)) ?? [];
    if (depois.length > LIMITE_DESTAQUES_PORTAIS) {
      await banco.from("imoveis").update({ destaque_portais: false }).eq("id", id);
      revalidar(id);
      return { ok: false, erro: MENSAGEM_LIMITE_DESTAQUES, destaques: depois.filter((outro) => outro !== id) };
    }
    if (!depois.includes(id)) return { ok: false, erro: SO_SELECIONADO, destaques: depois };

    revalidar(id);
    return {
      ok: true,
      destaques: depois,
      mensagem: `Em destaque (${textoContadorDestaques(depois.length)}). ${AVISO_LEITURA.replace(
        "Ele só aparece nos portais",
        "O destaque só vale nos portais"
      )}`,
    };
  } catch (erro) {
    console.error("Erro ao alterar o destaque dos portais:", (erro as Error).message);
    return { ok: false, erro: "Não foi possível alterar o destaque. Tente de novo." };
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
