"use server";

// Server actions da área do corretor. Todas começam por exigirCorretor():
// uma action pode ser chamada a partir de qualquer URL, então o middleware
// sozinho não basta.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirCorretor } from "@/lib/corretor/sessao";
import * as repositorio from "@/lib/corretor/repositorio";
import {
  validarCliente,
  validarImovel,
  CAMPOS_CLIENTE,
  CAMPOS_IMOVEL,
  Linha,
} from "@/lib/corretor/validacao";
import { encontrarClientesDuplicados, encontrarImoveisDuplicados } from "@/lib/corretor/duplicados";
import {
  atualizarImovel,
  duplicarImovel,
  enviarFotos,
  excluirFoto,
  excluirImovel,
  excluirTodasFotos,
  ImovelFormDados,
  reordenarFotos,
  substituirFoto,
} from "@/app/(admin)/admin/imoveis/actions";
import {
  alterarMomentoCliente,
  atualizarCliente,
  ClienteFormDados,
  excluirCliente,
} from "@/app/(admin)/admin/clientes/actions";
import { ROTULOS_MOMENTO, ROTULOS_MOTIVO_ENCERRAMENTO } from "@/lib/utils/cliente";
import { normalizarWhatsapp } from "@/lib/utils/whatsapp";
import type { MomentoComercial, MotivoEncerramento } from "@/lib/types/cliente";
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

// Edição completa: valida aqui e grava pela mesma função do painel admin.
export async function editarCliente(
  id: string,
  dados: Linha,
  confirmar: boolean
): Promise<ResultadoSalvar> {
  const banco = await exigirCorretor();
  if (!repositorio.ehUuid(id)) return { ok: false, erro: "Cliente inválido." };

  const validacao = validarCliente(dados);
  if (!validacao.ok) return { ok: false, erro: mensagem(validacao.erros) };
  const linha = validacao.linha;
  const faltando = CAMPOS_CLIENTE.filter((campo) => !(campo in linha));
  if (faltando.length) return { ok: false, erro: `Formulário incompleto: ${faltando.join(", ")}.` };

  try {
    const atual = await repositorio.buscarCliente(banco, id);
    if (!atual) return { ok: false, erro: "Cliente não encontrado." };

    const whatsapp = String(linha.whatsapp);
    const mudou = normalizarWhatsapp(whatsapp) !== normalizarWhatsapp(atual.whatsapp);
    if (mudou && confirmar !== true) {
      const existentes = encontrarClientesDuplicados(await repositorio.lerClientes(banco), whatsapp, id);
      if (existentes.length) {
        return {
          ok: false,
          duplicados: existentes.map((c) => ({
            id: c.id,
            titulo: c.nome,
            detalhe: c.whatsapp,
            criadoEm: c.criadoEm,
          })),
        };
      }
    }

    const resultado = await atualizarCliente(id, {
      nome: linha.nome,
      whatsapp,
      finalidade: linha.finalidade,
      interesseTipos: linha.interesse_tipos,
      valorMin: linha.valor_min,
      valorMax: linha.valor_max,
      formaPagamento: linha.forma_pagamento,
      quartosMin: linha.quartos_min,
      vagasMin: linha.vagas_min,
      financiamento: linha.financiamento,
      temperatura: linha.temperatura,
      observacoes: linha.observacoes ?? "",
    } as ClienteFormDados);
    if (!resultado.sucesso) throw new Error(resultado.erro);
  } catch (erro) {
    console.error("Erro ao editar cliente (corretor):", (erro as Error).message);
    return { ok: false, erro: "Não foi possível salvar o cliente." };
  }
  revalidatePath("/corretor/clientes");
  revalidatePath(`/corretor/clientes/${id}`);
  return { ok: true, id };
}

// Momento comercial: a ação do painel admin exige o motivo do encerramento e
// registra a atividade no histórico.
export async function alterarMomento(
  id: string,
  momento: MomentoComercial,
  motivo?: MotivoEncerramento
): Promise<{ ok: true } | { ok: false; erro: string }> {
  await exigirCorretor();
  if (
    !repositorio.ehUuid(id) ||
    !Object.prototype.hasOwnProperty.call(ROTULOS_MOMENTO, momento) ||
    (motivo !== undefined && !Object.prototype.hasOwnProperty.call(ROTULOS_MOTIVO_ENCERRAMENTO, motivo))
  ) {
    return { ok: false, erro: "Dados inválidos." };
  }

  const resultado = await alterarMomentoCliente(id, momento, motivo);
  if (!resultado.sucesso) return { ok: false, erro: resultado.erro ?? "Não foi possível alterar." };
  revalidatePath("/corretor/clientes");
  revalidatePath(`/corretor/clientes/${id}`);
  return { ok: true };
}

export async function salvarImovel(dados: Linha, confirmar: boolean): Promise<ResultadoSalvar> {
  const banco = await exigirCorretor();
  const validacao = validarImovel(dados);
  if (!validacao.ok) return { ok: false, erro: mensagem(validacao.erros) };

  try {
    const resultado = await repositorio.criarImovel(banco, validacao.linha, confirmar === true);
    if (resultado.tipo === "sem_cidade") return { ok: false, erro: "Informe a cidade." };
    if (resultado.tipo === "codigo_repetido") {
      return { ok: false, erro: `O código ${resultado.codigo} já é usado por outro imóvel.` };
    }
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

function revalidarImovel(id: string) {
  revalidatePath("/corretor/imoveis");
  revalidatePath(`/corretor/imoveis/${id}`);
  revalidatePath(`/corretor/imoveis/${id}/fotos`);
}

// Edição completa: valida aqui e grava pela mesma função do painel admin.
export async function editarImovel(
  id: string,
  dados: Linha,
  confirmar: boolean
): Promise<ResultadoSalvar> {
  const banco = await exigirCorretor();
  if (!repositorio.ehUuid(id)) return { ok: false, erro: "Imóvel inválido." };

  const validacao = validarImovel(dados);
  if (!validacao.ok) return { ok: false, erro: mensagem(validacao.erros) };
  const linha = validacao.linha;
  // A gravação do admin escreve todos os campos: formulário incompleto
  // apagaria o que não veio.
  const faltando = CAMPOS_IMOVEL.filter((campo) => !(campo in linha));
  if (faltando.length) return { ok: false, erro: `Formulário incompleto: ${faltando.join(", ")}.` };

  try {
    const atual = await repositorio.buscarImovel(banco, id);
    if (!atual) return { ok: false, erro: "Imóvel não encontrado." };

    // Só avisa quando título ou preço mudam; senão não nasce duplicado novo.
    const mudou = linha.titulo !== atual.titulo || linha.preco !== atual.preco;
    if (mudou && confirmar !== true) {
      const existentes = encontrarImoveisDuplicados(
        await repositorio.lerImoveis(banco),
        { titulo: String(linha.titulo), preco: Number(linha.preco) },
        id
      );
      if (existentes.length) {
        return {
          ok: false,
          duplicados: existentes.map((i) => ({
            id: i.id,
            titulo: i.titulo,
            detalhe: `${i.bairro}, ${i.cidade}`,
            criadoEm: i.criadoEm,
          })),
        };
      }
    }

    const resultado = await atualizarImovel(id, paraFormularioAdmin(linha));
    if (resultado.codigoRepetido) return { ok: false, erro: resultado.erro ?? "Código já usado." };
    if (!resultado.sucesso) throw new Error(resultado.erro);
  } catch (erro) {
    console.error("Erro ao editar imóvel (corretor):", (erro as Error).message);
    return { ok: false, erro: "Não foi possível salvar o imóvel." };
  }
  revalidarImovel(id);
  return { ok: true, id };
}

function paraFormularioAdmin(linha: Linha): ImovelFormDados {
  const finalidade = linha.finalidade as ImovelFormDados["finalidade"];
  return {
    codigo: (linha.codigo as string | null) ?? "",
    titulo: linha.titulo as string,
    descricao: (linha.descricao as string | null) ?? "",
    finalidade,
    tipo: linha.tipo as string,
    cidade: linha.cidade as string,
    bairro: linha.bairro as string,
    preco: linha.preco as number,
    // Mesma regra do formulário do admin.
    precoAluguel: finalidade === "venda_aluguel" ? (linha.preco_aluguel as number) : null,
    quartos: linha.quartos as number,
    banheiros: linha.banheiros as number,
    vagas: linha.vagas as number,
    areaM2: linha.area_m2 as number,
    aceitaFinanciamento: linha.aceita_financiamento as boolean,
    destaque: linha.destaque as boolean,
    publicado: linha.publicado as boolean,
    videoYoutubeUrl: (linha.video_youtube_url as string | null) ?? "",
  };
}

// "Duplicar" do painel admin: cópia em rascunho, com fotos próprias.
export async function duplicar(
  id: string
): Promise<{ ok: true; id: string; aviso?: string } | { ok: false; erro: string }> {
  await exigirCorretor();
  if (!repositorio.ehUuid(id)) return { ok: false, erro: "Imóvel inválido." };

  const resultado = await duplicarImovel(id);
  if (!resultado.sucesso || !resultado.id) {
    console.error("Erro ao duplicar imóvel (corretor):", resultado.erro);
    return { ok: false, erro: "Não foi possível duplicar o imóvel." };
  }
  revalidatePath("/corretor/imoveis");
  return { ok: true, id: resultado.id, aviso: resultado.aviso };
}

// Mesmo upload do painel admin (bucket, caminho, ordem e capa).
export async function enviarFoto(formData: FormData) {
  await exigirCorretor();
  const imovelId = String(formData.get("imovelId") ?? "");
  if (!repositorio.ehUuid(imovelId)) return { sucesso: false, erro: "Imóvel inválido." };

  const resultado = await enviarFotos(formData);
  revalidarImovel(imovelId);
  return { sucesso: resultado.sucesso, erro: resultado.erro };
}

export type ResultadoFoto = { ok: true } | { ok: false; erro: string };

const LEGENDA_MAXIMA = 200;

// Barreira de acesso + fotos atuais do imóvel. O caminho do arquivo sempre vem
// do banco, nunca do navegador.
async function abrirFotos(imovelId: string) {
  const banco = await exigirCorretor();
  if (!repositorio.ehUuid(imovelId)) return { banco, fotos: [] };
  const { fotos, temLegenda } = await repositorio.lerFotos(banco, imovelId);
  return { banco, fotos, temLegenda };
}

function concluirFoto(imovelId: string, resultado: { sucesso: boolean; erro?: string }, falha: string): ResultadoFoto {
  revalidarImovel(imovelId);
  if (resultado.sucesso) return { ok: true };
  console.error(`${falha} (corretor):`, resultado.erro);
  return { ok: false, erro: falha };
}

const FOTO_SUMIU: ResultadoFoto = { ok: false, erro: "Foto não encontrada. Atualize a tela." };

export async function apagarFoto(imovelId: string, fotoId: string): Promise<ResultadoFoto> {
  const { fotos } = await abrirFotos(imovelId);
  const foto = fotos.find((f) => f.id === fotoId);
  if (!foto) return FOTO_SUMIU;
  return concluirFoto(imovelId, await excluirFoto(foto.id, foto.caminho), "Não foi possível apagar a foto.");
}

export async function apagarTodasFotos(imovelId: string): Promise<ResultadoFoto> {
  const { fotos } = await abrirFotos(imovelId);
  if (!fotos.length) return { ok: false, erro: "Este imóvel não tem fotos." };
  return concluirFoto(imovelId, await excluirTodasFotos(imovelId), "Não foi possível apagar as fotos.");
}

export async function trocarArquivoFoto(formData: FormData): Promise<ResultadoFoto> {
  const imovelId = String(formData.get("imovelId") ?? "");
  const { fotos } = await abrirFotos(imovelId);
  const foto = fotos.find((f) => f.id === String(formData.get("fotoId") ?? ""));
  if (!foto) return FOTO_SUMIU;
  return concluirFoto(
    imovelId,
    await substituirFoto(foto.id, imovelId, foto.caminho, formData),
    "Não foi possível substituir a foto."
  );
}

// Recebe todos os ids na ordem final; a primeira posição é a capa.
export async function ordenarFotos(imovelId: string, ids: string[]): Promise<ResultadoFoto> {
  const { fotos } = await abrirFotos(imovelId);
  const atuais = new Set(fotos.map((f) => f.id));
  const completa =
    Array.isArray(ids) &&
    ids.length === atuais.size &&
    new Set(ids).size === ids.length &&
    ids.every((id) => atuais.has(id));
  if (!completa) return { ok: false, erro: "As fotos mudaram. Atualize a tela." };
  return concluirFoto(imovelId, await reordenarFotos(imovelId, ids), "Não foi possível salvar a ordem.");
}

// O painel admin não tem legenda; esta é a única gravação dela.
export async function salvarLegenda(
  imovelId: string,
  fotoId: string,
  legenda: string
): Promise<ResultadoFoto> {
  const { banco, fotos, temLegenda } = await abrirFotos(imovelId);
  if (!fotos.some((f) => f.id === fotoId)) return FOTO_SUMIU;
  if (!temLegenda) return { ok: false, erro: "O banco ainda não tem o campo de legenda." };
  if (typeof legenda !== "string" || legenda.trim().length > LEGENDA_MAXIMA) {
    return { ok: false, erro: `A legenda aceita no máximo ${LEGENDA_MAXIMA} caracteres.` };
  }

  const { error } = await banco
    .from("imovel_fotos")
    .update({ legenda: legenda.trim() || null })
    .eq("id", fotoId)
    .eq("imovel_id", imovelId);
  return concluirFoto(imovelId, { sucesso: !error, erro: error?.message }, "Não foi possível salvar a legenda.");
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

// Exclusões: só com a palavra digitada, conferida também no servidor. Em caso
// de sucesso redirecionam, para a ficha apagada não ser recarregada.
const SEM_CONFIRMACAO = { ok: false as const, erro: "Digite EXCLUIR para confirmar." };

export async function excluirImovelDoApp(
  id: string,
  confirmacao: string
): Promise<{ ok: false; erro: string }> {
  const banco = await exigirCorretor();
  if (confirmacao !== "EXCLUIR") return SEM_CONFIRMACAO;
  if (!repositorio.ehUuid(id) || !(await repositorio.buscarImovel(banco, id))) {
    return { ok: false, erro: "Imóvel não encontrado." };
  }

  // A exclusão do painel admin não apaga os arquivos: remove as fotos antes,
  // com a função de fotos do próprio painel.
  const fotos = await excluirTodasFotos(id);
  if (!fotos.sucesso) {
    console.error("Erro ao apagar fotos (corretor):", fotos.erro);
    return { ok: false, erro: "Não foi possível apagar as fotos. O imóvel não foi excluído." };
  }
  const resultado = await excluirImovel(id);
  if (!resultado.sucesso) {
    console.error("Erro ao excluir imóvel (corretor):", resultado.erro);
    return { ok: false, erro: "As fotos foram apagadas, mas o imóvel não. Tente excluir de novo." };
  }
  revalidatePath("/corretor/imoveis");
  redirect("/corretor/imoveis");
}

export async function excluirClienteDoApp(
  id: string,
  confirmacao: string
): Promise<{ ok: false; erro: string }> {
  await exigirCorretor();
  if (confirmacao !== "EXCLUIR") return SEM_CONFIRMACAO;
  if (!repositorio.ehUuid(id)) return { ok: false, erro: "Cliente inválido." };

  const resultado = await excluirCliente(id);
  if (!resultado.sucesso) {
    console.error("Erro ao excluir cliente (corretor):", resultado.erro);
    return { ok: false, erro: "Não foi possível excluir o cliente." };
  }
  revalidatePath("/corretor/clientes");
  redirect("/corretor/clientes");
}
