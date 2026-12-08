"use client";

import { useState } from "react";
import { botaoClaro } from "@/components/corretor/estilos";

export default function BotaoCopiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [aviso, setAviso] = useState<string | null>(null);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setAviso("Copiado!");
    } catch {
      window.prompt("Copie manualmente:", texto);
      return;
    }
    setTimeout(() => setAviso(null), 2000);
  }

  return (
    <button type="button" onClick={copiar} className={botaoClaro}>
      {aviso ?? rotulo}
    </button>
  );
}
