"use client";

// Barra fixa da seleção e o envio para um cliente. A seleção guarda só ids de
// imóveis; os dados de cliente ficam apenas na memória enquanto a tela existe.
import { createContext, useContext, useEffect, useState } from "react";
import { useSelecao } from "@/components/public/SelecaoProvider";
import { botao, botaoClaro, campo } from "@/components/corretor/estilos";
import { criarLinkSelecao, listarClientesParaEnvio } from "@/app/corretor/actions";
import { clienteCorrespondeBusca } from "@/lib/corretor/busca";
import { linkEnvio, mensagemSelecao, whatsappValido } from "@/lib/corretor/mensagens";
import { formatarWhatsapp } from "@/lib/utils/whatsapp";

export interface ClienteDestino {
  id: string;
  nome: string;
  whatsapp: string;
}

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

type Etapa =
  | { nome: "fechado" }
  | { nome: "escolher"; clientes: ClienteDestino[] | null }
  | { nome: "gerando"; cliente: ClienteDestino }
  | { nome: "pronto"; cliente: ClienteDestino; href: string; foraDaLista: number; aberto: boolean }
  | { nome: "erro"; mensagem: string };

export default function BarraSelecao() {
  const { selecionados, limparSelecao } = useSelecao();
  const { cliente: clienteDaTela } = useContext(ClienteDaTela);
  const [etapa, setEtapa] = useState<Etapa>({ nome: "fechado" });
  const [q, setQ] = useState("");

  const total = selecionados.length;
  if (total === 0) return null;

  const fechar = () => {
    setEtapa({ nome: "fechado" });
    setQ("");
  };

  async function gerar(cliente: ClienteDestino) {
    setEtapa({ nome: "gerando", cliente });
    try {
      const resultado = await criarLinkSelecao(selecionados);
      if (!resultado.ok) {
        setEtapa({ nome: "erro", mensagem: resultado.erro });
        return;
      }
      const mensagem = mensagemSelecao(cliente.nome, resultado.quantidade, resultado.url);
      setEtapa({
        nome: "pronto",
        cliente,
        href: linkEnvio(cliente.whatsapp, mensagem)!,
        foraDaLista: total - resultado.quantidade,
        aberto: false,
      });
    } catch {
      setEtapa({ nome: "erro", mensagem: "Sem conexão. Tente de novo." });
    }
  }

  async function enviar() {
    if (clienteDaTela && whatsappValido(clienteDaTela.whatsapp)) {
      gerar(clienteDaTela);
      return;
    }
    setEtapa({ nome: "escolher", clientes: null });
    try {
      setEtapa({ nome: "escolher", clientes: await listarClientesParaEnvio() });
    } catch {
      setEtapa({ nome: "erro", mensagem: "Não foi possível carregar os clientes." });
    }
  }

  function limpar() {
    if (!window.confirm("Limpar a seleção?")) return;
    limparSelecao();
    fechar();
  }

  return (
    <>
      {/* reserva espaço para a barra não cobrir o fim da página */}
      <div aria-hidden className="h-40" />

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-navy-200 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(7,20,41,0.12)]">
        <div className="mx-auto flex max-w-xl flex-col gap-2">
          <p className="text-center text-base font-semibold">
            {total} {total === 1 ? "selecionado" : "selecionados"}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={limpar} className={botaoClaro}>
              Limpar seleção
            </button>
            <button type="button" onClick={enviar} className={botao}>
              Enviar seleção
            </button>
          </div>
        </div>
      </div>

      {etapa.nome !== "fechado" && (
        <div role="dialog" aria-modal="true" aria-label="Enviar seleção" className="fixed inset-0 z-30 flex flex-col overflow-y-auto bg-neutral-50 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
          <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
            {etapa.nome === "escolher" && (
              <>
                <h2 className="font-display text-xl font-semibold">Enviar para qual cliente?</h2>
                <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome ou WhatsApp" aria-label="Buscar cliente por nome ou WhatsApp" className={campo} />
                {etapa.clientes === null && <p className="text-navy-400">Carregando...</p>}
                {etapa.clientes
                  ?.filter((c) => clienteCorrespondeBusca(c, q))
                  .slice(0, 30)
                  .map((c) => (
                    <button key={c.id} type="button" disabled={!whatsappValido(c.whatsapp)} onClick={() => gerar(c)} className="rounded-2xl border border-navy-100 bg-white p-4 text-left disabled:opacity-50">
                      <span className="block font-semibold">{c.nome}</span>
                      <span className="block text-sm text-navy-600">
                        {whatsappValido(c.whatsapp) ? formatarWhatsapp(c.whatsapp) : "WhatsApp inválido ou ausente"}
                      </span>
                    </button>
                  ))}
              </>
            )}

            {etapa.nome === "gerando" && <p role="status">Gerando o link para {etapa.cliente.nome}...</p>}
            {etapa.nome === "erro" && <p role="alert" className="text-red-600">{etapa.mensagem}</p>}

            {etapa.nome === "pronto" && (
              <>
                <h2 className="font-display text-xl font-semibold">Link pronto para {etapa.cliente.nome}</h2>
                {etapa.foraDaLista > 0 && (
                  <p className="text-sm text-amber-700">
                    {etapa.foraDaLista} imóvel(is) não publicado(s) ficaram de fora.
                  </p>
                )}
                {/* Link tocado pelo usuário: o Safari bloqueia abrir sozinho. */}
                <a href={etapa.href} target="_blank" rel="noopener noreferrer" onClick={() => setEtapa({ ...etapa, aberto: true })} className={botao}>
                  Abrir WhatsApp
                </a>
                {etapa.aberto && (
                  <div className="flex flex-col gap-2 rounded-2xl border border-navy-100 bg-white p-4">
                    <p className="font-semibold">Depois de enviar: limpar a seleção?</p>
                    <button type="button" onClick={() => { limparSelecao(); fechar(); }} className={botaoClaro}>
                      Sim, limpar
                    </button>
                    <button type="button" onClick={fechar} className={botaoClaro}>
                      Não, manter
                    </button>
                  </div>
                )}
              </>
            )}

            <button type="button" onClick={fechar} className={botaoClaro}>
              Voltar
            </button>
          </div>
        </div>
      )}
    </>
  );
}
