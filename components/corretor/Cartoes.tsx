import Link from "next/link";
import BotaoAnunciarPortais from "@/components/corretor/BotaoAnunciarPortais";
import BotaoSelecionar from "@/components/corretor/BotaoSelecionar";
import Miniatura from "@/components/corretor/Miniatura";
import { cartao, cartaoLink } from "@/components/corretor/estilos";
import { formatarDataHora } from "@/lib/utils/data";
import { formatarMoeda, ROTULOS_FINALIDADE } from "@/lib/utils/preco";
import { formatarWhatsapp } from "@/lib/utils/whatsapp";

export interface ClienteResumo {
  id: string;
  nome: string;
  whatsapp: string;
  finalidade: "venda" | "aluguel";
  criadoEm: string;
}

export interface ImovelResumo {
  id: string;
  codigo?: string;
  titulo: string;
  bairro: string;
  finalidade: "venda" | "aluguel" | "venda_aluguel";
  preco: number;
  precoAluguel?: number;
  quartos: number;
  vagas: number;
  publicado?: boolean;
  fotoCapaUrl: string;
  videoYoutubeUrl?: string;
  criadoEm?: string;
}

export function CartaoCliente({ cliente, extra }: { cliente: ClienteResumo; extra?: string }) {
  return (
    <Link href={`/corretor/clientes/${cliente.id}`} className={`${cartao} ${cartaoLink} block active:bg-navy-50`}>
      <p className="text-base font-semibold text-navy-900">{cliente.nome}</p>
      <p className="text-sm text-navy-600">
        {formatarWhatsapp(cliente.whatsapp)} · {ROTULOS_FINALIDADE[cliente.finalidade]}
      </p>
      {extra && <p className="mt-1 text-sm text-gold-700">{extra}</p>}
      <p className="mt-1 text-xs text-navy-400">Cadastrado em {formatarDataHora(cliente.criadoEm)}</p>
    </Link>
  );
}

export function CartaoImovel({
  imovel,
  extra,
  finalidadeContexto,
  portais = false,
}: {
  imovel: ImovelResumo;
  extra?: string;
  finalidadeContexto?: "venda" | "aluguel"; // define qual preço aparece
  portais?: boolean; // mostra "Anunciar nos portais" (busca e recentes)
}) {
  const preco =
    finalidadeContexto === "aluguel" && imovel.finalidade === "venda_aluguel"
      ? imovel.precoAluguel
      : imovel.preco;

  return (
    <div className={`${cartao} flex flex-col gap-3 transition [@media(hover:hover)]:hover:border-navy-300`}>
    <Link href={`/corretor/imoveis/${imovel.id}`} className="group flex gap-3 rounded-lg active:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400">
      <Miniatura
        fotoCapaUrl={imovel.fotoCapaUrl}
        videoYoutubeUrl={imovel.videoYoutubeUrl}
        alt=""
        className="h-20 w-20 shrink-0 rounded-lg"
        largura={256}
      />
      <div className="min-w-0">
        <p className="truncate text-base font-semibold text-navy-900 [@media(hover:hover)]:group-hover:underline">{imovel.titulo}</p>
        <p className="text-sm text-navy-600">
          {preco != null ? formatarMoeda(preco) : "Aluguel sem valor"} · {imovel.bairro}
        </p>
        <p className="text-xs text-navy-500">
          {ROTULOS_FINALIDADE[imovel.finalidade]} · {imovel.quartos} qto · {imovel.vagas} vaga ·{" "}
          {imovel.publicado ? "Publicado" : "Não publicado"}
        </p>
        {extra && <p className="mt-1 text-sm text-gold-700">{extra}</p>}
        <p className="text-xs text-navy-400">Cadastrado em {formatarDataHora(imovel.criadoEm)}</p>
      </div>
    </Link>
    <BotaoSelecionar id={imovel.id} publicado={imovel.publicado === true} />
    {portais && (
      <BotaoAnunciarPortais
        id={imovel.id}
        publicado={imovel.publicado === true}
        temFoto={!!imovel.fotoCapaUrl}
        compacto
      />
    )}
    </div>
  );
}
