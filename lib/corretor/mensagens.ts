// Mensagens de WhatsApp que o corretor envia (e pode editar antes). Nada é
// enviado sozinho: só abrimos o wa.me com o texto preenchido.

import { linkWhatsapp, normalizarWhatsapp } from "@/lib/utils/whatsapp";

// Número utilizável: código do país + DDD + número.
export function whatsappValido(whatsapp: string | null | undefined): boolean {
  const digitos = normalizarWhatsapp(whatsapp ?? "");
  return digitos.length >= 12 && digitos.length <= 15;
}

function saudacao(nome: string | null | undefined) {
  const primeiro = (nome ?? "").trim().split(/\s+/)[0];
  return primeiro ? `Oi ${primeiro},` : "Oi,";
}

export function mensagemImovel(nome: string | null | undefined, titulo: string, link: string) {
  return `${saudacao(nome)} dá uma olhadinha nesse imóvel, vê se é o perfil que você procura: ${titulo.trim()} ${link}`;
}

const contarImoveis = (quantidade: number) =>
  quantidade === 1 ? "1 imóvel" : `${quantidade} imóveis`;

export function mensagemSelecao(nome: string | null | undefined, quantidade: number, link: string) {
  return `${saudacao(nome)} separei ${contarImoveis(quantidade)} para você ver: ${link}`;
}

// Para enviar a qualquer pessoa, sem cadastro: não leva nome nem saudação.
export function mensagemCompartilhamento(quantidade: number, link: string) {
  return `Separei ${contarImoveis(quantidade)} para você ver: ${link}`;
}

// Abre o WhatsApp para o corretor escolher o contato.
export function linkWhatsappSemDestinatario(mensagem: string) {
  return `https://wa.me/?text=${encodeURIComponent(mensagem)}`;
}

// null quando não há número utilizável (o botão fica desativado).
export function linkEnvio(whatsapp: string | null | undefined, mensagem: string): string | null {
  return whatsappValido(whatsapp) ? linkWhatsapp(whatsapp!, mensagem) : null;
}
