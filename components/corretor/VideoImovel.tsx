"use client";

// Vídeo do imóvel na ficha: assistir, abrir no YouTube e trocar ou remover.
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Campo } from "@/components/ui/CampoFormulario";
import { botaoClaro, campo, cartao } from "@/components/corretor/estilos";
import { definirVideo } from "@/app/corretor/actions";
import {
  ehLinkYoutubeValido,
  extrairIdYoutube,
  MENSAGEM_VIDEO_INVALIDO,
  obterUrlEmbedYoutube,
} from "@/lib/utils/youtube";

export default function VideoImovel({ id, titulo, link }: { id: string; titulo: string; link: string }) {
  const router = useRouter();
  const [valor, setValor] = useState(link);
  // O link também muda pela tela de edição.
  useEffect(() => setValor(link), [link]);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<{ erro: boolean; texto: string } | null>(null);

  const idVideo = extrairIdYoutube(link);
  const urlEmbed = obterUrlEmbedYoutube(link);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (valor.trim() && !ehLinkYoutubeValido(valor)) {
      setMensagem({ erro: true, texto: MENSAGEM_VIDEO_INVALIDO });
      return;
    }
    setSalvando(true);
    setMensagem(null);
    const resultado = await definirVideo(id, valor).catch(() => ({ ok: false, erro: "Sem conexão." }));
    setSalvando(false);
    if (!resultado.ok) {
      setMensagem({ erro: true, texto: resultado.erro ?? "Não foi possível salvar o vídeo." });
      return;
    }
    setMensagem({ erro: false, texto: valor.trim() ? "Vídeo salvo." : "Vídeo removido." });
    router.refresh();
  }

  return (
    <section className={`${cartao} flex flex-col gap-3`}>
      {urlEmbed && idVideo && (
        <>
          <div className="aspect-video overflow-hidden rounded-xl bg-navy-50">
            <iframe
              src={`${urlEmbed}?playsinline=1&rel=0`}
              title={`Vídeo do imóvel ${titulo}`}
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              allow="encrypted-media; picture-in-picture"
              allowFullScreen
              className="h-full w-full"
            />
          </div>
          {/* Link montado a partir do id, nunca o texto salvo. */}
          <a
            href={`https://www.youtube.com/watch?v=${encodeURIComponent(idVideo)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={botaoClaro}
          >
            Abrir no YouTube
          </a>
        </>
      )}
      <form onSubmit={salvar} className="flex flex-col gap-2">
        <Campo label="Link do YouTube (opcional)">
          <input
            type="url"
            inputMode="url"
            maxLength={300}
            placeholder="https://youtu.be/..."
            value={valor}
            onChange={(e) => {
              setValor(e.target.value);
              setMensagem(null);
            }}
            className={campo}
          />
        </Campo>
        {valor.trim() !== link && (
          <button type="submit" disabled={salvando} className={botaoClaro}>
            {salvando ? "Salvando..." : valor.trim() ? "Salvar vídeo" : "Remover vídeo"}
          </button>
        )}
        {mensagem && (
          <p role={mensagem.erro ? "alert" : "status"} className={`text-sm ${mensagem.erro ? "text-red-600" : "text-green-700"}`}>
            {mensagem.texto}
          </p>
        )}
      </form>
    </section>
  );
}
