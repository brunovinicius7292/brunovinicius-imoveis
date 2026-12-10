import { notFound } from "next/navigation";
import AdicionarFotos from "@/components/corretor/AdicionarFotos";
import BotaoCopiar from "@/components/corretor/BotaoCopiar";
import BotaoEnviarImovel from "@/components/corretor/BotaoEnviarImovel";
import BotaoSelecionar from "@/components/corretor/BotaoSelecionar";
import BotaoDuplicar from "@/components/corretor/BotaoDuplicar";
import ConfirmarExclusao from "@/components/corretor/ConfirmarExclusao";
import { excluirImovelDoApp } from "@/app/corretor/actions";
import LinkEditar from "@/components/corretor/LinkEditar";
import Miniatura from "@/components/corretor/Miniatura";
import Galeria from "@/components/public/Galeria";
import InterruptorPublicado from "@/components/corretor/InterruptorPublicado";
import PainelPortaisImovel from "@/components/corretor/PainelPortaisImovel";
import VideoImovel from "@/components/corretor/VideoImovel";
import { CartaoCliente } from "@/components/corretor/Cartoes";
import { blocoFicha, botao, botaoClaro, cartao, colunaFicha, ficha } from "@/components/corretor/estilos";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { buscarImovel, ehUuid } from "@/lib/corretor/repositorio";
import { descreverItem, resumirClientesDoImovel } from "@/lib/corretor/radar";
import { getClientesCompativeis } from "@/lib/supabase/compatibilidade-admin";
import { getFotosDoImovel } from "@/lib/supabase/imoveis";
import { formatarDataHora } from "@/lib/utils/data";
import { formatarMoeda, ROTULOS_FINALIDADE } from "@/lib/utils/preco";
import { obterUrlImovel } from "@/lib/utils/site";

export default async function FichaImovel({ params }: { params: { id: string } }) {
  const banco = await exigirCorretor();
  const imovel = ehUuid(params.id) ? await buscarImovel(banco, params.id) : null;
  if (!imovel) notFound();

  const [compativeis, fotos] = await Promise.all([
    // Mesma lista do admin: compatíveis pelo perfil e os ligados à mão.
    getClientesCompativeis(imovel),
    getFotosDoImovel(imovel.id), // mesma consulta e ordem da página pública
  ]);
  const sugestoes = resumirClientesDoImovel(compativeis);
  const publicado = imovel.publicado === true;
  const linkPublico = obterUrlImovel(imovel.slug);

  return (
    <div className={ficha}>
      <div className={colunaFicha}>
        <div className={`${blocoFicha} order-1`}>
          {fotos.length > 0 ? (
            <Galeria key={fotos.join()} titulo={imovel.titulo} fotos={fotos} />
          ) : (
            <Miniatura
              fotoCapaUrl=""
              videoYoutubeUrl={imovel.videoYoutubeUrl}
              alt={imovel.titulo}
              className="h-56 w-full rounded-2xl"
              largura={1200}
            />
          )}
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
        </div>
        <div className={`${blocoFicha} order-3`}>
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
                  : "Imóvel não publicado: publique para ver sugestões e enviar aos clientes."}
              </p>
            )}
            {/* Repetido aqui para estar à mão junto dos botões "Enviar imóvel". */}
            {publicado && sugestoes.length > 0 && (
              <BotaoCopiar texto={linkPublico} rotulo="Copiar link do imóvel" />
            )}
            <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
              {sugestoes.map((item) => (
                <div key={item.id} className="flex flex-col gap-2">
                  <CartaoCliente cliente={item} extra={descreverItem(item) || undefined} />
                  <BotaoEnviarImovel
                    nome={item.nome}
                    whatsapp={item.whatsapp}
                    titulo={imovel.titulo}
                    link={linkPublico}
                    publicado={publicado}
                    registrar={{ clienteId: item.id, imovelId: imovel.id }}
                  />
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      <div className={colunaFicha}>
        <div className={`${blocoFicha} order-2`}>
          <LinkEditar href={`/corretor/imoveis/${imovel.id}/editar`} className={botao}>
            Editar
          </LinkEditar>
          <InterruptorPublicado id={imovel.id} publicado={publicado} />
          <BotaoCopiar texto={linkPublico} rotulo="Copiar link do imóvel" />
          <BotaoSelecionar id={imovel.id} publicado={publicado} />
          {!publicado && (
            <p className="text-sm text-amber-700">O link só abre para visitantes depois de publicar.</p>
          )}
          <PainelPortaisImovel banco={banco} imovel={imovel} />

          <AdicionarFotos imovelId={imovel.id} />
          <LinkEditar href={`/corretor/imoveis/${imovel.id}/fotos`} className={botaoClaro}>
            Organizar ou apagar fotos
          </LinkEditar>
          <VideoImovel id={imovel.id} titulo={imovel.titulo} link={imovel.videoYoutubeUrl ?? ""} />
        </div>
        <div className={`${blocoFicha} order-4`}>
          <BotaoDuplicar id={imovel.id} />
          <ConfirmarExclusao
            rotulo="Excluir imóvel"
            nome={imovel.titulo}
            avisos={[
              "O imóvel e as fotos são apagados de vez.",
              "Links deste imóvel já enviados deixam de abrir.",
              "Seleções já enviadas passam a abrir sem ele.",
              "Ele sai das sugestões, favoritos e marcações dos clientes.",
              "Para só tirar do site, desligue \"Publicado\".",
            ]}
            excluir={excluirImovelDoApp.bind(null, imovel.id)}
            retirarDaSelecao={imovel.id}
          />
        </div>
      </div>
    </div>
  );
}
