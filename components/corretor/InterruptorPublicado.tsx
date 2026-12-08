"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { cartao } from "@/components/corretor/estilos";
import { definirPublicado } from "@/app/corretor/actions";

export default function InterruptorPublicado({ id, publicado }: { id: string; publicado: boolean }) {
  const router = useRouter();
  const [ligado, setLigado] = useState(publicado);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // O valor também muda pela tela de edição.
  useEffect(() => setLigado(publicado), [publicado]);

  async function alternar() {
    const novo = !ligado;
    setSalvando(true);
    setErro(null);
    const resultado = await definirPublicado(id, novo).catch(() => ({ ok: false }));
    setSalvando(false);
    if (!resultado.ok) {
      setErro("Não foi possível alterar. Tente de novo.");
      return;
    }
    setLigado(novo);
    router.refresh(); // atualiza o link e os clientes compatíveis
  }

  return (
    <div className={cartao}>
      <button
        type="button"
        role="switch"
        aria-checked={ligado}
        onClick={alternar}
        disabled={salvando}
        className="flex min-h-[44px] w-full items-center justify-between text-base font-semibold disabled:opacity-60"
      >
        {ligado ? "Publicado no site" : "Não publicado"}
        <span className={`relative h-8 w-14 rounded-full transition ${ligado ? "bg-green-600" : "bg-navy-200"}`}>
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white transition-all ${ligado ? "left-7" : "left-1"}`} />
        </span>
      </button>
      {erro && <p role="alert" className="mt-2 text-sm text-red-600">{erro}</p>}
    </div>
  );
}
