"use client";

// Confirmação em duas etapas: abrir o aviso e digitar EXCLUIR.
import { useState } from "react";
import { botaoClaro, campo } from "@/components/corretor/estilos";
import { useSelecao } from "@/components/public/SelecaoProvider";
import { useEscFecha } from "@/components/corretor/teclado";

export default function ConfirmarExclusao({
  rotulo,
  nome,
  avisos,
  excluir,
  retirarDaSelecao,
}: {
  rotulo: string;
  nome: string;
  avisos: string[];
  // Em caso de sucesso a própria ação leva para a lista.
  excluir: (confirmacao: string) => Promise<{ ok: false; erro: string } | undefined | void>;
  retirarDaSelecao?: string;
}) {
  const { estaSelecionado, removerDaSelecao, alternarSelecao } = useSelecao();
  const [aberto, setAberto] = useState(false);
  const [palavra, setPalavra] = useState("");
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const confirmado = palavra.trim().toUpperCase() === "EXCLUIR";

  function cancelar() {
    setAberto(false);
    setPalavra("");
    setErro(null);
  }
  useEscFecha(cancelar, aberto && !excluindo);

  async function aoConfirmar() {
    setExcluindo(true);
    setErro(null);
    // Sai da seleção antes: depois da exclusão a tela já terá mudado.
    const estava = retirarDaSelecao !== undefined && estaSelecionado(retirarDaSelecao);
    if (estava) removerDaSelecao(retirarDaSelecao);
    const resultado = await excluir("EXCLUIR").catch(
      () => ({ ok: false as const, erro: "Sem conexão. Confira na busca antes de tentar de novo." })
    );
    if (!resultado) return;
    if (estava) alternarSelecao(retirarDaSelecao);
    setErro(resultado.erro);
    setExcluindo(false);
  }

  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} className={`${botaoClaro} !text-red-600`}>
        {rotulo}
      </button>
    );
  }

  return (
    <section aria-label={rotulo} className="flex flex-col gap-3 rounded-2xl border-2 border-red-300 bg-red-50 p-4">
      <p className="font-semibold">
        {rotulo}: {nome}
      </p>
      <ul className="list-disc pl-5 text-sm">
        {avisos.map((aviso) => <li key={aviso}>{aviso}</li>)}
      </ul>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Digite EXCLUIR para confirmar</span>
        <input
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          value={palavra}
          onChange={(e) => setPalavra(e.target.value)}
          className={campo}
        />
      </label>
      {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
      <button
        type="button"
        disabled={!confirmado || excluindo}
        onClick={aoConfirmar}
        className="flex min-h-[52px] w-full items-center justify-center rounded-xl bg-red-600 px-4 text-base font-semibold text-white disabled:opacity-40"
      >
        {excluindo ? "Excluindo..." : "Excluir de vez"}
      </button>
      <button
        type="button"
        disabled={excluindo}
        onClick={cancelar}
        className={botaoClaro}
      >
        Cancelar
      </button>
    </section>
  );
}
