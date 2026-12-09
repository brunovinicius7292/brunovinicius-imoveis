// Bloco "Portais" da ficha do imóvel: botão, contador, o que falta e o CEP.
import Link from "next/link";
import BotaoAnunciarPortais from "@/components/corretor/BotaoAnunciarPortais";
import CampoCep from "@/components/corretor/CampoCep";
import SituacaoPortais from "@/components/corretor/SituacaoPortais";
import { cartao } from "@/components/corretor/estilos";
import type { Banco } from "@/lib/corretor/repositorio";
import { lerConfiguracaoFeed } from "@/lib/portais/configuracao";
import { avaliarImovelPorId } from "@/lib/portais/dados";
import type { Imovel } from "@/lib/types/imovel";

export default async function PainelPortaisImovel({ banco, imovel }: { banco: Banco; imovel: Imovel }) {
  const anuncio = await avaliarImovelPorId(banco, imovel.id).catch((erro) => {
    console.error("Erro ao avaliar o imóvel para os portais:", (erro as Error).message);
    return null;
  });

  return (
    <section className={`${cartao} flex flex-col gap-3`} aria-label="Portais">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">Portais (OLX, ZAP, Viva Real)</h2>
        <Link href="/corretor/portais" className="text-sm font-semibold text-navy-800 underline">
          Ver seleção
        </Link>
      </div>
      <BotaoAnunciarPortais id={imovel.id} publicado={imovel.publicado === true} temFoto={!!imovel.fotoCapaUrl} />
      {anuncio ? (
        <SituacaoPortais
          avaliacao={anuncio.avaliacao}
          selecionado={anuncio.imovel.anunciarPortais}
          feedAtivo={!!lerConfiguracaoFeed().email}
        />
      ) : (
        <p className="text-sm text-navy-500">Não foi possível conferir as regras dos portais agora.</p>
      )}
      <CampoCep id={imovel.id} cep={imovel.cep ?? null} />
    </section>
  );
}
