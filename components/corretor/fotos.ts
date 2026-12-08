// Reduz a foto no próprio celular antes de enviar. O limite de corpo das server
// actions é 1 MB, então a qualidade cai até caber.
import { enviarFoto } from "@/app/corretor/actions";

const LADO_MAXIMO = 1600;
const TAMANHO_MAXIMO = 900 * 1024;

async function carregar(arquivo: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(arquivo);
  try {
    const imagem = new Image();
    imagem.src = url;
    await imagem.decode(); // o navegador já aplica a orientação da foto
    return imagem;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function reduzirFoto(arquivo: File): Promise<File> {
  const imagem = await carregar(arquivo);
  let lado = LADO_MAXIMO;
  let qualidade = 0.85;

  for (;;) {
    const escala = Math.min(1, lado / Math.max(imagem.naturalWidth, imagem.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(imagem.naturalWidth * escala);
    canvas.height = Math.round(imagem.naturalHeight * escala);
    const contexto = canvas.getContext("2d");
    if (!contexto) throw new Error("não foi possível processar a foto");
    contexto.fillStyle = "#fff"; // PNG transparente vira fundo branco no JPEG
    contexto.fillRect(0, 0, canvas.width, canvas.height);
    contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", qualidade));
    if (!blob) throw new Error("não foi possível processar a foto");

    if (blob.size <= TAMANHO_MAXIMO || lado <= 800) {
      return new File([blob], arquivo.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    }
    if (qualidade > 0.65) qualidade -= 0.1;
    else lado -= 200;
  }
}

// Uma foto por requisição, na ordem escolhida. Para na primeira falha.
export async function enviarFotosReduzidas(
  imovelId: string,
  arquivos: File[],
  aoProgredir: (enviadas: number) => void
): Promise<{ enviadas: number; erro?: string }> {
  let enviadas = 0;

  for (const arquivo of arquivos) {
    aoProgredir(enviadas);
    try {
      const formData = new FormData();
      formData.set("imovelId", imovelId);
      formData.append("fotos", await reduzirFoto(arquivo));
      const resultado = await enviarFoto(formData);
      if (!resultado.sucesso) return { enviadas, erro: resultado.erro ?? "erro desconhecido" };
    } catch {
      return { enviadas, erro: `falha ao enviar "${arquivo.name}"` };
    }
    enviadas += 1;
  }

  aoProgredir(enviadas);
  return { enviadas };
}
