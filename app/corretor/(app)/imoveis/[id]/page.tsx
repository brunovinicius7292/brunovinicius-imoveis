import Image from "next/image";
import { notFound } from "next/navigation";
import AdicionarFotos from "@/components/corretor/AdicionarFotos";
import BotaoCopiar from "@/components/corretor/BotaoCopiar";
import InterruptorPublicado from "@/components/corretor/InterruptorPublicado";
import VideoImovel from "@/components/corretor/VideoImovel";
import { CartaoCliente } from "@/components/corretor/Cartoes";
import { resumirCliente } from "@/components/corretor/resumos";
import { cartao } from "@/components/corretor/estilos";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { buscarImovel, clientesCompativeis, ehUuid } from "@/lib/corretor/repositorio";
import { getFotosAdmin } from "@/lib/supabase/imoveis-admin";
import { obterUrlPublicaFoto } from "@/lib/supabase/storage";
import { ROTULOS_CLASSIFICACAO } from "@/lib/matching/compatibilidade";
import { formatarDataHora } from "@/lib/utils/data";
import { formatarMoeda, ROTULOS_FINALIDADE } from "@/lib/utils/preco";
import { obterUrlImovel } from "@/lib/utils/site";

export default async function FichaImovel({ params }: { params: { id: string } }) {
  const banco = await exigirCorretor();
  const imovel = ehUuid(params.id) ? await buscarImovel(banco, params.id) : null;
  if (!imovel) notFound();

  const [sugestoes, fotos] = await Promise.all([
    clientesCompativeis(banco, imovel),
    getFotosAdmin(imovel.id),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-display text-2xl font-semibold">{imovel.titulo}</h1>
        <p className="text-lg">
          {formatarMoeda(imovel.preco)}
          {imovel.precoAluguel != null && ` · aluguel ${formatarMoeda(imovel.precoAluguel)}`}
        </p>
        <p className="text-base text-navy-600">
          {ROTULOS_FINALIDADE[imovel.finalidade]} · {imovel.tipo} · {imovel.bairro}, {imovel.cidade}
        </p>
        <p className="text-sm text-navy-600">
          {imovel.quartos} quarto(s) · {imovel.banheiros} banheiro(s) · {imovel.vagas} vaga(s) ·{" "}
          {imovel.areaM2} m²{imovel.codigo ? ` · cód. ${imovel.codigo}` : ""}
        </p>
        <p className="text-xs text-navy-400">Cadastrado em {formatarDataHora(imovel.criadoEm)}</p>
      </div>

      <InterruptorPublicado id={imovel.id} publicado={imovel.publicado === true} />
      <BotaoCopiar texto={obterUrlImovel(imovel.slug)} rotulo="Copiar link público" />
      {imovel.publicado !== true && (
        <p className="text-sm text-amber-700">O link só abre para visitantes depois de publicar.</p>
      )}

      {fotos.length > 0 && (
        <div className="flex gap-2 overflow-x-auto">
          {fotos.map((foto) => (
            <div key={foto.id} className="relative h-28 w-36 shrink-0 overflow-hidden rounded-xl bg-navy-50">
              <Image src={obterUrlPublicaFoto(banco, foto.url)} alt="" fill sizes="144px" className="object-cover" />
            </div>
          ))}
        </div>
      )}
      <AdicionarFotos imovelId={imovel.id} />
      <VideoImovel id={imovel.id} titulo={imovel.titulo} link={imovel.videoYoutubeUrl ?? ""} />

      {imovel.descricao && (
        <div className={cartao}>
          <p className="whitespace-pre-wrap text-base">{imovel.descricao}</p>
        </div>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-semibold">Clientes compatíveis ({sugestoes.length})</h2>
        {sugestoes.length === 0 && (
          <p className="text-sm text-navy-400">
            {imovel.publicado === true
              ? "Nenhum cliente com perfil para este imóvel."
              : "Publique o imóvel para ver sugestões."}
          </p>
        )}
        {sugestoes.map(({ item, classificacao, motivo }) => (
          <CartaoCliente
            key={item.id}
            cliente={resumirCliente(item)}
            extra={`${ROTULOS_CLASSIFICACAO[classificacao]}: ${motivo}`}
          />
        ))}
      </section>
    </div>
  );
}
