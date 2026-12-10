// Rodapé fixo das telas de edição: erro, alerta de duplicado e botão "Salvar".
// Fica dentro do <form>.
import { botao } from "@/components/corretor/estilos";

export default function BarraSalvar({
  salvando,
  erro,
  alerta,
}: {
  salvando: boolean;
  erro?: string;
  alerta?: React.ReactNode; // substitui o botão quando presente
}) {
  return (
    <>
      <div aria-hidden className="h-28" />
      <div className="fixed inset-x-0 bottom-0 z-20 lg:left-60 max-h-[80vh] overflow-y-auto border-t border-navy-200 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(7,20,41,0.12)]">
        <div className="mx-auto flex max-w-xl flex-col gap-2">
          {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}
          {alerta ?? (
            <button type="submit" disabled={salvando} className={botao}>
              {salvando ? "Salvando..." : "Salvar"}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
