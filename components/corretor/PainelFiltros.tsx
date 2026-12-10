"use client";

// Painel "Filtros" em tela cheia. As escolhas só valem ao tocar em "Ver imóveis".
import { FormEvent, useState } from "react";
import { Campo } from "@/components/ui/CampoFormulario";
import { botao, botaoClaro, campo } from "@/components/corretor/estilos";
import { lerNumero } from "@/components/corretor/numero";
import { useEscFecha } from "@/components/corretor/teclado";
import { semAcentos } from "@/lib/corretor/busca";
import type { FiltrosImovel, FinalidadeBusca } from "@/lib/corretor/filtros-imoveis";
import { formatarMoeda } from "@/lib/utils/preco";

// Máscara em reais inteiros: "250000" -> "R$ 250.000"; centavos são ignorados.
export function mascararReais(texto: string): string {
  const digitos = texto.replace(/,.*$/, "").replace(/\D/g, "").slice(0, 12);
  return digitos ? formatarMoeda(Number(digitos)) : "";
}

const MINIMOS = [1, 2, 3, 4];

// Mantém selecionável um valor vindo da URL que não esteja entre as opções.
function comAtual(opcoes: string[], atual: string): string[] {
  if (!atual) return opcoes;
  const chave = semAcentos(atual);
  return [atual, ...opcoes.filter((opcao) => semAcentos(opcao) !== chave)];
}

export default function PainelFiltros({
  filtros,
  categorias,
  bairros,
  aoAplicar,
  aoLimpar,
  aoFechar,
  embutido = false,
}: {
  filtros: FiltrosImovel;
  categorias: string[];
  bairros: string[];
  aoAplicar: (filtros: FiltrosImovel) => void;
  aoLimpar: () => void;
  aoFechar?: () => void;
  // No computador os filtros ficam sempre visíveis ao lado da lista.
  embutido?: boolean;
}) {
  useEscFecha(() => aoFechar?.(), !embutido && !!aoFechar);
  const inicial = (valor: number | boolean | undefined) => (valor == null ? "" : String(valor));
  const [finalidade, setFinalidade] = useState<string>(filtros.finalidade ?? "");
  const [categoria, setCategoria] = useState(filtros.categoria ?? "");
  const [bairro, setBairro] = useState(filtros.bairro ?? "");
  const [quartos, setQuartos] = useState(inicial(filtros.quartosMin));
  const [vagas, setVagas] = useState(inicial(filtros.vagasMin));
  const [precoMin, setPrecoMin] = useState(mascararReais(String(Math.round(filtros.precoMin ?? NaN))));
  const [precoMax, setPrecoMax] = useState(mascararReais(String(Math.round(filtros.precoMax ?? NaN))));
  const [publicado, setPublicado] = useState(inicial(filtros.publicado));
  const [portais, setPortais] = useState(filtros.portais === true);

  const minimo = lerNumero(precoMin) ?? undefined;
  const maximo = lerNumero(precoMax) ?? undefined;
  const faixaInvertida = minimo !== undefined && maximo !== undefined && minimo > maximo;

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (faixaInvertida) return;
    aoAplicar({
      q: filtros.q,
      ordem: filtros.ordem,
      finalidade: (finalidade || undefined) as FinalidadeBusca | undefined,
      categoria: categoria || undefined,
      bairro: bairro || undefined,
      quartosMin: quartos ? Number(quartos) : undefined,
      vagasMin: vagas ? Number(vagas) : undefined,
      precoMin: minimo,
      precoMax: maximo,
      publicado: publicado ? publicado === "true" : undefined,
      ...(portais && { portais: true as const }),
    });
  }

  // Um mínimo fora de 1–4 vindo da URL continua visível.
  const minimos = (atual: string) =>
    [...new Set([...MINIMOS, ...(atual ? [Number(atual)] : [])])].sort((a, b) => a - b);

  const formulario = (
      <form onSubmit={enviar} className="mx-auto flex w-full max-w-xl flex-col gap-3">
        <h2 className={`font-display font-semibold ${embutido ? "text-lg" : "text-xl"}`}>Filtros</h2>

        <Campo label="Finalidade">
          <select value={finalidade} onChange={(e) => setFinalidade(e.target.value)} className={campo}>
            <option value="">Venda e aluguel</option>
            <option value="venda">Venda</option>
            <option value="aluguel">Aluguel</option>
          </select>
        </Campo>
        <Campo label="Categoria">
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className={campo}>
            <option value="">Todas as categorias</option>
            {comAtual(categorias, categoria).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Campo>
        <Campo label="Bairro">
          <select value={bairro} onChange={(e) => setBairro(e.target.value)} className={campo}>
            <option value="">Todos os bairros</option>
            {comAtual(bairros, bairro).map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </Campo>
        <div className="grid grid-cols-2 gap-2">
          <Campo label="Preço mínimo">
            <input inputMode="numeric" placeholder="R$" value={precoMin} onChange={(e) => setPrecoMin(mascararReais(e.target.value))} className={campo} />
          </Campo>
          <Campo label="Preço máximo">
            <input inputMode="numeric" placeholder="R$" value={precoMax} onChange={(e) => setPrecoMax(mascararReais(e.target.value))} className={campo} />
          </Campo>
          <Campo label="Quartos">
            <select value={quartos} onChange={(e) => setQuartos(e.target.value)} className={campo}>
              <option value="">Qualquer</option>
              {minimos(quartos).map((n) => (
                <option key={n} value={n}>{n}+</option>
              ))}
            </select>
          </Campo>
          <Campo label="Vagas">
            <select value={vagas} onChange={(e) => setVagas(e.target.value)} className={campo}>
              <option value="">Qualquer</option>
              {minimos(vagas).map((n) => (
                <option key={n} value={n}>{n}+</option>
              ))}
            </select>
          </Campo>
        </div>
        <Campo label="Publicação">
          <select value={publicado} onChange={(e) => setPublicado(e.target.value)} className={campo}>
            <option value="">Todos</option>
            <option value="true">Publicados</option>
            <option value="false">Não publicados</option>
          </select>
        </Campo>

        <label className="flex min-h-[48px] items-center gap-3 text-base text-navy-800">
          <input
            type="checkbox"
            checked={portais}
            onChange={(e) => setPortais(e.target.checked)}
            className="h-6 w-6 accent-navy-800"
          />
          Anunciados nos portais
        </label>

        {faixaInvertida && (
          <p role="alert" className="text-sm text-red-600">
            O preço mínimo é maior que o máximo.
          </p>
        )}
        <button type="submit" disabled={faixaInvertida} className={botao}>
          {embutido ? "Aplicar filtros" : "Ver imóveis"}
        </button>
        {embutido ? (
          <button type="button" onClick={aoLimpar} className={botaoClaro}>
            Limpar filtros
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={aoLimpar} className={botaoClaro}>
              Limpar filtros
            </button>
            <button type="button" onClick={aoFechar} className={botaoClaro}>
              Fechar
            </button>
          </div>
        )}
      </form>
  );

  if (embutido) {
    return (
      <section aria-label="Filtros" className="rounded-2xl border border-navy-100 bg-white p-4">
        {formulario}
      </section>
    );
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Filtros" className="fixed inset-0 z-30 overflow-y-auto bg-neutral-50 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
      {formulario}
    </div>
  );
}
