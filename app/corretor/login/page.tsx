import LoginCorretor from "@/components/corretor/LoginCorretor";
import { BotaoSair } from "@/components/corretor/Navegacao";
import { botaoClaro } from "@/components/corretor/estilos";

export default function PaginaLoginCorretor({
  searchParams,
}: {
  searchParams: { negado?: string };
}) {
  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-sm flex-col justify-center gap-4 px-4 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <h1 className="text-center font-display text-2xl font-semibold">Área do Corretor</h1>
      {searchParams.negado ? (
        <>
          <p role="alert" className="text-center text-base text-red-600">
            Esta conta não tem acesso à área do corretor.
          </p>
          <BotaoSair className={botaoClaro} />
        </>
      ) : (
        <LoginCorretor />
      )}
    </main>
  );
}
