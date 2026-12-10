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

const SECOES = [
  { href: "/corretor", rotulo: "Início" },
  { href: "/corretor/clientes", rotulo: "Clientes" },
  { href: "/corretor/imoveis", rotulo: "Imóveis" },
  { href: "/corretor/portais", rotulo: "Portais" },
];

export function secaoAtiva(caminho: string, href: string): boolean {
  if (href === "/corretor") return caminho === href;
  return caminho === href || caminho.startsWith(`${href}/`);
}

const itemMenu =
  "flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400";

// Menu fixo à esquerda, só em telas largas (a partir de 1024 px).
export function MenuLateral() {
  const caminho = usePathname() ?? "";

  return (
    <nav
      aria-label="Menu principal"
      className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col gap-1 bg-navy-800 p-4 text-white lg:flex"
    >
      <Link href="/corretor" className="mb-6 px-3 font-display text-xl text-gold-300">
        Corretor
      </Link>
      {SECOES.map(({ href, rotulo }) => {
        const ativo = secaoAtiva(caminho, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={ativo ? "page" : undefined}
            className={`${itemMenu} ${ativo ? "bg-gold-400 text-navy-900" : "text-navy-100 hover:bg-navy-700"}`}
          >
            {rotulo}
          </Link>
        );
      })}
      <div className="mt-6 flex flex-col gap-1 border-t border-navy-600 pt-4">
        <Link href="/corretor/imoveis/novo" className={`${itemMenu} text-navy-100 hover:bg-navy-700`}>
          + Cadastrar imóvel
        </Link>
        <Link href="/corretor/clientes/novo" className={`${itemMenu} text-navy-100 hover:bg-navy-700`}>
          + Cadastrar cliente
        </Link>
      </div>
      <p className="mt-auto px-3 text-xs text-navy-300">
        Atalhos: <kbd className="font-semibold">/</kbd> busca · <kbd className="font-semibold">Esc</kbd> fecha
      </p>
      <BotaoSair className={`${itemMenu} text-navy-100 hover:bg-navy-700`} />
    </nav>
  );
}

// No app instalado não há botão "voltar" do navegador. Em telas largas o menu
// lateral substitui este cabeçalho.
export function Cabecalho() {
  const router = useRouter();
  const inicio = usePathname() === "/corretor";

  return (
    <header className="sticky top-0 z-10 bg-navy-800 pt-[env(safe-area-inset-top)] text-white lg:hidden">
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
