"use client";

// Atalhos de teclado do app no computador. No celular não há teclado físico,
// então nada muda por lá.
import { RefObject, useEffect, useRef } from "react";

// Campo onde a pessoa está digitando: atalhos de uma tecla não podem roubar
// a letra digitada.
export function ehCampoDeTexto(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) return false;
  return alvo.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(alvo.tagName);
}

// "/" leva o cursor para a busca da tela.
export function useAtalhoBusca(ref: RefObject<HTMLInputElement>, ativo = true) {
  useEffect(() => {
    if (!ativo) return;
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key !== "/" || evento.ctrlKey || evento.metaKey || evento.altKey) return;
      if (ehCampoDeTexto(evento.target) || !ref.current) return;
      evento.preventDefault();
      ref.current.focus();
      ref.current.select();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [ref, ativo]);
}

// Esc fecha o painel aberto.
export function useEscFecha(aoFechar: () => void, ativo = true) {
  const atual = useRef(aoFechar);
  atual.current = aoFechar;
  useEffect(() => {
    if (!ativo) return;
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key !== "Escape" || evento.defaultPrevented) return;
      evento.preventDefault();
      atual.current();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [ativo]);
}
