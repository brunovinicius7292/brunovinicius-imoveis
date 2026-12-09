"use client";

// Passos 2 e 3 da renumeração: baixar o CSV de referência e digitar RENUMERAR.
// O servidor confere as duas coisas de novo; aqui é só o guia da tela.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { botao, botaoClaro, campo, cartao } from "@/components/corretor/estilos";
import { renumerarCodigos, RespostaRenumeracao } from "@/app/corretor/codigos-actions";
import { PALAVRA_CONFIRMACAO } from "@/lib/imoveis/referencia";

export default function PassosRenumeracao({ mudam }: { mudam: number }) {
  const router = useRouter();
  const [baixando, setBaixando] = useState(false);
  const [baixado, setBaixado] = useState(false);
  const [erroDownload, setErroDownload] = useState<string | null>(null);
  const [palavra, setPalavra] = useState("");
  const [rodando, setRodando] = useState(false);
  const [resposta, setResposta] = useState<RespostaRenumeracao | null>(null);

  async function baixar() {
    setBaixando(true);
    setErroDownload(null);
    try {
      const retorno = await fetch("/corretor/codigos/referencia", { cache: "no-store", credentials: "same-origin" });
      if (!retorno.ok) throw new Error(await retorno.text());
      const nome =
        retorno.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "codigos-imoveis.csv";
      const url = URL.createObjectURL(await retorno.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = nome;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setBaixado(true);
    } catch {
      setErroDownload("Não foi possível baixar o arquivo. Tente de novo.");
    } finally {
      setBaixando(false);
    }
  }

  async function renumerar() {
    setRodando(true);
    setResposta(null);
    const resultado = await renumerarCodigos(palavra).catch(
      (): RespostaRenumeracao => ({ ok: false, erro: "Sem conexão. Nada foi trocado; tente de novo." })
    );
    setRodando(false);
    setResposta(resultado);
    if (resultado.ok) router.refresh();
  }

  if (resposta?.ok) {
    const { trocados, jaCertos, erros } = resposta.resultado;
    return (
      <section className={`${cartao} flex flex-col gap-2`} role="status">
        <h2 className="font-display text-lg font-semibold">Resultado</h2>
        <p>{trocados} código(s) trocado(s).</p>
        <p>{jaCertos} já estavam certos.</p>
        {erros.length === 0 ? (
          <p className="font-semibold text-green-700">Sem erros.</p>
        ) : (
          <>
            <p className="font-semibold text-red-700">
              {erros.length} erro(s). Rode a renumeração de novo para terminar (o mesmo arquivo continua valendo).
            </p>
            <ul className="list-disc pl-5 text-sm text-red-700">
              {erros.slice(0, 20).map((erro) => (
                <li key={erro}>{erro}</li>
              ))}
            </ul>
          </>
        )}
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className={`${cartao} flex flex-col gap-2`}>
        <h2 className="font-display text-lg font-semibold">2. Arquivo de referência</h2>
        <p className="text-sm text-navy-600">
          Baixe e guarde o CSV com id, título, código antigo e código novo. A troca só é liberada depois do download.
        </p>
        <button type="button" onClick={baixar} disabled={baixando} className={botaoClaro}>
          {baixando ? "Baixando..." : baixado ? "✓ Arquivo baixado (baixar de novo)" : "Baixar arquivo de referência (CSV)"}
        </button>
        {erroDownload && <p role="alert" className="text-sm text-red-600">{erroDownload}</p>}
      </section>

      <section className={`${cartao} flex flex-col gap-2`}>
        <h2 className="font-display text-lg font-semibold">3. Confirmar</h2>
        {!baixado ? (
          <p className="text-sm text-navy-500">Baixe o arquivo de referência para liberar este passo.</p>
        ) : (
          <>
            <label htmlFor="confirmar-renumeracao" className="text-sm text-navy-700">
              Digite {PALAVRA_CONFIRMACAO} para trocar {mudam} código(s). Só o código muda; nenhum outro dado do imóvel.
            </label>
            <input
              id="confirmar-renumeracao"
              value={palavra}
              onChange={(e) => setPalavra(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              className={campo}
            />
            <button
              type="button"
              onClick={renumerar}
              disabled={rodando || palavra !== PALAVRA_CONFIRMACAO}
              className={botao}
            >
              {rodando ? "Renumerando..." : "Renumerar todos os códigos"}
            </button>
          </>
        )}
        {resposta && !resposta.ok && <p role="alert" className="text-sm text-red-600">{resposta.erro}</p>}
      </section>
    </div>
  );
}
