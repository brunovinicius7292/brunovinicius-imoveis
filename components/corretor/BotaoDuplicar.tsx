"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { botaoClaro } from "@/components/corretor/estilos";
import { duplicar } from "@/app/corretor/actions";

export default function BotaoDuplicar({ id }: { id: string }) {
  const router = useRouter();
  const [duplicando, setDuplicando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function aoTocar() {
    if (!window.confirm("Criar uma cópia deste imóvel, com as fotos, sem publicar?")) return;
    setDuplicando(true);
    setErro(null);
    const resultado = await duplicar(id).catch(() => ({ ok: false as const, erro: "Sem conexão." }));
    setDuplicando(false);
    if (!resultado.ok) return setErro(resultado.erro);
    if (resultado.aviso) window.alert(resultado.aviso);
    router.push(`/corretor/imoveis/${resultado.id}`);
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={aoTocar} disabled={duplicando} className={botaoClaro}>
        {duplicando ? "Duplicando..." : "Duplicar imóvel"}
      </button>
      {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}
    </div>
  );
}
