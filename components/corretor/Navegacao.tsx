"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function BotaoSair({ className = "" }: { className?: string }) {
  async function sair() {
    // "local": sai só deste aparelho, sem derrubar o painel em outros.
    await createSupabaseBrowserClient().auth.signOut({ scope: "local" });
    // Recarrega para descartar da memória qualquer dado já exibido.
    window.location.assign("/corretor/login");
  }

  return (
    <button type="button" onClick={sair} className={className}>
      Sair
    </button>
  );
}

// No app instalado não há botão "voltar" do navegador.
export function Cabecalho() {
  const router = useRouter();
  const inicio = usePathname() === "/corretor";

  return (
    <header className="sticky top-0 z-10 bg-navy-800 pt-[env(safe-area-inset-top)] text-white">
      <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-2">
        {inicio ? (
          <span className="w-20" />
        ) : (
          <button type="button" onClick={() => router.back()} className="h-12 w-20 text-left text-base">
            ‹ Voltar
          </button>
        )}
        <Link href="/corretor" className="flex h-12 items-center font-display text-lg text-gold-300">
          Corretor
        </Link>
        {inicio ? <BotaoSair className="h-12 w-20 text-right text-sm" /> : <span className="w-20" />}
      </div>
    </header>
  );
}
