// Capa do imóvel no app, com a mesma ordem do site: foto de capa, capa do
// vídeo ou "Sem foto".
import FotoCardRadar from "@/components/admin/FotoCardRadar";

export default function Miniatura({
  fotoCapaUrl,
  videoYoutubeUrl,
  alt,
  className,
  largura,
}: {
  fotoCapaUrl: string;
  videoYoutubeUrl?: string;
  alt: string;
  className: string;
  largura: number; // 256 para miniatura, 1200 para a capa grande
}) {
  return (
    <FotoCardRadar
      key={`${fotoCapaUrl}|${videoYoutubeUrl ?? ""}`}
      fotoCapaUrl={fotoCapaUrl}
      videoYoutubeUrl={videoYoutubeUrl}
      alt={alt}
      className={className}
      larguraOtimizada={largura}
      semFoto={
        <div className={`${className} flex items-center justify-center bg-navy-100 text-xs font-medium text-navy-500`}>
          Sem foto
        </div>
      }
    />
  );
}
