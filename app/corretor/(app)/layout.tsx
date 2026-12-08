import { Cabecalho } from "@/components/corretor/Navegacao";
import BarraSelecao, { ClienteDaTelaProvider } from "@/components/corretor/BarraSelecao";
import { SelecaoProvider } from "@/components/public/SelecaoProvider";
import { exigirCorretor } from "@/lib/corretor/sessao";

export default async function LayoutProtegido({ children }: { children: React.ReactNode }) {
  await exigirCorretor();

  return (
    <SelecaoProvider chave="bruno-vinicius-imoveis:selecao-corretor">
      <ClienteDaTelaProvider>
        <Cabecalho />
        <main className="mx-auto max-w-xl px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-4">
          {children}
        </main>
        <BarraSelecao />
      </ClienteDaTelaProvider>
    </SelecaoProvider>
  );
}
