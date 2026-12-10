// Filtros da lista de clientes do app — os mesmos critérios da lista do painel
// admin (abas de finalidade e momento comercial; temperatura, pagamento e tipo
// de interesse). Módulo puro: roda no navegador.

import type { FinalidadeCliente, FormaPagamento, MomentoComercial, Temperatura } from "@/lib/types/cliente";
import { capitalizarPalavras, chaveNormalizada } from "@/lib/utils/texto";

export interface ClienteFiltravel {
  finalidade: FinalidadeCliente;
  momento: MomentoComercial;
  temperatura: Temperatura;
  formaPagamento: FormaPagamento;
  interesseTipos: string[];
}

// Vazio = sem filtro.
export interface FiltrosCliente {
  finalidade?: FinalidadeCliente;
  momento?: MomentoComercial;
  temperatura?: Temperatura;
  formaPagamento?: FormaPagamento;
  interesse?: string; // chave normalizada do tipo
}

export function filtrarClientes<T extends ClienteFiltravel>(clientes: T[], filtros: FiltrosCliente): T[] {
  return clientes.filter(
    (c) =>
      (!filtros.finalidade || c.finalidade === filtros.finalidade) &&
      (!filtros.momento || c.momento === filtros.momento) &&
      (!filtros.temperatura || c.temperatura === filtros.temperatura) &&
      (!filtros.formaPagamento || c.formaPagamento === filtros.formaPagamento) &&
      (!filtros.interesse || c.interesseTipos.some((tipo) => chaveNormalizada(tipo) === filtros.interesse))
  );
}

export function contarFiltrosCliente(filtros: FiltrosCliente): number {
  return Object.values(filtros).filter(Boolean).length;
}

// Tipos de interesse já cadastrados, sem repetir por maiúsculas/espaços.
export function opcoesDeInteresse(clientes: ClienteFiltravel[]): { chave: string; rotulo: string }[] {
  const mapa = new Map<string, string>();
  for (const tipo of clientes.flatMap((c) => c.interesseTipos)) {
    if (!tipo?.trim()) continue;
    const chave = chaveNormalizada(tipo);
    if (!mapa.has(chave)) mapa.set(chave, capitalizarPalavras(tipo));
  }
  return [...mapa.entries()]
    .map(([chave, rotulo]) => ({ chave, rotulo }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR"));
}
