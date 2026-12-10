"use client";

// Busca de imóveis do corretor. Os filtros moram na URL: o servidor consulta o
// banco com eles, e voltar da ficha de um imóvel traz a mesma busca.
// No celular os filtros abrem num painel; em telas largas ficam ao lado da lista.
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CartaoImovel, ImovelResumo } from "@/components/corretor/Cartoes";
import PainelFiltros from "@/components/corretor/PainelFiltros";
import { botaoClaro, campo } from "@/components/corretor/estilos";
import { useAtalhoBusca } from "@/components/corretor/teclado";
import { useTelaLarga } from "@/components/corretor/useTelaLarga";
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
  const busca = useRef<HTMLInputElement>(null);
  const telaLarga = useTelaLarga();
  useAtalhoBusca(busca, !painelAberto);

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
  // Os filtros ao lado recomeçam do que está valendo quando ele muda por fora
  // (ex.: "Limpar filtros"); a busca digitada e a ordem não contam.
  const chaveFiltros = paraParametros({ ...filtros, q: undefined, ordem: "recentes" }).toString();

  const cartoes = (lista: ItemLista[]) => (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
      {lista.map(({ grupo, imovel }) => (
        <CartaoImovel key={imovel.id} imovel={imovel} finalidadeContexto={grupo} portais />
      ))}
    </div>
  );

  // O agrupamento segue o resultado recebido, não o que ainda está carregando.
  const agrupado = !filtrosDaUrl.finalidade;

  return (
    <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-6">
      <aside className="hidden lg:sticky lg:top-8 lg:block">
        {telaLarga && (
          <PainelFiltros
            key={chaveFiltros}
            embutido
            filtros={filtros}
            categorias={categorias}
            bairros={bairros}
            aoAplicar={(novos) => aplicar(novos)}
            aoLimpar={limpar}
          />
        )}
      </aside>

      <div className="flex flex-col gap-3">
        <input
          ref={busca}
          // Com filtros na tela (ex.: voltando da ficha), não abre o teclado.
          autoFocus={!filtrosDaUrl.q && contarFiltrosAtivos(filtrosDaUrl) === 0}
          type="search"
          value={filtros.q ?? ""}
          onChange={(e) => aplicar({ ...filtros, q: e.target.value }, ESPERA_DIGITACAO_MS)}
          placeholder="Título, bairro, código ou preço"
          aria-label="Buscar imóvel"
          aria-keyshortcuts="/"
          maxLength={200}
          className={`${campo} min-h-[56px] shadow-sm`}
        />

        <div className="grid grid-cols-2 gap-2 lg:flex lg:justify-end">
          <button type="button" onClick={() => setPainelAberto(true)} className={`${botaoClaro} lg:hidden`}>
            {ativos ? `Filtros (${ativos})` : "Filtros"}
          </button>
          <select
            aria-label="Ordenar por"
            value={filtros.ordem}
            onChange={(e) => aplicar({ ...filtros, ordem: e.target.value as OrdemImoveis })}
            className={`${campo} min-h-[52px] lg:w-64`}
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
      </div>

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
