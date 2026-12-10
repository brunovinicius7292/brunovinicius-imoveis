"use server";

// Radar do cliente, histórico e notas no app do corretor. Toda ação começa
// por exigirCorretor() (usuário em CORRETOR_USER_IDS) e grava pelas mesmas
// funções do painel admin — mesmas regras de estado, origem e histórico.

import { revalidatePath } from "next/cache";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { ehUuid } from "@/lib/corretor/repositorio";
import {
  adicionarImovelManualmente,
  definirEstadoImovelCliente,
  ofertarNoWhatsapp,
} from "@/app/(admin)/admin/clientes/compatibilidade-actions";
import { adicionarNotaManual } from "@/app/(admin)/admin/clientes/atividades-actions";
import { editarNotaManual } from "@/lib/supabase/atividades-admin";
import { ESTADOS_RADAR, LIMITE_NOTA } from "@/lib/corretor/radar";
import type { EstadoRelacao } from "@/lib/types/compatibilidade";

export type ResultadoRadar = { ok: true } | { ok: false; erro: string };

const INVALIDO: ResultadoRadar = { ok: false, erro: "Dados inválidos. Atualize a tela." };

function revalidar(clienteId: string, imovelId?: string) {
  revalidatePath(`/corretor/clientes/${clienteId}`);
  if (imovelId) revalidatePath(`/corretor/imoveis/${imovelId}`);
}

function concluir(
  resultado: { sucesso: boolean; erro?: string },
  falha: string,
  clienteId: string,
  imovelId?: string
): ResultadoRadar {
  if (!resultado.sucesso) {
    console.error(`${falha} (corretor):`, resultado.erro);
    return { ok: false, erro: falha };
  }
  revalidar(clienteId, imovelId);
  return { ok: true };
}

const par = (clienteId: unknown, imovelId: unknown) =>
  typeof clienteId === "string" && typeof imovelId === "string" && ehUuid(clienteId) && ehUuid(imovelId);

// Favoritar, marcar como enviado, ocultar, ou voltar a "sugerido"
// (desfavoritar, desmarcar enviado, reexibir um oculto).
export async function definirEstadoNoRadar(
  clienteId: string,
  imovelId: string,
  estado: EstadoRelacao
): Promise<ResultadoRadar> {
  await exigirCorretor();
  if (!par(clienteId, imovelId) || !ESTADOS_RADAR.includes(estado)) return INVALIDO;
  const resultado = await definirEstadoImovelCliente(clienteId, imovelId, estado);
  return concluir(resultado, "Não foi possível atualizar o imóvel no radar.", clienteId, imovelId);
}

// Põe no radar um imóvel que as regras automáticas não sugeriram.
export async function adicionarAoRadar(clienteId: string, imovelId: string): Promise<ResultadoRadar> {
  await exigirCorretor();
  if (!par(clienteId, imovelId)) return INVALIDO;
  const resultado = await adicionarImovelManualmente(clienteId, imovelId);
  return concluir(resultado, "Não foi possível adicionar o imóvel.", clienteId, imovelId);
}

// "Ofertar no WhatsApp": marca como enviado e registra UMA atividade de oferta.
export async function registrarOfertaWhatsapp(clienteId: string, imovelId: string): Promise<ResultadoRadar> {
  await exigirCorretor();
  if (!par(clienteId, imovelId)) return INVALIDO;
  const resultado = await ofertarNoWhatsapp(clienteId, imovelId);
  return concluir(resultado, "Não foi possível registrar a oferta.", clienteId, imovelId);
}

function textoDaNota(texto: unknown): string | ResultadoRadar {
  if (typeof texto !== "string" || !texto.trim()) return { ok: false, erro: "Escreva uma nota antes de salvar." };
  if (texto.trim().length > LIMITE_NOTA) {
    return { ok: false, erro: `A nota aceita no máximo ${LIMITE_NOTA} caracteres.` };
  }
  return texto;
}

export async function adicionarNota(clienteId: string, texto: string): Promise<ResultadoRadar> {
  await exigirCorretor();
  if (typeof clienteId !== "string" || !ehUuid(clienteId)) return INVALIDO;
  const nota = textoDaNota(texto);
  if (typeof nota !== "string") return nota;
  return concluir(await adicionarNotaManual(clienteId, nota), "Não foi possível salvar a nota.", clienteId);
}

export async function editarNota(clienteId: string, atividadeId: string, texto: string): Promise<ResultadoRadar> {
  const banco = await exigirCorretor();
  if (!par(clienteId, atividadeId)) return INVALIDO;
  const nota = textoDaNota(texto);
  if (typeof nota !== "string") return nota;
  const resultado = await editarNotaManual(clienteId, atividadeId, nota, banco);
  if (!resultado.sucesso && resultado.erro === "Nota não encontrada.") {
    return { ok: false, erro: "Nota não encontrada. Só notas escritas à mão podem ser editadas." };
  }
  return concluir(resultado, "Não foi possível salvar a nota.", clienteId);
}
