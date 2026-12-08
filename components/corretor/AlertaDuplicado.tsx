import Link from "next/link";
import { botao } from "@/components/corretor/estilos";
import { formatarDataHora } from "@/lib/utils/data";

export default function AlertaDuplicado({
  titulo,
  base,
  itens,
  ocupado,
  aoConfirmar,
}: {
  titulo: string;
  base: string;
  itens: { id: string; titulo: string; detalhe: string; criadoEm?: string }[];
  ocupado: boolean;
  aoConfirmar: () => void;
}) {
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4">
      <p className="font-semibold text-navy-900">{titulo}</p>
      {itens.map((item) => (
        <Link key={item.id} href={`${base}/${item.id}`} className="rounded-xl bg-white p-3">
          <span className="block font-semibold">{item.titulo}</span>
          <span className="block text-sm text-navy-600">{item.detalhe}</span>
          <span className="block text-xs text-navy-400">
            Cadastrado em {formatarDataHora(item.criadoEm)} — toque para abrir
          </span>
        </Link>
      ))}
      <button type="button" disabled={ocupado} onClick={aoConfirmar} className={botao}>
        Salvar mesmo assim
      </button>
    </div>
  );
}
