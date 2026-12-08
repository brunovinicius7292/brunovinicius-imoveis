"use client";

import { useMemo, useState } from "react";
import { CartaoImovel, ImovelResumo } from "@/components/corretor/Cartoes";
import { campo } from "@/components/corretor/estilos";
import { lerNumero } from "@/components/corretor/numero";
import { imovelAtendeFiltros, semAcentos } from "@/lib/corretor/busca";

export default function ListaImoveis({ imoveis }: { imoveis: ImovelResumo[] }) {
  const [q, setQ] = useState("");
  const [finalidade, setFinalidade] = useState("");
  const [bairro, setBairro] = useState("");
  const [quartos, setQuartos] = useState("");
  const [vagas, setVagas] = useState("");
  const [precoMax, setPrecoMax] = useState("");
  const [publicado, setPublicado] = useState("");

  const bairros = useMemo(() => {
    const unicos = new Map(imoveis.map((i) => [semAcentos(i.bairro), i.bairro]));
    return [...unicos.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [imoveis]);

  const filtrados = imoveis.filter((imovel) =>
    imovelAtendeFiltros(imovel, {
      q,
      finalidade: (finalidade || undefined) as "venda" | "aluguel" | undefined,
      bairro: bairro || undefined,
      quartos: quartos ? Number(quartos) : undefined,
      vagas: vagas ? Number(vagas) : undefined,
      precoMax: lerNumero(precoMax) ?? undefined,
      publicado: publicado ? publicado === "sim" : undefined,
    })
  );

  return (
    <div className="flex flex-col gap-3">
      <input
        autoFocus
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Título, bairro, código ou preço"
        aria-label="Buscar imóvel"
        className={campo}
      />
      <div className="grid grid-cols-2 gap-2">
        <select aria-label="Finalidade" value={finalidade} onChange={(e) => setFinalidade(e.target.value)} className={campo}>
          <option value="">Venda e aluguel</option>
          <option value="venda">Venda</option>
          <option value="aluguel">Aluguel</option>
        </select>
        <select aria-label="Bairro" value={bairro} onChange={(e) => setBairro(e.target.value)} className={campo}>
          <option value="">Todos os bairros</option>
          {bairros.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
        <select aria-label="Quartos" value={quartos} onChange={(e) => setQuartos(e.target.value)} className={campo}>
          <option value="">Quartos</option>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>{n}+ quartos</option>
          ))}
        </select>
        <select aria-label="Vagas" value={vagas} onChange={(e) => setVagas(e.target.value)} className={campo}>
          <option value="">Vagas</option>
          {[1, 2, 3].map((n) => (
            <option key={n} value={n}>{n}+ vagas</option>
          ))}
        </select>
        <input aria-label="Preço máximo" inputMode="numeric" placeholder="Preço máximo" value={precoMax} onChange={(e) => setPrecoMax(e.target.value)} className={campo} />
        <select aria-label="Publicação" value={publicado} onChange={(e) => setPublicado(e.target.value)} className={campo}>
          <option value="">Todos</option>
          <option value="sim">Publicados</option>
          <option value="nao">Não publicados</option>
        </select>
      </div>
      <p className="text-sm text-navy-400">{filtrados.length} imóvel(is)</p>
      {filtrados.map((imovel) => (
        <CartaoImovel key={imovel.id} imovel={imovel} />
      ))}
    </div>
  );
}
