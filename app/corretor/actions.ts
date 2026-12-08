"use server";

// Server actions da área do corretor. Todas começam por exigirCorretor():
// uma action pode ser chamada a partir de qualquer URL, então o middleware
// sozinho não basta.

import { revalidatePath } from "next/cache";
import { exigirCorretor } from "@/lib/corretor/sessao";
import * as repositorio from "@/lib/corretor/repositorio";
import { validarCliente, validarImovel, Linha } from "@/lib/corretor/validacao";
import { enviarFotos } from "@/app/(admin)/admin/imoveis/actions";
import { compartilharSelecao } from "@/app/minha-selecao/actions";
import { obterUrlSite } from "@/lib/utils/site";

export type ResultadoSalvar =
  | { ok: true; id: string }
  | { ok: false; erro: string }
  | { ok: false; duplicados: { id: string; titulo: string; detalhe: string; criadoEm?: string }[] };

function mensagem(erros: Record<string, string>) {
  return Object.entries(erros)
    .map(([campo, erro]) => `${campo}: ${erro}`)
    .join("; ");
}

export async function salvarCliente(dados: Linha, confirmar: boolean): Promise<ResultadoSalvar> {
  const banco = await exigirCorretor();
  const validacao = validarCliente(dados);
  if (!validacao.ok) return { ok: false, erro: mensagem(validacao.erros) };

  try {
    const resultado = await repositorio.criarCliente(banco, validacao.linha, confirmar === true);
    if (resultado.tipo === "duplicado") {
      return {
        ok: false,
        duplicados: resultado.existentes.map((c) => ({
          id: c.id,
          titulo: c.nome,
          detalhe: c.whatsapp,
          criadoEm: c.criadoEm,
        })),
      };
    }
    revalidatePath("/admin/clientes");
    return { ok: true, id: resultado.id };
  } catch (erro) {
    console.error("Erro ao salvar cliente (corretor):", (erro as Error).message);
    return { ok: false, erro: "Não foi possível salvar o cliente." };
  }
}

export async function salvarImovel(dados: Linha, confirmar: boolean): Promise<ResultadoSalvar> {
  const banco = await exigirCorretor();
  const validacao = validarImovel(dados);
  if (!validacao.ok) return { ok: false, erro: mensagem(validacao.erros) };

  try {
    const resultado = await repositorio.criarImovel(banco, validacao.linha, confirmar === true);
    if (resultado.tipo === "sem_cidade") return { ok: false, erro: "Informe a cidade." };
    if (resultado.tipo === "duplicado") {
      return {
        ok: false,
        duplicados: resultado.existentes.map((i) => ({
          id: i.id,
          titulo: i.titulo,
          detalhe: `${i.bairro}, ${i.cidade}`,
          criadoEm: i.criadoEm,
        })),
      };
    }
    revalidatePath("/admin/imoveis");
    return { ok: true, id: resultado.id };
  } catch (erro) {
    console.error("Erro ao salvar imóvel (corretor):", (erro as Error).message);
    return { ok: false, erro: "Não foi possível salvar o imóvel." };
  }
}

// Mesmo upload do painel admin (bucket, caminho, ordem e capa).
export async function enviarFoto(formData: FormData) {
  await exigirCorretor();
  const imovelId = String(formData.get("imovelId") ?? "");
  if (!repositorio.ehUuid(imovelId)) return { sucesso: false, erro: "Imóvel inválido." };

  const resultado = await enviarFotos(formData);
  revalidatePath(`/corretor/imoveis/${imovelId}`);
  return { sucesso: resultado.sucesso, erro: resultado.erro };
}

// Grava ou remove (texto vazio) o vídeo do imóvel.
export async function definirVideo(id: string, link: string) {
  const banco = await exigirCorretor();
  if (!repositorio.ehUuid(id)) return { ok: false, erro: "Imóvel inválido." };

  const validacao = validarImovel({ video_youtube_url: link }, {});
  if (!validacao.ok) return { ok: false, erro: "Link do YouTube inválido." };

  try {
    await repositorio.atualizarImovel(banco, id, validacao.linha);
  } catch (erro) {
    console.error("Erro ao salvar vídeo (corretor):", (erro as Error).message);
    return { ok: false, erro: "Não foi possível salvar o vídeo." };
  }
  revalidatePath("/admin/imoveis");
  revalidatePath(`/corretor/imoveis/${id}`);
  return { ok: true };
}

export async function definirPublicado(id: string, publicado: boolean) {
  const banco = await exigirCorretor();
  if (!repositorio.ehUuid(id) || typeof publicado !== "boolean") return { ok: false };

  try {
    await repositorio.atualizarImovel(banco, id, { publicado });
  } catch (erro) {
    console.error("Erro ao publicar imóvel (corretor):", (erro as Error).message);
    return { ok: false };
  }
  revalidatePath("/admin/imoveis");
  revalidatePath(`/corretor/imoveis/${id}`);
  return { ok: true };
}

// Só id, nome e WhatsApp, e só quando o corretor abre a escolha de cliente.
export async function listarClientesParaEnvio() {
  const banco = await exigirCorretor();
  const clientes = await repositorio.lerClientes(banco);
  return clientes.map(({ id, nome, whatsapp }) => ({ id, nome, whatsapp }));
}

// Link único da seleção: mesma tabela, função, código e página pública do
// site (compartilharSelecao). Recebe somente ids de imóveis; nada sobre o
// cliente chega ao servidor nem é gravado junto da seleção.
export async function criarLinkSelecao(
  imovelIds: string[]
): Promise<{ ok: true; url: string; quantidade: number } | { ok: false; erro: string }> {
  const banco = await exigirCorretor();

  const ids = Array.isArray(imovelIds) ? [...new Set(imovelIds)].filter(
    (id) => typeof id === "string" && repositorio.ehUuid(id)
  ) : [];
  if (!ids.length) return { ok: false, erro: "A seleção está vazia." };

  const { data, error } = await banco.from("imoveis").select("id").in("id", ids).eq("publicado", true);
  if (error) {
    console.error("Erro ao conferir seleção (corretor):", error.message);
    return { ok: false, erro: "Não foi possível conferir os imóveis." };
  }
  const publicados = new Set((data ?? []).map((linha) => linha.id as string));
  const validos = ids.filter((id) => publicados.has(id));
  if (!validos.length) return { ok: false, erro: "Nenhum imóvel selecionado está publicado." };

  const resultado = await compartilharSelecao(validos);
  if (!resultado.sucesso || !resultado.codigo) {
    console.error("Erro ao criar seleção (corretor):", resultado.erro);
    return { ok: false, erro: resultado.erro ?? "Não foi possível gerar o link." };
  }
  return { ok: true, url: `${obterUrlSite()}/selecao/${resultado.codigo}`, quantidade: validos.length };
}
