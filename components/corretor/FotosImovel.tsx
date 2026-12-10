"use client";

// Fotos do imóvel: adicionar, apagar, substituir, ordenar com botões (celular)
// ou arrastando a foto (computador), escolher a capa e escrever a legenda.
// Cada ação grava na hora.
import { ChangeEvent, DragEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdicionarFotos from "@/components/corretor/AdicionarFotos";
import Miniatura from "@/components/corretor/Miniatura";
import { botaoClaro, campo, cartao } from "@/components/corretor/estilos";
import { reduzirFoto } from "@/components/corretor/fotos";
import { useAvisoSaida } from "@/components/corretor/useAvisoSaida";
import {
  apagarFoto,
  apagarTodasFotos,
  ordenarFotos,
  ResultadoFoto,
  salvarLegenda,
  trocarArquivoFoto,
} from "@/app/corretor/actions";
import type { FotoDoImovel } from "@/lib/corretor/repositorio";
import { moverItem, moverParaCapa } from "@/lib/utils/fotos";

export default function FotosImovel({
  imovelId,
  fotos,
  temLegenda,
}: {
  imovelId: string;
  fotos: FotoDoImovel[];
  temLegenda: boolean;
}) {
  const router = useRouter();
  const [lista, setLista] = useState(fotos);
  // Legendas digitadas e ainda não salvas, por id da foto.
  const [rascunhos, setRascunhos] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ erro: boolean; texto: string } | null>(null);
  // Arrastar e soltar (mouse): posição da foto pega e da foto sob o cursor.
  const [arrastando, setArrastando] = useState<number | null>(null);
  const [alvo, setAlvo] = useState<number | null>(null);
  useEffect(() => setLista(fotos), [fotos]);

  const pendente = (foto: FotoDoImovel) =>
    rascunhos[foto.id] !== undefined && rascunhos[foto.id].trim() !== foto.legenda;
  useAvisoSaida(lista.some(pendente));

  // Uma ação por vez; no fim, recarrega o que está no banco.
  async function executar(acao: () => Promise<ResultadoFoto>, sucesso: string) {
    setOcupado(true);
    setAviso(null);
    const resultado = await acao().catch(
      (): ResultadoFoto => ({ ok: false, erro: "Sem conexão. Tente de novo." })
    );
    setAviso(resultado.ok ? { erro: false, texto: sucesso } : { erro: true, texto: resultado.erro });
    setOcupado(false);
    router.refresh();
    return resultado.ok;
  }

  async function reordenar(nova: FotoDoImovel[], sucesso: string) {
    const anterior = lista;
    setLista(nova);
    const ok = await executar(() => ordenarFotos(imovelId, nova.map((f) => f.id)), sucesso);
    if (!ok) setLista(anterior);
  }

  function pegar(evento: DragEvent, indice: number) {
    evento.dataTransfer.effectAllowed = "move";
    evento.dataTransfer.setData("text/plain", lista[indice].id);
    setArrastando(indice);
  }

  function passarPor(evento: DragEvent, indice: number) {
    if (arrastando === null) return; // arquivo ou texto vindo de fora
    evento.preventDefault();
    evento.dataTransfer.dropEffect = "move";
    if (alvo !== indice) setAlvo(indice);
  }

  function soltar(evento: DragEvent, indice: number) {
    evento.preventDefault();
    const origem = arrastando;
    soltarTudo();
    if (origem === null || origem === indice || ocupado) return;
    reordenar(moverItem(lista, origem, indice), indice === 0 ? "Capa atualizada." : "Ordem salva.");
  }

  function soltarTudo() {
    setArrastando(null);
    setAlvo(null);
  }

  function apagar(foto: FotoDoImovel, posicao: number) {
    if (!window.confirm(`Apagar a foto ${posicao}? Ela sai do site e do armazenamento, sem volta.`)) return;
    executar(async () => {
      const resultado = await apagarFoto(imovelId, foto.id);
      if (resultado.ok) setLista((atual) => atual.filter((f) => f.id !== foto.id));
      return resultado;
    }, "Foto apagada.");
  }

  function apagarTodas() {
    if (!window.confirm(`Apagar as ${lista.length} fotos deste imóvel? Não há como desfazer.`)) return;
    executar(async () => {
      const resultado = await apagarTodasFotos(imovelId);
      if (resultado.ok) setLista([]);
      return resultado;
    }, "Fotos apagadas.");
  }

  function substituir(foto: FotoDoImovel, evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo) return;
    executar(async () => {
      const dados = new FormData();
      dados.set("imovelId", imovelId);
      dados.set("fotoId", foto.id);
      try {
        dados.set("foto", await reduzirFoto(arquivo));
      } catch {
        return { ok: false, erro: "Não foi possível ler essa foto. Escolha outra." };
      }
      return trocarArquivoFoto(dados);
    }, "Foto substituída.");
  }

  function gravarLegenda(foto: FotoDoImovel) {
    const texto = rascunhos[foto.id].trim();
    executar(async () => {
      const resultado = await salvarLegenda(imovelId, foto.id, texto);
      if (resultado.ok) {
        setLista((atual) => atual.map((f) => (f.id === foto.id ? { ...f, legenda: texto } : f)));
      }
      return resultado;
    }, "Legenda salva.");
  }

  const pequeno = `${botaoClaro} !min-h-[48px] !text-sm disabled:opacity-40`;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-xl font-semibold">Fotos do imóvel</h1>
      <AdicionarFotos imovelId={imovelId} />
      {lista.length === 0 && <p className="text-navy-400">Nenhuma foto ainda.</p>}
      {lista.length > 1 && (
        <p className="hidden text-sm text-navy-600 lg:block">
          Arraste uma foto pela imagem para mudar a ordem. A primeira é a capa.
        </p>
      )}
      {lista.length > 0 && !temLegenda && (
        <p className="text-sm text-amber-700">
          As legendas ficam disponíveis depois de atualizar o banco de dados.
        </p>
      )}
      {aviso && (
        <p
          role={aviso.erro ? "alert" : "status"}
          className={`sticky top-16 z-10 rounded-xl lg:top-4 p-3 text-center text-sm font-semibold ${
            aviso.erro ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800"
          }`}
        >
          {aviso.texto}
        </p>
      )}

      <ol className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {lista.map((foto, indice) => (
          <li
            key={foto.id}
            aria-label={`Foto ${indice + 1}`}
            onDragOver={(e) => passarPor(e, indice)}
            onDrop={(e) => soltar(e, indice)}
            className={`${cartao} flex flex-col gap-2 transition ${arrastando === indice ? "opacity-40" : ""} ${
              alvo === indice && arrastando !== indice ? "ring-2 ring-gold-400" : ""
            }`}
          >
            {/* Só a imagem é a alça: arrastar dentro da legenda continua selecionando texto. */}
            <div
              draggable={!ocupado && lista.length > 1}
              onDragStart={(e) => pegar(e, indice)}
              onDragEnd={soltarTudo}
              aria-label={`Arrastar foto ${indice + 1}`}
              title="Arraste para mudar a ordem"
              className={lista.length > 1 ? "lg:cursor-grab lg:active:cursor-grabbing" : undefined}
            >
              <Miniatura fotoCapaUrl={foto.url} alt={foto.legenda || `Foto ${indice + 1}`} className="h-48 w-full rounded-xl" largura={640} />
            </div>
            <p className="text-sm font-semibold">
              {indice + 1} de {lista.length}
              {indice === 0 && <span className="ml-2 rounded-full bg-gold-400 px-2 py-0.5 text-xs">Capa</span>}
            </p>

            {temLegenda && (
              <>
                <input
                  aria-label={`Legenda da foto ${indice + 1}`}
                  placeholder="Legenda (opcional)"
                  maxLength={200}
                  value={rascunhos[foto.id] ?? foto.legenda}
                  onChange={(e) => setRascunhos((atual) => ({ ...atual, [foto.id]: e.target.value }))}
                  className={campo}
                />
                {pendente(foto) && (
                  <button type="button" disabled={ocupado} onClick={() => gravarLegenda(foto)} className={pequeno}>
                    Salvar legenda
                  </button>
                )}
              </>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={ocupado || indice === 0} onClick={() => reordenar(moverItem(lista, indice, indice - 1), "Ordem salva.")} className={pequeno}>
                ↑ Subir
              </button>
              <button type="button" disabled={ocupado || indice === lista.length - 1} onClick={() => reordenar(moverItem(lista, indice, indice + 1), "Ordem salva.")} className={pequeno}>
                ↓ Descer
              </button>
              {indice > 0 && (
                <button type="button" disabled={ocupado} onClick={() => reordenar(moverParaCapa(lista, indice), "Capa atualizada.")} className={`${pequeno} col-span-2`}>
                  Mover para o início (capa)
                </button>
              )}
              <label className={`${pequeno} cursor-pointer`}>
                Substituir
                <input type="file" accept="image/*" disabled={ocupado} onChange={(e) => substituir(foto, e)} aria-label={`Substituir foto ${indice + 1}`} className="sr-only" />
              </label>
              <button type="button" disabled={ocupado} onClick={() => apagar(foto, indice + 1)} className={`${pequeno} !text-red-600`}>
                Apagar
              </button>
            </div>
          </li>
        ))}
      </ol>

      {lista.length > 1 && (
        <button type="button" disabled={ocupado} onClick={apagarTodas} className={`${botaoClaro} !text-red-600`}>
          Apagar todas as fotos
        </button>
      )}
    </div>
  );
}
