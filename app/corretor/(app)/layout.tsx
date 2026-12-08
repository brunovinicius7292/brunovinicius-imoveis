import { Cabecalho } from "@/components/corretor/Navegacao";
import { exigirCorretor } from "@/lib/corretor/sessao";

export default async function LayoutProtegido({ children }: { children: React.ReactNode }) {
  await exigirCorretor();

  return (
    <>
      <Cabecalho />
      <main className="mx-auto max-w-xl px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-4">
        {children}
      </main>
    </>
  );
}
