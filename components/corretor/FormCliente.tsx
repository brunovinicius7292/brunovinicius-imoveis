"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Campo } from "@/components/ui/CampoFormulario";
import AlertaDuplicado from "@/components/corretor/AlertaDuplicado";
import { botao, campo, chip } from "@/components/corretor/estilos";
import { lerNumero } from "@/components/corretor/numero";
import { ResultadoSalvar, salvarCliente } from "@/app/corretor/actions";
import {
  ROTULOS_FINANCIAMENTO,
  ROTULOS_PAGAMENTO,
  ROTULOS_TEMPERATURA,
} from "@/lib/utils/cliente";

function Opcoes<T extends string | number>({
  rotulo,
  opcoes,
  valor,
  aoMudar,
}: {
  rotulo: string;
  opcoes: [T, string][];
  valor: T;
  aoMudar: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-navy-700">{rotulo}</legend>
      <div className="flex flex-wrap gap-2">
        {opcoes.map(([v, texto]) => (
          <button key={v} type="button" aria-pressed={valor === v} onClick={() => aoMudar(v)} className={chip(valor === v)}>
            {texto}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export default function FormCliente({ sugestoes }: { sugestoes: string[] }) {
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [finalidade, setFinalidade] = useState("venda");
  const [tipos, setTipos] = useState<string[]>([]);
  const [valorMin, setValorMin] = useState("");
  const [valorMax, setValorMax] = useState("");
  const [pagamento, setPagamento] = useState("indefinido");
  const [financiamento, setFinanciamento] = useState("indiferente");
  const [quartos, setQuartos] = useState(0);
  const [vagas, setVagas] = useState(0);
  const [temperatura, setTemperatura] = useState("morno");
  const [observacoes, setObservacoes] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoSalvar | null>(null);

  async function salvar(confirmar: boolean) {
    setSalvando(true);
    setResultado(null);
    try {
      const resposta = await salvarCliente(
        {
          nome,
          whatsapp,
          finalidade,
          interesse_tipos: tipos,
          valor_min: lerNumero(valorMin),
          valor_max: lerNumero(valorMax),
          forma_pagamento: pagamento,
          financiamento,
          quartos_min: quartos,
          vagas_min: vagas,
          temperatura,
          observacoes,
        },
        confirmar
      );
      if (resposta.ok) {
        router.replace(`/corretor/clientes/${resposta.id}`);
        return;
      }
      setResultado(resposta);
    } catch {
      setResultado({ ok: false, erro: "Sem conexão. Confira na busca antes de tentar de novo." });
    }
    setSalvando(false);
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    salvar(false);
  }

  return (
    // Alterar um campo descarta o alerta: a checagem de duplicado roda de novo.
    <form onSubmit={enviar} onChange={() => setResultado(null)} className="flex flex-col gap-4">
      <Campo label="Nome" obrigatorio>
        <input required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} className={campo} />
      </Campo>
      <Campo label="WhatsApp" obrigatorio>
        <input required type="tel" inputMode="tel" placeholder="(73) 99999-8888" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} className={campo} />
      </Campo>
      <Campo label="Finalidade">
        <select value={finalidade} onChange={(e) => setFinalidade(e.target.value)} className={campo}>
          <option value="venda">Venda</option>
          <option value="aluguel">Aluguel</option>
        </select>
      </Campo>

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-navy-700">Interesse</legend>
        <div className="flex flex-wrap gap-2">
          {sugestoes.map((tipo) => {
            const ativo = tipos.includes(tipo);
            return (
              <button
                key={tipo}
                type="button"
                aria-pressed={ativo}
                onClick={() => setTipos(ativo ? tipos.filter((t) => t !== tipo) : [...tipos, tipo])}
                className={chip(ativo)}
              >
                {tipo}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <Campo label="Valor mínimo (R$)">
          <input inputMode="numeric" value={valorMin} onChange={(e) => setValorMin(e.target.value)} className={campo} />
        </Campo>
        <Campo label="Valor máximo (R$)">
          <input inputMode="numeric" value={valorMax} onChange={(e) => setValorMax(e.target.value)} className={campo} />
        </Campo>
        <Campo label="Pagamento">
          <select value={pagamento} onChange={(e) => setPagamento(e.target.value)} className={campo}>
            {Object.entries(ROTULOS_PAGAMENTO).map(([v, r]) => (
              <option key={v} value={v}>{r}</option>
            ))}
          </select>
        </Campo>
        <Campo label="Financiamento">
          <select value={financiamento} onChange={(e) => setFinanciamento(e.target.value)} className={campo}>
            {Object.entries(ROTULOS_FINANCIAMENTO).map(([v, r]) => (
              <option key={v} value={v}>{r}</option>
            ))}
          </select>
        </Campo>
      </div>

      <Opcoes rotulo="Quartos (mínimo)" valor={quartos} aoMudar={setQuartos} opcoes={[[0, "Tanto faz"], [1, "1+"], [2, "2+"], [3, "3+"]]} />
      <Opcoes rotulo="Vagas (mínimo)" valor={vagas} aoMudar={setVagas} opcoes={[[0, "Tanto faz"], [1, "1+"], [2, "2+"]]} />
      <Opcoes rotulo="Temperatura" valor={temperatura} aoMudar={setTemperatura} opcoes={Object.entries(ROTULOS_TEMPERATURA)} />
      <Campo label="Observações">
        <textarea rows={4} maxLength={5000} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} className={campo} />
      </Campo>

      {resultado && "erro" in resultado && (
        <p role="alert" className="text-sm text-red-600">{resultado.erro}</p>
      )}
      {resultado && "duplicados" in resultado ? (
        <AlertaDuplicado
          titulo="Já existe cliente com este WhatsApp."
          base="/corretor/clientes"
          itens={resultado.duplicados}
          ocupado={salvando}
          aoConfirmar={() => salvar(true)}
        />
      ) : (
        <button type="submit" disabled={salvando} className={botao}>
          {salvando ? "Salvando..." : "Salvar cliente"}
        </button>
      )}
    </form>
  );
}
