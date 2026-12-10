"use client";

// Verdadeiro em telas a partir de 1024 px (o "lg" do Tailwind). Decide pela
// largura da janela, não pelo aparelho. No servidor e antes de montar é falso:
// o espaço do que depende disto deve ser reservado pelo CSS (classes lg:).
import { useEffect, useState } from "react";

export const CONSULTA_TELA_LARGA = "(min-width: 1024px)";

export function useTelaLarga(): boolean {
  const [larga, setLarga] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const consulta = window.matchMedia(CONSULTA_TELA_LARGA);
    const atualizar = () => setLarga(consulta.matches);
    atualizar();
    consulta.addEventListener("change", atualizar);
    return () => consulta.removeEventListener("change", atualizar);
  }, []);
  return larga;
}
