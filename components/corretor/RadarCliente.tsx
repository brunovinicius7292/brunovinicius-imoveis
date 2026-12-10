"use client";

// Radar do cliente no app: sugeridos pelo perfil, adicionados à mão e
// ocultados. Favoritar, marcar como enviado, ocultar, reexibir, adicionar à
// mão e ofertar no WhatsApp gravam na hora, com as mesmas regras do admin.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CartaoImovel } from "@/components/corretor/Cartoes";
import { botaoClaro, campo } from "@/components/corretor/estilos";
import {
  adicionarAoRadar,
  definirEstadoNoRadar,
  registrarOfertaWhatsapp,
  ResultadoRadar,
} from "@/app/corretor/radar-actions";
import { descreverItem, ItemRadar, OpcaoRadar, RadarResumido } from "@/lib/corretor/radar";
import { linkEnvio, mensagemImovel } from "@/lib/corretor/mensagens";
import type { EstadoRelacao } from "@/lib/types/compatibilidade";
import { obterUrlImovel } from "@/lib/utils/site";

const pequeno = `${botaoClaro} !min-h-[44px] !text-sm disabled:opacity-40`;
const ofertar =
  "flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#25D366] bg-[#25D366]/10 px-3 text-sm font-semibold text-green-800 transition active:bg-[#25D366]/20 [@media(hover:hover)]:hover:bg-[#25D366]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400";

export default function RadarCliente({
  cliente,
  radar,
  opcoes,
}: {
  cliente: { id: string; nome: string; whatsapp: string };
  radar: RadarResumido;
  opcoes: OpcaoRadar[];
}) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [escolhido, setEscolhido] = useState("");
  const [verOcultos, setVerOcultos] = useState(false);

  async function executar(imovelId: string, acao: () => Promise<ResultadoRadar>) {
    setOcupado(imovelId);
    setErro(null);
    const resultado = await acao().catch((): ResultadoRadar => ({ ok: false, erro: "Sem conexão. Tente de novo." }));
    setOcupado(null);
    if (!resultado.ok) {
      setErro(resultado.erro);
      return false;
    }
    router.refresh();
    return true;
  }

  const mudarEstado = (imovelId: string, estado: EstadoRelacao) =>
    executar(imovelId, () => definirEstadoNoRadar(cliente.id, imovelId, estado));

  async function adicionar() {
    if (!escolhido) return;
    if (await executar(escolhido, () => adicionarAoRadar(cliente.id, escolhido))) setEscolhido("");
  }

  function Cartao({ item }: { item: ItemRadar }) {
    const { imovel, estado } = item;
    const favorito = estado === "favorito";
    const enviado = estado === "enviado";
    const carregando = ocupado === imovel.id;
    const href = imovel.publicado
      ? linkEnvio(cliente.whatsapp, mensagemImovel(cliente.nome, imovel.titulo, obterUrlImovel(imovel.slug)))
      : null;

    return (
      <li className="flex flex-col gap-2">
        <CartaoImovel imovel={imovel} extra={descreverItem(item) || undefined} />
        <div className="grid grid-cols-2 gap-2">
          {href ? (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              // Abre o WhatsApp e, ao mesmo tempo, registra a oferta (marca como enviado).
              onClick={() => executar(imovel.id, () => registrarOfertaWhatsapp(cliente.id, imovel.id))}
              className={`${ofertar} col-span-2`}
            >
              Ofertar no WhatsApp
            </a>
          ) : (
            <p className="col-span-2 text-sm text-amber-700">
              {imovel.publicado ? "WhatsApp do cliente inválido." : "Publique o imóvel para ofertar."}
            </p>
          )}
          <button
            type="button"
            disabled={carregando}
            aria-pressed={favorito}
            onClick={() => mudarEstado(imovel.id, favorito ? "sugerido" : "favorito")}
            className={`${pequeno} ${favorito ? "!border-gold-400 !bg-gold-50" : ""}`}
          >
            {favorito ? "★ Favorito" : "☆ Favoritar"}
          </button>
          <button
            type="button"
            disabled={carregando}
            aria-pressed={enviado}
            onClick={() => mudarEstado(imovel.id, enviado ? "sugerido" : "enviado")}
            className={`${pequeno} ${enviado ? "!border-green-400 !bg-green-50 !text-green-800" : ""}`}
          >
            {enviado ? "Enviado ✓" : "Marcar enviado"}
          </button>
          <button
            type="button"
            disabled={carregando}
            onClick={() => mudarEstado(imovel.id, "oculto")}
            className={`${pequeno} col-span-2 !text-navy-600`}
          >
            Ocultar para este cliente
          </button>
        </div>
      </li>
    );
  }

  const lista = (itens: ItemRadar[]) => (
    <ul className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
      {itens.map((item) => (
        <Cartao key={item.imovel.id} item={item} />
      ))}
    </ul>
  );

  return (
    <section aria-label="Radar do cliente" className="flex flex-col gap-4">
      <h2 className="font-display text-lg font-semibold">Radar do cliente</h2>

      {erro && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">
          {erro}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <label htmlFor="adicionar-radar" className="text-sm font-medium text-navy-700">
          Adicionar imóvel à mão
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            id="adicionar-radar"
            value={escolhido}
            onChange={(e) => setEscolhido(e.target.value)}
            className={campo}
          >
            <option value="">{opcoes.length ? "Escolha um imóvel publicado" : "Nenhum outro imóvel publicado"}</option>
            {opcoes.map((o) => (
              <option key={o.id} value={o.id}>
                {o.codigo ? `${o.codigo} · ` : ""}
                {o.titulo} — {o.bairro}, {o.cidade}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={adicionar}
            disabled={!escolhido || ocupado === escolhido}
            className={`${botaoClaro} disabled:opacity-40 sm:!w-auto sm:shrink-0`}
          >
            Adicionar
          </button>
        </div>
      </div>

      {radar.manuais.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-base font-semibold">Adicionados à mão ({radar.manuais.length})</h3>
          {lista(radar.manuais)}
        </div>
      )}

      <div className="flex flex-col gap-3">
        <h3 className="text-base font-semibold">Sugeridos pelo perfil ({radar.sugeridos.length})</h3>
        {radar.sugeridos.length === 0 ? (
          <p className="text-sm text-navy-400">Nenhum imóvel publicado atende a este perfil.</p>
        ) : (
          lista(radar.sugeridos)
        )}
      </div>

      {radar.ocultos.length > 0 && (
        <div className="flex flex-col gap-3">
          <button
            type="button"
            aria-expanded={verOcultos}
            onClick={() => setVerOcultos((v) => !v)}
            className="min-h-[44px] self-start px-1 text-sm font-semibold text-navy-700 underline"
          >
            {verOcultos ? "Esconder" : "Mostrar"} ocultados ({radar.ocultos.length})
          </button>
          {verOcultos && (
            <ul className="grid grid-cols-1 gap-2 2xl:grid-cols-2">
              {radar.ocultos.map(({ imovel }) => (
                <li key={imovel.id} className="flex items-center justify-between gap-3 rounded-2xl border border-navy-100 bg-white p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{imovel.titulo}</p>
                    <p className="text-xs text-navy-500">
                      {imovel.bairro}, {imovel.cidade}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={ocupado === imovel.id}
                    onClick={() => mudarEstado(imovel.id, "sugerido")}
                    className={`${pequeno} !w-auto shrink-0`}
                  >
                    Reexibir
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
