"use client";

// Busca de clientes. Filtros iguais aos da lista do admin (finalidade,
// momento comercial, temperatura, pagamento e interesse): no celular ficam
// atrás do botão "Filtros"; em telas largas, sempre à vista.
import { useMemo, useRef, useState } from "react";
import { CartaoCliente } from "@/components/corretor/Cartoes";
import type { ClienteDaLista } from "@/components/corretor/resumos";
import { botaoClaro, campo, chip } from "@/components/corretor/estilos";
import { useAtalhoBusca } from "@/components/corretor/teclado";
import { Campo } from "@/components/ui/CampoFormulario";
import { clienteCorrespondeBusca } from "@/lib/corretor/busca";
import {
  contarFiltrosCliente,
  filtrarClientes,
  FiltrosCliente,
  opcoesDeInteresse,
} from "@/lib/corretor/filtros-clientes";
import {
  ROTULOS_FINALIDADE_CLIENTE,
  ROTULOS_MOMENTO,
  ROTULOS_PAGAMENTO,
  ROTULOS_TEMPERATURA,
} from "@/lib/utils/cliente";

export default function ListaClientes({ clientes }: { clientes: ClienteDaLista[] }) {
  const [q, setQ] = useState("");
  const [ordem, setOrdem] = useState<"recentes" | "nome">("recentes");
  const [filtros, setFiltros] = useState<FiltrosCliente>({});
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const busca = useRef<HTMLInputElement>(null);
  useAtalhoBusca(busca);
  const interesses = useMemo(() => opcoesDeInteresse(clientes), [clientes]);
  const ativos = contarFiltrosCliente(filtros);

  // A lista já chega do mais recente para o mais antigo.
  const filtrados = filtrarClientes(clientes, filtros).filter((c) => clienteCorrespondeBusca(c, q));
  if (ordem === "nome") filtrados.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const escolha = <K extends keyof FiltrosCliente>(
    chave: K,
    rotulo: string,
    vazio: string,
    opcoes: [string, string][]
  ) => (
    <Campo label={rotulo}>
      <select
        value={filtros[chave] ?? ""}
        onChange={(e) => setFiltros((atual) => ({ ...atual, [chave]: e.target.value || undefined }))}
        className={campo}
      >
        <option value="">{vazio}</option>
        {opcoes.map(([valor, texto]) => (
          <option key={valor} value={valor}>
            {texto}
          </option>
        ))}
      </select>
    </Campo>
  );

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={busca}
        autoFocus
        aria-keyshortcuts="/"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Nome ou WhatsApp"
        aria-label="Buscar cliente por nome ou WhatsApp"
        className={campo}
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setOrdem("recentes")} className={chip(ordem === "recentes")}>
          Mais recentes
        </button>
        <button type="button" onClick={() => setOrdem("nome")} className={chip(ordem === "nome")}>
          Nome (A–Z)
        </button>
        <button
          type="button"
          aria-expanded={filtrosAbertos}
          onClick={() => setFiltrosAbertos((v) => !v)}
          className={`${chip(ativos > 0)} lg:hidden`}
        >
          {ativos ? `Filtros (${ativos})` : "Filtros"}
        </button>
      </div>

      <section
        aria-label="Filtros de clientes"
        className={`${filtrosAbertos ? "grid" : "hidden"} grid-cols-2 gap-2 lg:grid lg:grid-cols-5 lg:gap-3`}
      >
        {escolha("finalidade", "Finalidade", "Venda e aluguel", Object.entries(ROTULOS_FINALIDADE_CLIENTE))}
        {escolha("momento", "Momento", "Todos", Object.entries(ROTULOS_MOMENTO))}
        {escolha("temperatura", "Temperatura", "Todas", Object.entries(ROTULOS_TEMPERATURA))}
        {escolha("formaPagamento", "Pagamento", "Todos", Object.entries(ROTULOS_PAGAMENTO))}
        {escolha("interesse", "Interesse", "Todos os tipos", interesses.map((o) => [o.chave, o.rotulo]))}
        {ativos > 0 && (
          <button
            type="button"
            onClick={() => setFiltros({})}
            className={`${botaoClaro} col-span-2 lg:col-span-5 lg:!w-auto lg:justify-self-start`}
          >
            Limpar filtros
          </button>
        )}
      </section>

      <p role="status" className="text-sm text-navy-400">
        {filtrados.length} cliente(s)
      </p>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
        {filtrados.map((cliente) => (
          <CartaoCliente key={cliente.id} cliente={cliente} />
        ))}
      </div>
    </div>
  );
}
