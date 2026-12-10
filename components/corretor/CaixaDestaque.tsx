"use client";

// Caixinha "Destaque" da tela Portais: até 5 imóveis selecionados vão no feed
// com o PublicationType de destaque do plano. O limite e a regra de "só
// imóvel selecionado" também são conferidos no servidor.
import { useState } from "react";
import { usePortais } from "@/components/corretor/PortaisProvider";
import {
  LIMITE_DESTAQUES_PORTAIS,
  MENSAGEM_LIMITE_DESTAQUES,
  textoContadorDestaques,
} from "@/lib/portais/limite";

export function ContadorDestaques() {
  const portais = usePortais();
  if (!portais?.disponivel) return null;
  if (!portais.destaqueDisponivel) {
    return (
      <p className="text-sm text-amber-700">
        Destaque: aplique a migração 20261210120000_imoveis_destaque_portais.sql no Supabase para poder marcar
        destaques.
      </p>
    );
  }
  const total = portais.destaques.size;
  return (
    <p className="text-sm text-navy-600">
      Destaques: <span className="font-semibold text-navy-900">{textoContadorDestaques(total)}</span>
      {total >= LIMITE_DESTAQUES_PORTAIS && " (limite atingido: tire um destaque para marcar outro)"}.
    </p>
  );
}

export default function CaixaDestaque({ id }: { id: string }) {
  const portais = usePortais();
  const [salvando, setSalvando] = useState(false);
  const [retorno, setRetorno] = useState<{ ok: boolean; texto: string } | null>(null);

  if (!portais?.disponivel || !portais.destaqueDisponivel) return null;
  const { selecionados, destaques, alternarDestaque } = portais;

  const selecionado = selecionados.has(id);
  const marcado = selecionado && destaques.has(id);
  const contador = textoContadorDestaques(destaques.size);

  async function mudar() {
    if (!selecionado) return;
    // Nunca o 6º: avisa sem chamar o servidor (que confere de novo).
    if (!marcado && destaques.size >= LIMITE_DESTAQUES_PORTAIS) {
      setRetorno({ ok: false, texto: MENSAGEM_LIMITE_DESTAQUES });
      return;
    }
    setSalvando(true);
    setRetorno(null);
    const resultado = await alternarDestaque(id, !marcado);
    setSalvando(false);
    setRetorno(resultado.ok ? { ok: true, texto: resultado.mensagem } : { ok: false, texto: resultado.erro });
  }

  return (
    <div className="flex flex-col gap-1">
      <label
        className={`flex items-center gap-2 text-base ${selecionado ? "cursor-pointer text-navy-900" : "text-navy-400"}`}
      >
        <input
          type="checkbox"
          className="h-5 w-5 accent-navy-800"
          checked={marcado}
          onChange={mudar}
          disabled={salvando || !selecionado}
        />
        <span>
          {salvando ? "Salvando..." : "Destaque"} <span className="text-sm text-navy-500">· {contador}</span>
        </span>
      </label>
      {!selecionado && (
        <p className="text-sm text-navy-500">Selecione para os portais para poder marcar como destaque.</p>
      )}
      {retorno && (
        <p role={retorno.ok ? "status" : "alert"} className={`text-sm ${retorno.ok ? "text-green-700" : "text-red-600"}`}>
          {retorno.texto}
        </p>
      )}
    </div>
  );
}
