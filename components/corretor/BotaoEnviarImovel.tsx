// Abre o WhatsApp do cliente com a mensagem do imóvel pronta para editar.
import { botao } from "@/components/corretor/estilos";
import { linkEnvio, mensagemImovel } from "@/lib/corretor/mensagens";

export default function BotaoEnviarImovel({
  nome,
  whatsapp,
  titulo,
  link,
  publicado,
}: {
  nome: string;
  whatsapp: string;
  titulo: string;
  link: string; // o mesmo do "Copiar link público"
  publicado: boolean;
}) {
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

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={botao}>
      Enviar imóvel
    </a>
  );
}
