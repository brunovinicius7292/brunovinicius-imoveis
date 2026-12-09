"use client";

// Liga/desliga "Anunciar nos portais" (OLX, ZAP Imóveis e Viva Real) e mostra
// o tamanho da seleção (X de 40). O limite também é conferido no servidor.
import { useState } from "react";
import Link from "next/link";
import { chip } from "@/components/corretor/estilos";
import { usePortais } from "@/components/corretor/PortaisProvider";
import { LIMITE_ANUNCIOS_PORTAIS, textoContador } from "@/lib/portais/limite";

export default function BotaoAnunciarPortais({
  id,
  publicado,
  temFoto,
  compacto = false,
}: {
  id: string;
  publicado: boolean;
  temFoto: boolean;
  compacto?: boolean; // nos cartões das listas
}) {
  const portais = usePortais();
  const [salvando, setSalvando] = useState(false);
  const [retorno, setRetorno] = useState<{ ok: boolean; texto: string } | null>(null);

  if (!portais) return null;
  const { disponivel, selecionados, total, alternar } = portais;
  if (!disponivel) {
    return compacto ? null : (
      <p className="text-sm text-amber-700">
        Portais: aplique a migração do banco (anunciar_portais) para poder selecionar.
      </p>
    );
  }

  const selecionado = selecionados.has(id);
  const contador = textoContador(total);
  const lotado = !selecionado && total >= LIMITE_ANUNCIOS_PORTAIS;
  const bloqueio = selecionado
    ? null
    : !temFoto
      ? "Sem foto, não pode ser anunciado."
      : !publicado
        ? "Publique no site para anunciar nos portais."
        : lotado
          ? `Limite de ${LIMITE_ANUNCIOS_PORTAIS} atingido: remova um imóvel em Portais.`
          : null;

  async function tocar() {
    if (bloqueio) return;
    setSalvando(true);
    setRetorno(null);
    const resultado = await alternar(id, !selecionado);
    setSalvando(false);
    setRetorno(resultado.ok ? { ok: true, texto: resultado.mensagem } : { ok: false, texto: resultado.erro });
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        aria-pressed={selecionado}
        onClick={tocar}
        disabled={salvando || !!bloqueio}
        className={`${chip(selecionado)} w-full disabled:opacity-60`}
      >
        {salvando
          ? "Salvando..."
          : selecionado
            ? `✓ Nos portais (tocar para remover) · ${contador}`
            : `Anunciar nos portais · ${contador}`}
      </button>
      {bloqueio && <p className="text-sm text-navy-500">{bloqueio}</p>}
      {retorno && (
        <p role={retorno.ok ? "status" : "alert"} className={`text-sm ${retorno.ok ? "text-green-700" : "text-red-600"}`}>
          {retorno.texto}{" "}
          {!compacto && retorno.ok && (
            <Link href="/corretor/portais" className="font-semibold underline">
              Ver Portais
            </Link>
          )}
        </p>
      )}
    </div>
  );
}
