// Leitura e gravação usadas pela área do corretor (cliente Supabase com a
// sessão dele) e pela API (cliente de serviço). Mesmas tabelas e consultas do
// painel admin; só muda quem é o `supabase` recebido. Não há exclusão aqui.

import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { mapRowParaCliente, lerClientes } from "@/lib/supabase/clientes-admin";
import { lerImovelPorId, lerImoveis } from "@/lib/supabase/imoveis-admin";
import { obterUrlPublicaFoto } from "@/lib/supabase/storage";
import { sugerirClientes, sugerirImoveis } from "@/lib/matching/compatibilidade";
import { encontrarClientesDuplicados, encontrarImoveisDuplicados } from "@/lib/corretor/duplicados";
import type { Linha } from "@/lib/corretor/validacao";
import { gerarSlug } from "@/lib/utils/slug";
import { gravarComCodigo } from "@/lib/imoveis/codigo-servidor";
import { Cliente } from "@/lib/types/cliente";
import { Imovel } from "@/lib/types/imovel";

export type Banco = ReturnType<typeof createSupabaseServerClient>;

export type ResultadoCriacao<T> =
  | { tipo: "ok"; id: string }
  | { tipo: "duplicado"; existentes: T[] };

export function ehUuid(valor: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);
}

export async function buscarImovel(banco: Banco, id: string): Promise<Imovel | null> {
  return lerImovelPorId(id, banco);
}

export interface FotoDoImovel {
  id: string;
  caminho: string; // arquivo no Storage
  url: string; // endereço público
  legenda: string;
}

// Fotos na ordem de exibição (a primeira é a capa). `temLegenda` é falso
// enquanto a coluna `legenda` não existir no banco.
export async function lerFotos(
  banco: Banco,
  imovelId: string
): Promise<{ fotos: FotoDoImovel[]; temLegenda: boolean }> {
  const { data, error } = await banco
    .from("imovel_fotos")
    .select("*")
    .eq("imovel_id", imovelId)
    .order("ordem", { ascending: true });
  if (error) throw new Error(error.message);
  const linhas: any[] = data ?? [];
  return {
    temLegenda: linhas.some((linha) => "legenda" in linha),
    fotos: linhas.map((linha) => ({
      id: linha.id,
      caminho: linha.url,
      url: obterUrlPublicaFoto(banco, linha.url),
      legenda: linha.legenda ?? "",
    })),
  };
}

export async function buscarCliente(banco: Banco, id: string): Promise<Cliente | null> {
  const { data, error } = await banco.from("clientes").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapRowParaCliente(data) : null;
}

export async function criarCliente(
  banco: Banco,
  linha: Linha,
  confirmarDuplicado: boolean
): Promise<ResultadoCriacao<Cliente>> {
  if (!confirmarDuplicado) {
    const existentes = encontrarClientesDuplicados(await lerClientes(banco), String(linha.whatsapp));
    if (existentes.length) return { tipo: "duplicado", existentes };
  }

  // criado_em é preenchido pelo próprio banco (default now()).
  const { data, error } = await banco.from("clientes").insert(linha).select("id").single();
  if (error) throw new Error(error.message);
  return { tipo: "ok", id: data.id };
}

export async function atualizarCliente(banco: Banco, id: string, linha: Linha) {
  const { error } = await banco
    .from("clientes")
    .update({ ...linha, atualizado_em: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

// Cidade mais usada no cadastro — preenche o campo quando não for informado.
export function cidadePadrao(imoveis: Pick<Imovel, "cidade">[]): string {
  const contagem = new Map<string, number>();
  for (const { cidade } of imoveis) {
    if (cidade) contagem.set(cidade, (contagem.get(cidade) ?? 0) + 1);
  }
  return [...contagem].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

// Usado pelo cadastro rápido do app e pelo POST da API. Sem `codigo`, gera o
// próximo do prefixo da categoria; com `codigo`, respeita se não repetir.
export async function criarImovel(
  banco: Banco,
  linha: Linha,
  confirmarDuplicado: boolean
): Promise<ResultadoCriacao<Imovel> | { tipo: "sem_cidade" } | { tipo: "codigo_repetido"; codigo: string }> {
  const imoveis = await lerImoveis(banco);

  if (!confirmarDuplicado) {
    const existentes = encontrarImoveisDuplicados(imoveis, {
      titulo: String(linha.titulo),
      preco: Number(linha.preco),
    });
    if (existentes.length) return { tipo: "duplicado", existentes };
  }

  const cidade = (linha.cidade as string | undefined) ?? cidadePadrao(imoveis);
  if (!cidade) return { tipo: "sem_cidade" };

  const resultado = await gravarComCodigo<{ id: string }>(
    banco,
    String(linha.tipo ?? ""),
    linha.codigo as string | null | undefined,
    (codigo) =>
      banco
        .from("imoveis")
        .insert({
          quartos: 0,
          banheiros: 0,
          vagas: 0,
          area_m2: 0,
          aceita_financiamento: true,
          destaque: false,
          publicado: false,
          ...linha,
          codigo,
          cidade,
          slug: gerarSlug(String(linha.titulo), codigo),
        })
        .select("id")
        .single()
  );
  if (resultado.tipo === "codigo_repetido") return resultado;
  return { tipo: "ok", id: resultado.dados.id };
}

export async function atualizarImovel(banco: Banco, id: string, linha: Linha) {
  const { error } = await banco
    .from("imoveis")
    .update({ ...linha, atualizado_em: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

// Pares marcados como "ocultar para este cliente" no painel.
async function idsOcultos(
  banco: Banco,
  coluna: "cliente_id" | "imovel_id",
  id: string
): Promise<Set<string>> {
  const { data, error } = await banco.from("cliente_imoveis").select("*").eq(coluna, id);
  if (error) throw new Error(error.message);
  const outra = coluna === "cliente_id" ? "imovel_id" : "cliente_id";
  return new Set(
    (data ?? []).filter((r: any) => r.estado === "oculto").map((r: any) => r[outra] as string)
  );
}

export async function imoveisCompativeis(banco: Banco, cliente: Cliente) {
  const [imoveis, ocultos] = await Promise.all([
    lerImoveis(banco),
    idsOcultos(banco, "cliente_id", cliente.id),
  ]);
  return sugerirImoveis(cliente, imoveis, ocultos);
}

export async function clientesCompativeis(banco: Banco, imovel: Imovel) {
  const [clientes, ocultos] = await Promise.all([
    lerClientes(banco),
    idsOcultos(banco, "imovel_id", imovel.id),
  ]);
  return sugerirClientes(imovel, clientes, ocultos);
}

export { lerClientes, lerImoveis };
