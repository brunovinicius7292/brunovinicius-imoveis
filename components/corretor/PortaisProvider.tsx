"use client";

// Seleção atual dos portais, compartilhada por todos os botões "Anunciar nos
// portais" da tela: o contador "X de 40" é o mesmo em todo lugar e muda junto.
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { definirAnunciarPortais, ResultadoPortais } from "@/app/corretor/portais-actions";

interface ContextoPortais {
  disponivel: boolean; // false: migração do banco ainda não aplicada
  selecionados: Set<string>;
  total: number;
  alternar: (id: string, ligar: boolean) => Promise<ResultadoPortais>;
}

const Contexto = createContext<ContextoPortais | null>(null);

export function PortaisProvider({
  selecionados,
  children,
}: {
  selecionados: string[] | null; // null: migração ainda não aplicada
  children: ReactNode;
}) {
  const router = useRouter();
  const [ids, setIds] = useState(() => new Set(selecionados ?? []));
  const chave = (selecionados ?? []).slice().sort().join();
  // A lista vinda do servidor manda (outra aba ou aparelho pode ter mudado).
  useEffect(() => setIds(new Set(chave ? chave.split(",") : [])), [chave]);

  const alternar = useCallback(
    async (id: string, ligar: boolean) => {
      const resultado = await definirAnunciarPortais(id, ligar).catch(
        (): ResultadoPortais => ({ ok: false, erro: "Sem conexão. Tente de novo." })
      );
      if (resultado.selecionados) setIds(new Set(resultado.selecionados));
      if (resultado.ok) router.refresh();
      return resultado;
    },
    [router]
  );

  const valor = useMemo(
    () => ({ disponivel: selecionados !== null, selecionados: ids, total: ids.size, alternar }),
    [selecionados, ids, alternar]
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

// null fora do provedor (ex.: componente usado fora da área do corretor).
export function usePortais(): ContextoPortais | null {
  return useContext(Contexto);
}
