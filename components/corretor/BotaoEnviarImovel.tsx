"use client";

// Abre o WhatsApp do cliente com a mensagem do imóvel pronta para editar e,
// quando sabe de qual cliente e imóvel se trata, registra a oferta no
// histórico (mesma ação "Ofertar no WhatsApp" do admin: marca como enviado).
import { useRouter } from "next/navigation";
import { botao } from "@/components/corretor/estilos";
import { linkEnvio, mensagemImovel } from "@/lib/corretor/mensagens";
import { registrarOfertaWhatsapp } from "@/app/corretor/radar-actions";

export default function BotaoEnviarImovel({
  nome,
  whatsapp,
  titulo,
  link,
  publicado,
  registrar,
}: {
  nome: string;
  whatsapp: string;
  titulo: string;
  link: string; // o mesmo do "Copiar link público"
  publicado: boolean;
  registrar?: { clienteId: string; imovelId: string };
}) {
  const router = useRouter();

  if (!publicado) {
    return <p className="text-sm text-amber-700">Publique o imóvel para enviar.</p>;
  }

  const href = linkEnvio(whatsapp, mensagemImovel(nome, titulo, link));
  if (!href) {
    return (
      <>
        <button type="button" disabled className={botao}>
          Enviar imóvel
        </button>
        <p className="text-sm text-amber-700">WhatsApp inválido ou ausente.</p>
      </>
    );
  }

  function aoEnviar() {
    if (!registrar) return;
    // Não segura a abertura do WhatsApp: o registro segue em segundo plano.
    registrarOfertaWhatsapp(registrar.clienteId, registrar.imovelId)
      .then((resultado) => resultado.ok && router.refresh())
      .catch(() => {});
  }

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={aoEnviar} className={botao}>
      Enviar imóvel
    </a>
  );
}
