import Image from "next/image";
import Link from "next/link";
import { cartao } from "@/components/corretor/estilos";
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
  criadoEm?: string;
}

export function CartaoCliente({ cliente, extra }: { cliente: ClienteResumo; extra?: string }) {
  return (
    <Link href={`/corretor/clientes/${cliente.id}`} className={`${cartao} block active:bg-navy-50`}>
      <p className="text-base font-semibold text-navy-900">{cliente.nome}</p>
      <p className="text-sm text-navy-600">
        {formatarWhatsapp(cliente.whatsapp)} · {ROTULOS_FINALIDADE[cliente.finalidade]}
      </p>
      {extra && <p className="mt-1 text-sm text-gold-700">{extra}</p>}
      <p className="mt-1 text-xs text-navy-400">Cadastrado em {formatarDataHora(cliente.criadoEm)}</p>
    </Link>
  );
}

export function CartaoImovel({ imovel, extra }: { imovel: ImovelResumo; extra?: string }) {
  return (
    <Link href={`/corretor/imoveis/${imovel.id}`} className={`${cartao} flex gap-3 active:bg-navy-50`}>
      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-navy-50">
        {imovel.fotoCapaUrl && (
          <Image src={imovel.fotoCapaUrl} alt="" fill sizes="80px" className="object-cover" />
        )}
      </div>
      <div className="min-w-0">
        <p className="truncate text-base font-semibold text-navy-900">{imovel.titulo}</p>
        <p className="text-sm text-navy-600">
          {formatarMoeda(imovel.preco)} · {imovel.bairro}
        </p>
        <p className="text-xs text-navy-500">
          {ROTULOS_FINALIDADE[imovel.finalidade]} · {imovel.quartos} qto · {imovel.vagas} vaga ·{" "}
          {imovel.publicado ? "Publicado" : "Não publicado"}
        </p>
        {extra && <p className="mt-1 text-sm text-gold-700">{extra}</p>}
        <p className="text-xs text-navy-400">Cadastrado em {formatarDataHora(imovel.criadoEm)}</p>
      </div>
    </Link>
  );
}
