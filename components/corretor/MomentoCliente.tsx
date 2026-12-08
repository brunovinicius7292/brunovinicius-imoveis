"use client";

// Momento comercial do atendimento, como no perfil do painel admin.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { botaoClaro, campo, cartao, chip } from "@/components/corretor/estilos";
import { alterarMomento } from "@/app/corretor/actions";
import type { MomentoComercial, MotivoEncerramento } from "@/lib/types/cliente";
import { ROTULOS_MOMENTO, ROTULOS_MOTIVO_ENCERRAMENTO } from "@/lib/utils/cliente";

export default function MomentoCliente({
  id,
  momento,
  motivo,
}: {
  id: string;
  momento: MomentoComercial;
  motivo?: MotivoEncerramento;
}) {
  const router = useRouter();
  const [pedindoMotivo, setPedindoMotivo] = useState(false);
  const [escolhido, setEscolhido] = useState<MotivoEncerramento | "">("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function gravar(novo: MomentoComercial, porque?: MotivoEncerramento) {
    setSalvando(true);
    setErro(null);
    const resultado = await alterarMomento(id, novo, porque).catch(
      () => ({ ok: false as const, erro: "Sem conexão. Tente de novo." })
    );
    setSalvando(false);
    if (!resultado.ok) return setErro(resultado.erro);
    setPedindoMotivo(false);
    setEscolhido("");
    router.refresh();
  }

  function escolher(novo: MomentoComercial) {
    if (novo === momento) return setPedindoMotivo(false);
    // Encerrar exige o motivo antes de gravar.
    if (novo === "encerrado_sem_negocio") return setPedindoMotivo(true);
    setPedindoMotivo(false);
    gravar(novo);
  }

  return (
    <fieldset className={`${cartao} flex flex-col gap-2`}>
      <legend className="sr-only">Momento comercial</legend>
      <p className="text-xs uppercase text-navy-400">Momento comercial</p>
      <div className="flex flex-wrap gap-2">
        {(Object.entries(ROTULOS_MOMENTO) as [MomentoComercial, string][]).map(([valor, rotulo]) => (
          <button key={valor} type="button" disabled={salvando} aria-pressed={momento === valor} onClick={() => escolher(valor)} className={chip(momento === valor)}>
            {rotulo}
          </button>
        ))}
      </div>
      {motivo && momento === "encerrado_sem_negocio" && (
        <p className="text-sm text-navy-600">Motivo: {ROTULOS_MOTIVO_ENCERRAMENTO[motivo]}</p>
      )}
      {pedindoMotivo && (
        <>
          <select aria-label="Motivo do encerramento" value={escolhido} onChange={(e) => setEscolhido(e.target.value as MotivoEncerramento)} className={campo}>
            <option value="">Escolha o motivo do encerramento</option>
            {Object.entries(ROTULOS_MOTIVO_ENCERRAMENTO).map(([valor, rotulo]) => (
              <option key={valor} value={valor}>{rotulo}</option>
            ))}
          </select>
          <button type="button" disabled={!escolhido || salvando} onClick={() => escolhido && gravar("encerrado_sem_negocio", escolhido)} className={`${botaoClaro} disabled:opacity-60`}>
            Confirmar encerramento
          </button>
        </>
      )}
      {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}
    </fieldset>
  );
}
