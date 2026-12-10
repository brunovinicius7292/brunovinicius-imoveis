import BotaoAnunciarPortais from "@/components/corretor/BotaoAnunciarPortais";
import BotaoCopiar from "@/components/corretor/BotaoCopiar";
import CaixaDestaque, { ContadorDestaques } from "@/components/corretor/CaixaDestaque";
import CampoCep from "@/components/corretor/CampoCep";
import SituacaoPortais from "@/components/corretor/SituacaoPortais";
import { CartaoImovel, ImovelResumo } from "@/components/corretor/Cartoes";
import { cartao } from "@/components/corretor/estilos";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { lerConfiguracaoFeed, obterUrlFeed } from "@/lib/portais/configuracao";
import { ColunaPortaisAusente, lerPainelPortais } from "@/lib/portais/dados";
import { AVISO_LEITURA, LIMITE_ANUNCIOS_PORTAIS, textoContador } from "@/lib/portais/limite";
import { AnuncioFeed, compararCompletude } from "@/lib/portais/vrsync";

function resumo({ imovel }: AnuncioFeed): ImovelResumo {
  return {
    id: imovel.id,
    codigo: imovel.codigo ?? undefined,
    titulo: imovel.titulo,
    bairro: imovel.bairro ?? "",
    finalidade: imovel.finalidade,
    preco: imovel.preco ?? 0,
    precoAluguel: imovel.precoAluguel ?? undefined,
    quartos: imovel.quartos ?? 0,
    vagas: imovel.vagas ?? 0,
    publicado: imovel.publicado,
    fotoCapaUrl: imovel.fotos[0]?.url ?? "",
    videoYoutubeUrl: imovel.videoYoutubeUrl ?? undefined,
    criadoEm: imovel.criadoEm,
  };
}

function ItemPortal({ anuncio, feedAtivo }: { anuncio: AnuncioFeed; feedAtivo: boolean }) {
  const { imovel, avaliacao } = anuncio;
  const faltaCep = avaliacao.pendencias.includes("Falta o CEP");
  return (
    <div className="flex flex-col gap-2">
      <CartaoImovel imovel={resumo(anuncio)} />
      <div className={`${cartao} flex flex-col gap-3`}>
        <SituacaoPortais avaliacao={avaliacao} selecionado={imovel.anunciarPortais} feedAtivo={feedAtivo} />
        {faltaCep && !avaliacao.semFoto && <CampoCep id={imovel.id} cep={imovel.cep} />}
        <BotaoAnunciarPortais id={imovel.id} publicado={imovel.publicado} temFoto={!avaliacao.semFoto} />
        <CaixaDestaque id={imovel.id} />
      </div>
    </div>
  );
}

export default async function Portais() {
  const banco = await exigirCorretor();
  const config = lerConfiguracaoFeed();
  const urlFeed = obterUrlFeed();

  let dados: Awaited<ReturnType<typeof lerPainelPortais>>;
  try {
    dados = await lerPainelPortais(banco);
  } catch (erro) {
    if (!(erro instanceof ColunaPortaisAusente)) throw erro;
    return (
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-2xl font-semibold">Portais</h1>
        <p role="alert" className="text-base text-amber-800">
          O banco ainda não tem o campo de seleção dos portais. Aplique a migração
          20261209120000_imoveis_anunciar_portais.sql no Supabase e volte aqui.
        </p>
      </div>
    );
  }

  const selecionados = [...dados.selecionados].sort(compararCompletude);
  const candidatos = [...dados.candidatos].sort(compararCompletude);
  const noFeed = selecionados.filter((a) => a.avaliacao.apto).length;
  const aptosParaSelecionar = candidatos.filter((a) => a.avaliacao.apto).length;
  const feedAtivo = !!config.email;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-2xl font-semibold">Portais</h1>
        <p className="text-sm text-navy-600">OLX, ZAP Imóveis e Viva Real (Grupo OLX), pelo feed VRSync.</p>
      </div>

      <section className={`${cartao} flex flex-col gap-2 lg:max-w-3xl`} aria-label="Endereço do feed">
        <p className="text-sm font-semibold text-navy-700">Endereço do feed (para o Canal Pro)</p>
        <p className="break-all text-base text-navy-900">{urlFeed}</p>
        <BotaoCopiar texto={urlFeed} rotulo="Copiar endereço do feed" />
        <p className="text-sm text-navy-600">
          A seleção funciona mesmo antes de cadastrar este endereço no Grupo OLX. Ela só passa a valer
          nos portais quando o Canal Pro ler o feed. {AVISO_LEITURA.replace("Ele só aparece", "Cada imóvel só aparece")}
        </p>
        {!feedAtivo && (
          <p role="alert" className="text-sm font-semibold text-red-700">
            Falta configurar o e-mail do anunciante (variável VRSYNC_EMAIL). Enquanto isso o feed responde
            “indisponível” e nenhum anúncio é enviado.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-label="Selecionados">
        <h2 className="font-display text-lg font-semibold">
          Selecionados: {textoContador(selecionados.length)}
        </h2>
        <p className="text-sm text-navy-600">
          {noFeed} {noFeed === 1 ? "apto vai" : "aptos vão"} para o feed
          {selecionados.length > noFeed &&
            `; ${selecionados.length - noFeed} ${selecionados.length - noFeed === 1 ? "fica" : "ficam"} de fora até resolver o que falta`}
          .
          {selecionados.length >= LIMITE_ANUNCIOS_PORTAIS && " Limite atingido: remova um para incluir outro."}
        </p>
        <ContadorDestaques />
        {selecionados.length === 0 && (
          <p className="text-sm text-navy-400">Nenhum imóvel selecionado. Escolha na lista abaixo.</p>
        )}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {selecionados.map((anuncio) => (
            <ItemPortal key={anuncio.imovel.id} anuncio={anuncio} feedAtivo={feedAtivo} />
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3" aria-label="Publicados para selecionar">
        <h2 className="font-display text-lg font-semibold">Publicados para selecionar ({candidatos.length})</h2>
        <p className="text-sm text-navy-600">
          Aptos primeiro ({aptosParaSelecionar}), depois os que estão mais perto de cumprir as regras.
        </p>
        {candidatos.length === 0 && <p className="text-sm text-navy-400">Nenhum outro imóvel publicado.</p>}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {candidatos.map((anuncio) => (
            <ItemPortal key={anuncio.imovel.id} anuncio={anuncio} feedAtivo={feedAtivo} />
          ))}
        </div>
      </section>
    </div>
  );
}
