"use client";

// Busca de imóveis do corretor. Os filtros moram na URL: o servidor consulta o
// banco com eles, e voltar da ficha de um imóvel traz a mesma busca.
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CartaoImovel, ImovelResumo } from "@/components/corretor/Cartoes";
import PainelFiltros from "@/components/corretor/PainelFiltros";
import { botaoClaro, campo } from "@/components/corretor/estilos";
import {
  contarFiltrosAtivos,
  FiltrosImovel,
  FinalidadeBusca,
  ORDENS,
  OrdemImoveis,
  paraParametros,
} from "@/lib/corretor/filtros-imoveis";

const ESPERA_DIGITACAO_MS = 400;

export interface ItemLista {
  grupo?: FinalidadeBusca;
  imovel: ImovelResumo;
}

const GRUPOS: { grupo: FinalidadeBusca; rotulo: string }[] = [
  { grupo: "venda", rotulo: "Venda" },
  { grupo: "aluguel", rotulo: "Aluguel" },
];

export default function ListaImoveis({
  filtrosDaUrl,
  itens,
  categorias,
  bairros,
}: {
  filtrosDaUrl: FiltrosImovel; // os que geraram `itens`
  itens: ItemLista[];
  categorias: string[];
  bairros: string[];
}) {
  const router = useRouter();
  const [filtros, setFiltros] = useState(filtrosDaUrl);
  const [painelAberto, setPainelAberto] = useState(false);
  const [buscando, iniciarBusca] = useTransition();
  const espera = useRef<ReturnType<typeof setTimeout>>();

  // Sair da tela cancela a busca pendente, para ela não desfazer a navegação.
  useEffect(() => () => clearTimeout(espera.current), []);

  function aplicar(novos: FiltrosImovel, atraso = 0) {
    setFiltros(novos);
    clearTimeout(espera.current);
    const navegar = () => {
      const consulta = paraParametros(novos).toString();
      iniciarBusca(() => {
        router.replace(consulta ? `/corretor/imoveis?${consulta}` : "/corretor/imoveis", {
          scroll: false,
        });
      });
    };
    if (atraso) espera.current = setTimeout(navegar, atraso);
    else navegar();
  }

  const limpar = () => aplicar({ ordem: filtros.ordem });
  const ativos = contarFiltrosAtivos(filtros);
  // Um imóvel presente nos grupos de venda e de aluguel conta uma vez só.
  const total = new Set(itens.map((item) => item.imovel.id)).size;

  const cartoes = (lista: ItemLista[]) =>
    lista.map(({ grupo, imovel }) => (
      <CartaoImovel key={imovel.id} imovel={imovel} finalidadeContexto={grupo} portais />
    ));

  // O agrupamento segue o resultado recebido, não o que ainda está carregando.
  const agrupado = !filtrosDaUrl.finalidade;

  return (
    <div className="flex flex-col gap-3">
      <input
        // Com filtros na tela (ex.: voltando da ficha), não abre o teclado.
        autoFocus={!filtrosDaUrl.q && contarFiltrosAtivos(filtrosDaUrl) === 0}
        type="search"
        value={filtros.q ?? ""}
        onChange={(e) => aplicar({ ...filtros, q: e.target.value }, ESPERA_DIGITACAO_MS)}
        placeholder="Título, bairro, código ou preço"
        aria-label="Buscar imóvel"
        maxLength={200}
        className={`${campo} min-h-[56px] shadow-sm`}
      />

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setPainelAberto(true)} className={botaoClaro}>
          {ativos ? `Filtros (${ativos})` : "Filtros"}
        </button>
        <select
          aria-label="Ordenar por"
          value={filtros.ordem}
          onChange={(e) => aplicar({ ...filtros, ordem: e.target.value as OrdemImoveis })}
          className={`${campo} min-h-[52px]`}
        >
          {ORDENS.map(({ valor, rotulo }) => (
            <option key={valor} value={valor}>{rotulo}</option>
          ))}
        </select>
      </div>

      <div className="flex min-h-[44px] items-center justify-between">
        <p role="status" className="text-sm text-navy-600">
          {buscando ? "Buscando..." : `${total} ${total === 1 ? "imóvel" : "imóveis"}`}
        </p>
        {(ativos > 0 || filtros.q) && (
          <button type="button" onClick={limpar} className="min-h-[44px] px-2 text-sm font-semibold text-navy-800 underline">
            Limpar filtros
          </button>
        )}
      </div>

      {total === 0 && <p className="text-sm text-navy-400">Nenhum imóvel encontrado.</p>}

      {agrupado
        ? GRUPOS.map(({ grupo, rotulo }) => {
            const doGrupo = itens.filter((item) => item.grupo === grupo);
            if (doGrupo.length === 0) return null;
            return (
              <section key={grupo} aria-label={rotulo} className="flex flex-col gap-3">
                <h2 className="font-display text-lg font-semibold">
                  {rotulo} ({doGrupo.length})
                </h2>
                {cartoes(doGrupo)}
              </section>
            );
          })
        : cartoes(itens)}

      {painelAberto && (
        <PainelFiltros
          filtros={filtros}
          categorias={categorias}
          bairros={bairros}
          aoAplicar={(novos) => {
            aplicar(novos);
            setPainelAberto(false);
          }}
          aoLimpar={() => {
            limpar();
            setPainelAberto(false);
          }}
          aoFechar={() => setPainelAberto(false)}
        />
      )}
    </div>
  );
}
