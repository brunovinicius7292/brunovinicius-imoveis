"use client";

// Painel "Enviar seleção": copiar o link, compartilhar com qualquer pessoa ou
// enviar para um cliente cadastrado. O link é pedido assim que o painel abre:
// no iPhone, copiar e compartilhar só funcionam direto no toque, sem esperar o
// servidor no meio.
import { useEffect, useState } from "react";
import { botao, botaoClaro, campo } from "@/components/corretor/estilos";
import { useEscFecha } from "@/components/corretor/teclado";
import { listarClientesParaEnvio } from "@/app/corretor/actions";
import { clienteCorrespondeBusca } from "@/lib/corretor/busca";
import {
  linkEnvio,
  linkWhatsappSemDestinatario,
  mensagemCompartilhamento,
  mensagemSelecao,
  whatsappValido,
} from "@/lib/corretor/mensagens";
import { formatarWhatsapp } from "@/lib/utils/whatsapp";

export interface ClienteDestino {
  id: string;
  nome: string;
  whatsapp: string;
}

export type LinkDaSelecao =
  | { ok: true; url: string; quantidade: number; foraDaLista: number }
  | { ok: false; erro: string };

type Etapa =
  | { nome: "opcoes" }
  | { nome: "escolher"; clientes: ClienteDestino[] | null; erro?: string }
  | { nome: "cliente"; cliente: ClienteDestino };

export default function PainelEnvio({
  pedirLink,
  clienteDaTela,
  aoLimpar,
  aoFechar,
}: {
  pedirLink: () => Promise<LinkDaSelecao>; // reaproveita o link da mesma seleção
  clienteDaTela: ClienteDestino | null;
  aoLimpar: () => void;
  aoFechar: () => void;
}) {
  const [link, setLink] = useState<LinkDaSelecao | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [etapa, setEtapa] = useState<Etapa>({ nome: "opcoes" });
  const [q, setQ] = useState("");
  const [copia, setCopia] = useState<"copiado" | "falhou" | null>(null);
  const [semCompartilhar, setSemCompartilhar] = useState(
    () => typeof navigator.share !== "function"
  );
  const [perguntarLimpar, setPerguntarLimpar] = useState(false);

  useEffect(() => {
    let ativo = true;
    setLink(null);
    pedirLink().then((resultado) => ativo && setLink(resultado));
    return () => {
      ativo = false;
    };
  }, [pedirLink, tentativa]);

  const pronto = link?.ok ? link : null;
  const mensagem = pronto ? mensagemCompartilhamento(pronto.quantidade, pronto.url) : "";
  const enviado = () => setPerguntarLimpar(true);

  // writeText e share são chamados direto no toque (exigência do Safari).
  async function copiar(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopia("copiado");
      enviado();
    } catch {
      setCopia("falhou");
    }
  }

  async function compartilhar() {
    try {
      await navigator.share({ text: mensagem });
      enviado();
    } catch (erro) {
      // Fechar o menu sem escolher não é falha; o resto cai no WhatsApp.
      if ((erro as Error).name !== "AbortError") setSemCompartilhar(true);
    }
  }

  async function escolherCliente() {
    if (clienteDaTela && whatsappValido(clienteDaTela.whatsapp)) {
      setEtapa({ nome: "cliente", cliente: clienteDaTela });
      return;
    }
    setEtapa({ nome: "escolher", clientes: null });
    try {
      const clientes = await listarClientesParaEnvio();
      // Se o corretor já tocou em "Voltar", não reabre a lista.
      setEtapa((atual) => (atual.nome === "escolher" ? { nome: "escolher", clientes } : atual));
    } catch {
      setEtapa((atual) =>
        atual.nome === "escolher"
          ? { nome: "escolher", clientes: [], erro: "Não foi possível carregar os clientes." }
          : atual
      );
    }
  }

  function voltar() {
    if (etapa.nome === "opcoes") return aoFechar();
    setEtapa({ nome: "opcoes" });
    setQ("");
  }
  useEscFecha(voltar);

  return (
    <div role="dialog" aria-modal="true" aria-label="Enviar seleção" className="fixed inset-0 z-30 flex flex-col overflow-y-auto bg-neutral-50 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
        {etapa.nome === "opcoes" && (
          <>
            <h2 className="font-display text-xl font-semibold">Enviar seleção</h2>
            <button type="button" disabled={!pronto} onClick={() => copiar(pronto!.url)} className={botao}>
              Copiar link
            </button>
            {pronto && semCompartilhar ? (
              <a href={linkWhatsappSemDestinatario(mensagem)} target="_blank" rel="noopener noreferrer" onClick={enviado} className={botaoClaro}>
                Compartilhar
              </a>
            ) : (
              <button type="button" disabled={!pronto} onClick={compartilhar} className={`${botaoClaro} disabled:opacity-60`}>
                Compartilhar
              </button>
            )}
            <button type="button" onClick={escolherCliente} className={botaoClaro}>
              Enviar para cliente cadastrado
            </button>
          </>
        )}

        {etapa.nome === "escolher" && (
          <>
            <h2 className="font-display text-xl font-semibold">Enviar para qual cliente?</h2>
            <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome ou WhatsApp" aria-label="Buscar cliente por nome ou WhatsApp" className={campo} />
            {etapa.clientes === null && <p className="text-navy-400">Carregando...</p>}
            {etapa.erro && <p role="alert" className="text-red-600">{etapa.erro}</p>}
            {etapa.clientes
              ?.filter((c) => clienteCorrespondeBusca(c, q))
              .slice(0, 30)
              .map((c) => (
                <button key={c.id} type="button" disabled={!whatsappValido(c.whatsapp)} onClick={() => setEtapa({ nome: "cliente", cliente: c })} className="rounded-2xl border border-navy-100 bg-white p-4 text-left disabled:opacity-50">
                  <span className="block font-semibold">{c.nome}</span>
                  <span className="block text-sm text-navy-600">
                    {whatsappValido(c.whatsapp) ? formatarWhatsapp(c.whatsapp) : "WhatsApp inválido ou ausente"}
                  </span>
                </button>
              ))}
          </>
        )}

        {etapa.nome === "cliente" && (
          <>
            <h2 className="font-display text-xl font-semibold">Enviar para {etapa.cliente.nome}</h2>
            {/* Link tocado pelo usuário: o Safari bloqueia abrir sozinho. */}
            {pronto && (
              <a href={linkEnvio(etapa.cliente.whatsapp, mensagemSelecao(etapa.cliente.nome, pronto.quantidade, pronto.url))!} target="_blank" rel="noopener noreferrer" onClick={enviado} className={botao}>
                Abrir WhatsApp
              </a>
            )}
          </>
        )}

        {link === null && <p role="status">Gerando o link...</p>}
        {link && !link.ok && (
          <>
            <p role="alert" className="text-red-600">{link.erro}</p>
            <button type="button" onClick={() => setTentativa((n) => n + 1)} className={botaoClaro}>
              Tentar de novo
            </button>
          </>
        )}

        {pronto && etapa.nome !== "escolher" && (
          <>
            {pronto.foraDaLista > 0 && (
              <p className="text-sm text-amber-700">
                {pronto.foraDaLista} imóvel(is) não publicado(s) ficaram de fora.
              </p>
            )}
            {copia === "copiado" && (
              <p role="status" className="rounded-xl bg-green-50 p-3 text-center font-semibold text-green-800">
                ✓ Link copiado
              </p>
            )}
            {copia === "falhou" && (
              <p role="alert" className="text-sm text-red-600">
                Não foi possível copiar automaticamente. Segure o dedo no link abaixo e copie.
              </p>
            )}
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-navy-700">Link da seleção</span>
              <input
                readOnly
                value={pronto.url}
                onFocus={(e) => e.currentTarget.setSelectionRange(0, pronto.url.length)}
                onCopy={enviado}
                className={campo}
              />
            </label>
          </>
        )}

        {perguntarLimpar && (
          <div className="flex flex-col gap-2 rounded-2xl border border-navy-100 bg-white p-4">
            <p className="font-semibold">Limpar a seleção?</p>
            <button type="button" onClick={aoLimpar} className={botaoClaro}>
              Sim, limpar
            </button>
            <button type="button" onClick={aoFechar} className={botaoClaro}>
              Não, manter
            </button>
          </div>
        )}

        <button type="button" onClick={voltar} className={botaoClaro}>
          Voltar
        </button>
      </div>
    </div>
  );
}
