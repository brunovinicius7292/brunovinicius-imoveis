"use client";

// Seleção atual dos portais e destaques, compartilhada por todos os botões da
// tela: os contadores "X de 40" e "X de 5" são os mesmos em todo lugar e mudam
// juntos.
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  definirAnunciarPortais,
  definirDestaquePortais,
  ResultadoDestaque,
  ResultadoPortais,
} from "@/app/corretor/portais-actions";

interface ContextoPortais {
  disponivel: boolean; // false: migração do banco ainda não aplicada
  selecionados: Set<string>;
  total: number;
  alternar: (id: string, ligar: boolean) => Promise<ResultadoPortais>;
  destaqueDisponivel: boolean; // false: coluna destaque_portais ainda não existe
  destaques: Set<string>;
  alternarDestaque: (id: string, ligar: boolean) => Promise<ResultadoDestaque>;
}

const Contexto = createContext<ContextoPortais | null>(null);

const chaveDe = (lista: string[] | null | undefined) => (lista ?? []).slice().sort().join();
const conjunto = (chave: string) => new Set(chave ? chave.split(",") : []);

export function PortaisProvider({
  selecionados,
  destaques = null,
  children,
}: {
  selecionados: string[] | null; // null: migração ainda não aplicada
  destaques?: string[] | null; // null: migração do destaque ainda não aplicada
  children: ReactNode;
}) {
  const router = useRouter();
  const [ids, setIds] = useState(() => new Set(selecionados ?? []));
  const [idsDestaque, setIdsDestaque] = useState(() => new Set(destaques ?? []));
  const chave = chaveDe(selecionados);
  const chaveDestaques = chaveDe(destaques);
  // A lista vinda do servidor manda (outra aba ou aparelho pode ter mudado).
  useEffect(() => setIds(conjunto(chave)), [chave]);
  useEffect(() => setIdsDestaque(conjunto(chaveDestaques)), [chaveDestaques]);

  const alternar = useCallback(
    async (id: string, ligar: boolean) => {
      const resultado = await definirAnunciarPortais(id, ligar).catch(
        (): ResultadoPortais => ({ ok: false, erro: "Sem conexão. Tente de novo." })
      );
      if (resultado.selecionados) setIds(new Set(resultado.selecionados));
      // Sair da seleção também tira o destaque (o servidor já gravou assim).
      if (resultado.destaques) setIdsDestaque(new Set(resultado.destaques));
      if (resultado.ok) router.refresh();
      return resultado;
    },
    [router]
  );

  const alternarDestaque = useCallback(
    async (id: string, ligar: boolean) => {
      const resultado = await definirDestaquePortais(id, ligar).catch(
        (): ResultadoDestaque => ({ ok: false, erro: "Sem conexão. Tente de novo." })
      );
      if (resultado.destaques) setIdsDestaque(new Set(resultado.destaques));
      if (resultado.ok) router.refresh();
      return resultado;
    },
    [router]
  );

  const valor = useMemo(
    () => ({
      disponivel: selecionados !== null,
      selecionados: ids,
      total: ids.size,
      alternar,
      destaqueDisponivel: selecionados !== null && destaques !== null,
      // Só contam destaques de imóveis que continuam selecionados.
      destaques: new Set([...idsDestaque].filter((id) => ids.has(id))),
      alternarDestaque,
    }),
    [selecionados, destaques, ids, idsDestaque, alternar, alternarDestaque]
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

// null fora do provedor (ex.: componente usado fora da área do corretor).
export function usePortais(): ContextoPortais | null {
  return useContext(Contexto);
}
