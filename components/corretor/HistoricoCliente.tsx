"use client";

// Histórico de atividades do cliente (ofertas, ações do Radar, mudanças de
// momento) e notas escritas à mão. Notas podem ser criadas e corrigidas; os
// demais registros não mudam.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { botao, botaoClaro, campo, cartao } from "@/components/corretor/estilos";
import { useEscFecha } from "@/components/corretor/teclado";
import { adicionarNota, editarNota, ResultadoRadar } from "@/app/corretor/radar-actions";
import { LIMITE_NOTA, ROTULOS_ATIVIDADE } from "@/lib/corretor/radar";
import type { AtividadeCliente } from "@/lib/types/atividade";
import { formatarDataHora } from "@/lib/utils/data";

const pequeno = `${botaoClaro} !min-h-[44px] !w-auto !text-sm disabled:opacity-40`;

export default function HistoricoCliente({
  clienteId,
  atividades,
}: {
  clienteId: string;
  atividades: AtividadeCliente[];
}) {
  const router = useRouter();
  const [nova, setNova] = useState("");
  const [editando, setEditando] = useState<{ id: string; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  useEscFecha(() => setEditando(null), !!editando && !salvando);

  async function salvar(acao: () => Promise<ResultadoRadar>) {
    setSalvando(true);
    setErro(null);
    const resultado = await acao().catch((): ResultadoRadar => ({ ok: false, erro: "Sem conexão. A nota continua na tela." }));
    setSalvando(false);
    if (!resultado.ok) {
      setErro(resultado.erro);
      return false;
    }
    router.refresh();
    return true;
  }

  async function criar() {
    if (!nova.trim()) return;
    if (await salvar(() => adicionarNota(clienteId, nova))) setNova("");
  }

  async function gravarEdicao() {
    if (!editando || !editando.texto.trim()) return;
    const { id, texto } = editando;
    if (await salvar(() => editarNota(clienteId, id, texto))) setEditando(null);
  }

  return (
    <section aria-label="Histórico e notas" className="flex flex-col gap-3">
      <h2 className="font-display text-lg font-semibold">Histórico e notas</h2>

      <div className="flex flex-col gap-2">
        <label htmlFor="nova-nota" className="text-sm font-medium text-navy-700">
          Nova nota
        </label>
        <textarea
          id="nova-nota"
          rows={3}
          maxLength={LIMITE_NOTA}
          value={nova}
          onChange={(e) => setNova(e.target.value)}
          placeholder="Ligação feita, visita marcada..."
          className={campo}
        />
        <button type="button" onClick={criar} disabled={!nova.trim() || salvando} className={botao}>
          {salvando && !editando ? "Salvando..." : "Salvar nota"}
        </button>
      </div>

      {erro && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {erro}
        </p>
      )}

      {atividades.length === 0 ? (
        <p className="text-sm text-navy-400">Nenhuma atividade registrada ainda.</p>
      ) : (
        <ol className={`${cartao} flex flex-col divide-y divide-navy-100 !py-1`}>
          {atividades.map((atividade) => {
            const nota = atividade.tipo === "nota_manual";
            const emEdicao = editando?.id === atividade.id;
            return (
              <li key={atividade.id} className="flex flex-col gap-1 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="text-sm font-semibold text-navy-800">
                    {ROTULOS_ATIVIDADE[atividade.tipo] ?? atividade.tipo}
                  </p>
                  <p className="text-xs text-navy-400">{formatarDataHora(atividade.criadoEm)}</p>
                </div>
                {atividade.imovel && (
                  <Link href={`/corretor/imoveis/${atividade.imovel.id}`} className="text-sm text-navy-600 underline">
                    {atividade.imovel.titulo}
                  </Link>
                )}
                {emEdicao ? (
                  <div className="flex flex-col gap-2">
                    <textarea
                      aria-label="Texto da nota"
                      autoFocus
                      rows={3}
                      maxLength={LIMITE_NOTA}
                      value={editando.texto}
                      onChange={(e) => setEditando({ id: atividade.id, texto: e.target.value })}
                      className={campo}
                    />
                    <div className="flex gap-2">
                      <button type="button" onClick={gravarEdicao} disabled={salvando || !editando.texto.trim()} className={pequeno}>
                        {salvando ? "Salvando..." : "Salvar"}
                      </button>
                      <button type="button" onClick={() => setEditando(null)} disabled={salvando} className={pequeno}>
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {atividade.descricao && (
                      <p className="whitespace-pre-wrap text-sm text-navy-700">{atividade.descricao}</p>
                    )}
                    {nota && (
                      <button
                        type="button"
                        onClick={() => {
                          setErro(null);
                          setEditando({ id: atividade.id, texto: atividade.descricao ?? "" });
                        }}
                        className="min-h-[44px] self-start text-sm font-semibold text-navy-700 underline"
                      >
                        Editar nota
                      </button>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
