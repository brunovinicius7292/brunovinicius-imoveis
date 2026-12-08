"use client";

// Marca ou desmarca o imóvel para envio. Só publicados entram na seleção.
import { useSelecao } from "@/components/public/SelecaoProvider";
import { chip } from "@/components/corretor/estilos";

export default function BotaoSelecionar({ id, publicado }: { id: string; publicado: boolean }) {
  const { estaSelecionado, alternarSelecao } = useSelecao();
  const selecionado = estaSelecionado(id);

  // Um imóvel despublicado depois de marcado ainda pode ser desmarcado.
  if (!publicado && !selecionado) {
    return <p className="text-sm text-navy-400">Publique para poder selecionar.</p>;
  }

  return (
    <button
      type="button"
      aria-pressed={selecionado}
      onClick={() => alternarSelecao(id)}
      className={`${chip(selecionado)} w-full`}
    >
      {selecionado ? "✓ Selecionado (tocar para remover)" : "Selecionar"}
    </button>
  );
}
