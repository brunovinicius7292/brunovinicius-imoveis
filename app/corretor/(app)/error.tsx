"use client";

import { botao } from "@/components/corretor/estilos";

export default function Erro({ reset }: { reset: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <p role="alert">Não foi possível carregar os dados. Confira a conexão.</p>
      <button type="button" onClick={reset} className={botao}>
        Tentar de novo
      </button>
    </div>
  );
}
