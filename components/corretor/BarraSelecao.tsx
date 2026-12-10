"use client";

// Barra fixa da seleção. A seleção guarda só ids de imóveis; os dados de
// cliente ficam apenas na memória enquanto a tela existe e nunca vão para o
// servidor que cria o link.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useSelecao } from "@/components/public/SelecaoProvider";
import PainelEnvio, { ClienteDestino, LinkDaSelecao } from "@/components/corretor/PainelEnvio";
import { botao, botaoClaro } from "@/components/corretor/estilos";
import { criarLinkSelecao } from "@/app/corretor/actions";

export type { ClienteDestino };

// A ficha do cliente informa quem é, para o envio já sair preenchido.
const ClienteDaTela = createContext<{
  cliente: ClienteDestino | null;
  definir: (c: ClienteDestino | null) => void;
}>({ cliente: null, definir: () => {} });

export function ClienteDaTelaProvider({ children }: { children: React.ReactNode }) {
  const [cliente, definir] = useState<ClienteDestino | null>(null);
  return <ClienteDaTela.Provider value={{ cliente, definir }}>{children}</ClienteDaTela.Provider>;
}

export function UsarClienteNoEnvio({ id, nome, whatsapp }: ClienteDestino) {
  const { definir } = useContext(ClienteDaTela);
  useEffect(() => {
    definir({ id, nome, whatsapp });
    return () => definir(null);
  }, [definir, id, nome, whatsapp]);
  return null;
}

export default function BarraSelecao() {
  const { selecionados, limparSelecao } = useSelecao();
  const { cliente: clienteDaTela } = useContext(ClienteDaTela);
  const [aberto, setAberto] = useState(false);
  // Telas de edição têm botões próprios no rodapé.
  const editando = /\/(editar|fotos)$/.test(usePathname() ?? "");
  // Um link por seleção: o pedido fica guardado enquanto os ids forem os mesmos.
  const guardado = useRef<{
    chave: string;
    pedido: Promise<LinkDaSelecao>;
    incompleto?: boolean;
  } | null>(null);

  const pedirLink = useCallback(() => {
    const chave = [...selecionados].sort().join();
    if (guardado.current?.chave === chave) return guardado.current.pedido;

    const pedido: Promise<LinkDaSelecao> = criarLinkSelecao(selecionados)
      .then((resultado): LinkDaSelecao =>
        resultado.ok
          ? { ...resultado, foraDaLista: selecionados.length - resultado.quantidade }
          : resultado
      )
      .catch((): LinkDaSelecao => ({ ok: false, erro: "Sem conexão. Tente de novo." }))
      .then((resultado) => {
        const atual = guardado.current;
        if (atual?.pedido === pedido) {
          // Falha não fica guardada, para a próxima tentativa pedir de novo.
          if (!resultado.ok) guardado.current = null;
          else atual.incompleto = resultado.foraDaLista > 0;
        }
        return resultado;
      });
    guardado.current = { chave, pedido };
    return pedido;
  }, [selecionados]);

  const total = selecionados.length;
  if (total === 0 || editando) return null;

  function fechar() {
    // Algum imóvel ficou de fora: da próxima vez confere a publicação de novo.
    if (guardado.current?.incompleto) guardado.current = null;
    setAberto(false);
  }

  function limpar() {
    limparSelecao();
    fechar();
  }

  return (
    <>
      {/* reserva espaço para a barra não cobrir o fim da página */}
      <div aria-hidden className="h-40" />

      <div className="fixed inset-x-0 bottom-0 z-20 border-t lg:left-60 border-navy-200 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(7,20,41,0.12)]">
        <div className="mx-auto flex max-w-xl flex-col gap-2">
          <p className="text-center text-base font-semibold">
            {total} {total === 1 ? "selecionado" : "selecionados"}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => window.confirm("Limpar a seleção?") && limpar()} className={botaoClaro}>
              Limpar seleção
            </button>
            <button type="button" onClick={() => setAberto(true)} className={botao}>
              Enviar seleção
            </button>
          </div>
        </div>
      </div>

      {aberto && (
        <PainelEnvio
          pedirLink={pedirLink}
          clienteDaTela={clienteDaTela}
          aoLimpar={limpar}
          aoFechar={fechar}
        />
      )}
    </>
  );
}
