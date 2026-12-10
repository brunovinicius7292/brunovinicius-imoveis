"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Campo } from "@/components/ui/CampoFormulario";
import AlertaDuplicado from "@/components/corretor/AlertaDuplicado";
import BarraSalvar from "@/components/corretor/BarraSalvar";
import { botao, botaoClaro, campo, chip } from "@/components/corretor/estilos";
import { lerNumero, numeroParaCampo } from "@/components/corretor/numero";
import { useAvisoSaida } from "@/components/corretor/useAvisoSaida";
import { editarCliente, ResultadoSalvar, salvarCliente } from "@/app/corretor/actions";
import type { Cliente } from "@/lib/types/cliente";
import { capitalizarPalavras, chaveNormalizada } from "@/lib/utils/texto";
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

// Sem `cliente` cadastra; com `cliente` edita todos os campos.
export default function FormCliente({ sugestoes, cliente }: { sugestoes: string[]; cliente?: Cliente }) {
  const router = useRouter();
  const [nome, setNome] = useState(cliente?.nome ?? "");
  const [whatsapp, setWhatsapp] = useState(cliente?.whatsapp ?? "");
  const [finalidade, setFinalidade] = useState<string>(cliente?.finalidade ?? "venda");
  const [tipos, setTipos] = useState<string[]>(cliente?.interesseTipos ?? []);
  const [novoTipo, setNovoTipo] = useState("");
  const [valorMin, setValorMin] = useState(numeroParaCampo(cliente?.valorMin));
  const [valorMax, setValorMax] = useState(numeroParaCampo(cliente?.valorMax));
  const [pagamento, setPagamento] = useState<string>(cliente?.formaPagamento ?? "indefinido");
  const [financiamento, setFinanciamento] = useState<string>(cliente?.financiamento ?? "indiferente");
  const [quartos, setQuartos] = useState<number>(cliente?.quartosMin ?? 0);
  const [vagas, setVagas] = useState<number>(cliente?.vagasMin ?? 0);
  const [temperatura, setTemperatura] = useState<string>(cliente?.temperatura ?? "morno");
  const [observacoes, setObservacoes] = useState(cliente?.observacoes ?? "");
  const [salvando, setSalvando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoSalvar | null>(null);

  const dados = {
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
  };
  const [salvo, setSalvo] = useState(() => JSON.stringify(dados));
  const sair = useAvisoSaida(cliente !== undefined && JSON.stringify(dados) !== salvo);

  // Sugestões mais os tipos já marcados no cliente.
  const mesmo = (a: string, b: string) => chaveNormalizada(a) === chaveNormalizada(b);
  const opcoesTipo = [...sugestoes, ...tipos.filter((t) => !sugestoes.some((s) => mesmo(s, t)))];

  function adicionarTipo() {
    const tipo = capitalizarPalavras(novoTipo);
    if (!tipo) return;
    if (!tipos.some((t) => mesmo(t, tipo))) {
      setTipos([...tipos, opcoesTipo.find((o) => mesmo(o, tipo)) ?? tipo]);
    }
    setNovoTipo("");
  }

  async function salvar(confirmar: boolean) {
    setSalvando(true);
    setResultado(null);
    try {
      const resposta = cliente
        ? await editarCliente(cliente.id, dados, confirmar)
        : await salvarCliente(dados, confirmar);
      if (resposta.ok) {
        const destino = `/corretor/clientes/${resposta.id}`;
        if (!cliente) return router.replace(destino);
        setSalvo(JSON.stringify(dados));
        sair(destino);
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

  const alerta =
    resultado && "duplicados" in resultado ? (
      <AlertaDuplicado
        titulo={cliente ? "Já existe outro cliente com este WhatsApp." : "Já existe cliente com este WhatsApp."}
        base="/corretor/clientes"
        itens={resultado.duplicados}
        ocupado={salvando}
        aoConfirmar={() => salvar(true)}
      />
    ) : undefined;

  return (
    // Alterar um campo descarta o alerta: a checagem de duplicado roda de novo.
    <form onSubmit={enviar} onChange={() => setResultado(null)} className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8">
      <div className="flex flex-col gap-4">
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
            {opcoesTipo.map((tipo) => {
              const ativo = tipos.some((t) => mesmo(t, tipo));
              return (
                <button
                  key={tipo}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => setTipos(ativo ? tipos.filter((t) => !mesmo(t, tipo)) : [...tipos, tipo])}
                  className={chip(ativo)}
                >
                  {tipo}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              value={novoTipo}
              maxLength={60}
              onChange={(e) => setNovoTipo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                adicionarTipo();
              }}
              placeholder="Outro tipo"
              aria-label="Outro tipo de imóvel"
              className={campo}
            />
            <button type="button" onClick={adicionarTipo} className={`${botaoClaro} !w-auto shrink-0`}>
              Adicionar
            </button>
          </div>
        </fieldset>

      </div>
      <div className="flex flex-col gap-4">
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

      </div>
      <div className="flex flex-col gap-4 lg:col-span-2 lg:max-w-md">
        {cliente ? (
          <BarraSalvar
            salvando={salvando}
            erro={resultado && "erro" in resultado ? resultado.erro : undefined}
            alerta={alerta}
          />
        ) : (
          <>
            {resultado && "erro" in resultado && (
              <p role="alert" className="text-sm text-red-600">{resultado.erro}</p>
            )}
            {alerta ?? (
              <button type="submit" disabled={salvando} className={botao}>
                {salvando ? "Salvando..." : "Salvar cliente"}
              </button>
            )}
          </>
        )}
      </div>
    </form>
  );
}
