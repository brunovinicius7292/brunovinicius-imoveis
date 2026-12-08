// Avisa antes de sair de uma tela com alterações não salvas. Cobre recarregar e
// fechar, toque em links e o "voltar" (botão do app ou gesto do celular).
import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

export const PERGUNTA_SAIR = "Há alterações não salvas. Sair mesmo assim?";

// Tela de onde se abriu a edição, para voltar a ela sem empilhar no histórico.
let origem: string | null = null;
export function marcarOrigem(caminho: string | null) {
  origem = caminho;
}

export function useAvisoSaida(sujo: boolean) {
  const router = useRouter();
  const sujoRef = useRef(sujo);
  const saindo = useRef(false);
  // Entrada repetida no histórico: o primeiro "voltar" cai nela mesma e dá
  // tempo de perguntar.
  const sentinela = useRef(false);
  sujoRef.current = sujo && !saindo.current;

  useEffect(() => {
    if (!sujoRef.current || sentinela.current) return;
    window.history.pushState(window.history.state, "");
    sentinela.current = true;
  }, [sujo]);

  useEffect(() => {
    const aoDescarregar = (evento: BeforeUnloadEvent) => {
      if (!sujoRef.current) return;
      evento.preventDefault();
      evento.returnValue = "";
    };
    const aoClicar = (evento: MouseEvent) => {
      const link = (evento.target as Element).closest?.("a[href]");
      if (!link || link.getAttribute("target") === "_blank" || !sujoRef.current) return;
      if (window.confirm(PERGUNTA_SAIR)) {
        sujoRef.current = false;
        return;
      }
      evento.preventDefault();
      evento.stopPropagation();
    };
    const aoVoltar = () => {
      if (!sentinela.current) return;
      if (sujoRef.current && !window.confirm(PERGUNTA_SAIR)) {
        window.history.pushState(window.history.state, "");
        return;
      }
      sentinela.current = false;
      sujoRef.current = false;
      window.history.back();
    };

    window.addEventListener("beforeunload", aoDescarregar);
    window.addEventListener("popstate", aoVoltar);
    document.addEventListener("click", aoClicar, true);
    return () => {
      window.removeEventListener("beforeunload", aoDescarregar);
      window.removeEventListener("popstate", aoVoltar);
      document.removeEventListener("click", aoClicar, true);
    };
  }, []);

  // Depois de salvar: vai para `destino` sem perguntar nada.
  return useCallback(
    (destino: string) => {
      saindo.current = true;
      sujoRef.current = false;
      const temOrigem = origem === destino;
      const passos = Number(sentinela.current) + Number(temOrigem);
      sentinela.current = false;
      origem = null;
      if (!passos) return router.replace(destino);
      window.addEventListener(
        "popstate",
        () => (temOrigem ? router.refresh() : router.replace(destino)),
        { once: true }
      );
      window.history.go(-passos);
    },
    [router]
  );
}
