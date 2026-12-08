"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const CHAVE_ARMAZENAMENTO = "bruno-vinicius-imoveis:minha-selecao";

interface SelecaoContextValor {
  selecionados: string[];
  estaSelecionado: (id: string) => boolean;
  alternarSelecao: (id: string) => void;
  removerDaSelecao: (id: string) => void;
  limparSelecao: () => void;
}

const SelecaoContext = createContext<SelecaoContextValor | null>(null);

function lerDoLocalStorage(chave: string): string[] {
  try {
    const bruto = window.localStorage.getItem(chave);
    const valores = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(valores)
      ? valores.filter((valor): valor is string => typeof valor === "string")
      : [];
  } catch {
    return [];
  }
}

// `chave`: a área do corretor usa uma lista separada da "Minha seleção" do
// site. Em ambos os casos só os ids dos imóveis são guardados.
export function SelecaoProvider({
  children,
  chave = CHAVE_ARMAZENAMENTO,
}: {
  children: React.ReactNode;
  chave?: string;
}) {
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [carregado, setCarregado] = useState(false);

  // localStorage não existe no servidor — só lê depois de montar no cliente,
  // para o primeiro render do cliente bater com o HTML vindo do SSR.
  useEffect(() => {
    setSelecionados(lerDoLocalStorage(chave));
    setCarregado(true);
  }, [chave]);

  // Só persiste depois da leitura inicial, senão sobrescreveria o
  // localStorage com [] antes de carregar o que já estava salvo.
  useEffect(() => {
    if (!carregado) return;
    window.localStorage.setItem(chave, JSON.stringify(selecionados));
  }, [selecionados, carregado, chave]);

  const estaSelecionado = useCallback(
    (id: string) => selecionados.includes(id),
    [selecionados]
  );

  const alternarSelecao = useCallback((id: string) => {
    setSelecionados((atual) =>
      atual.includes(id) ? atual.filter((valor) => valor !== id) : [...atual, id]
    );
  }, []);

  const removerDaSelecao = useCallback((id: string) => {
    setSelecionados((atual) => atual.filter((valor) => valor !== id));
  }, []);

  // Zera a seleção de trabalho local (localStorage), como removerDaSelecao
  // acima — só que para todos os itens de uma vez. Não tem relação nenhuma
  // com seleções já compartilhadas/salvas no banco (essas vivem em outro
  // lugar, independentes desta lista local).
  const limparSelecao = useCallback(() => {
    setSelecionados([]);
  }, []);

  const valor = useMemo<SelecaoContextValor>(
    () => ({
      selecionados,
      estaSelecionado,
      alternarSelecao,
      removerDaSelecao,
      limparSelecao,
    }),
    [selecionados, estaSelecionado, alternarSelecao, removerDaSelecao, limparSelecao]
  );

  return (
    <SelecaoContext.Provider value={valor}>{children}</SelecaoContext.Provider>
  );
}

export function useSelecao(): SelecaoContextValor {
  const contexto = useContext(SelecaoContext);
  if (!contexto) {
    throw new Error("useSelecao deve ser usado dentro de SelecaoProvider");
  }
  return contexto;
}
