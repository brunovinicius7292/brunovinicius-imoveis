"use client";

import { useRef, useState } from "react";
import { CartaoCliente, ClienteResumo } from "@/components/corretor/Cartoes";
import { campo, chip } from "@/components/corretor/estilos";
import { useAtalhoBusca } from "@/components/corretor/teclado";
import { clienteCorrespondeBusca } from "@/lib/corretor/busca";

export default function ListaClientes({ clientes }: { clientes: ClienteResumo[] }) {
  const [q, setQ] = useState("");
  const [ordem, setOrdem] = useState<"recentes" | "nome">("recentes");
  const busca = useRef<HTMLInputElement>(null);
  useAtalhoBusca(busca);

  // A lista já chega do mais recente para o mais antigo.
  const filtrados = clientes.filter((c) => clienteCorrespondeBusca(c, q));
  if (ordem === "nome") filtrados.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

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
      <div className="flex gap-2">
        <button type="button" onClick={() => setOrdem("recentes")} className={chip(ordem === "recentes")}>
          Mais recentes
        </button>
        <button type="button" onClick={() => setOrdem("nome")} className={chip(ordem === "nome")}>
          Nome (A–Z)
        </button>
      </div>
      <p className="text-sm text-navy-400">{filtrados.length} cliente(s)</p>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
        {filtrados.map((cliente) => (
          <CartaoCliente key={cliente.id} cliente={cliente} />
        ))}
      </div>
    </div>
  );
}
