"use client";

import { useEffect, useRef, useState } from "react";
import FotoPlaceholder from "@/components/ui/FotoPlaceholder";
import { obterThumbnailYoutube } from "@/lib/utils/youtube";

// Miniatura usada nos cards do Radar de compatibilidade (Imóveis
// compatíveis / Clientes compatíveis): foto de capa real, senão a thumbnail
// do vídeo do YouTube, senão o placeholder — mesma prioridade (foto > vídeo >
// placeholder) e mesma queda maxresdefault -> hqdefault usada nos cards do
// site público (components/public/ImovelCard.tsx / ImagemImovel.tsx). Usa
// <img loading="lazy"> como o restante do site (a única tela que renderizava
// mídia de imóvel com next/image era esta, e o otimizador remoto do Next era
// o motivo de a foto cair no placeholder aqui e aparecer normalmente lá).
export default function FotoCardRadar({
  fotoCapaUrl,
  videoYoutubeUrl,
  alt,
  className = "h-16 w-16 shrink-0 rounded-lg",
  semFoto,
  larguraOtimizada,
}: {
  fotoCapaUrl?: string;
  videoYoutubeUrl?: string;
  alt: string;
  className?: string;
  semFoto?: React.ReactNode;
  // Pede ao Next uma versão leve da foto; se ele falhar, usa a original.
  larguraOtimizada?: number;
}) {
  const temFotoReal = Boolean(fotoCapaUrl);
  // Em miniatura pequena a capa "hq" já basta e pesa bem menos.
  const miniaturaPequena = larguraOtimizada != null && larguraOtimizada <= 384;
  const thumbnailMax = temFotoReal
    ? null
    : obterThumbnailYoutube(videoYoutubeUrl, miniaturaPequena ? "hqdefault" : "maxresdefault");
  const thumbnailFallback = temFotoReal
    ? null
    : obterThumbnailYoutube(videoYoutubeUrl, "hqdefault");

  const fotoLeve =
    fotoCapaUrl && larguraOtimizada
      ? `/_next/image?url=${encodeURIComponent(fotoCapaUrl)}&w=${larguraOtimizada}&q=70`
      : null;

  const [src, setSrc] = useState<string | null>(
    fotoLeve || fotoCapaUrl || thumbnailMax || null
  );

  function usarFallbackOuPlaceholder() {
    if (fotoLeve && src === fotoLeve) {
      setSrc(fotoCapaUrl!);
    } else if (thumbnailFallback && src !== thumbnailFallback) {
      setSrc(thumbnailFallback);
    } else {
      setSrc(null);
    }
  }

  function handleLoad(evento: React.SyntheticEvent<HTMLImageElement>) {
    // O YouTube responde com uma imagem "placeholder" de 120x90 quando a
    // thumbnail em alta resolução (maxresdefault) não existe para o vídeo.
    const img = evento.currentTarget;
    if (img.naturalWidth === 120 && img.naturalHeight === 90) {
      usarFallbackOuPlaceholder();
    }
  }

  // Se a imagem falhou antes de a página ficar interativa, o onError não
  // dispara: confere o elemento depois de montar.
  const imagemRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = imagemRef.current;
    if (img?.complete && img.naturalWidth === 0 && img.getBoundingClientRect().width > 0) {
      usarFallbackOuPlaceholder();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  if (!src) {
    return <>{semFoto ?? <FotoPlaceholder className={className} />}</>;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imagemRef}
      src={src}
      alt={alt}
      width={64}
      height={64}
      loading="lazy"
      onLoad={handleLoad}
      onError={usarFallbackOuPlaceholder}
      className={`${className} object-cover`}
    />
  );
}
