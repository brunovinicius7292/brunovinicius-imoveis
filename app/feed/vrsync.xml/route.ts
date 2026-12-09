// Feed público VRSync para o Grupo OLX (Canal Pro / Gestão Pro: OLX, ZAP
// Imóveis e Viva Real). O portal baixa este endereço periodicamente.
//
// Usa um cliente Supabase anônimo e sem cookies: mesmo que o corretor abra o
// endereço logado, a consulta enxerga só o que o público enxerga (o RLS libera
// apenas imóveis publicados). Nada de clientes é lido aqui.
//
// Em caso de erro responde 503 (e não um feed vazio), para o portal manter os
// anúncios da última leitura em vez de desativá-los.

import { createClient } from "@supabase/supabase-js";
import type { Banco } from "@/lib/corretor/repositorio";
import { lerConfiguracaoFeed } from "@/lib/portais/configuracao";
import { gerarFeed } from "@/lib/portais/feed";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UMA_HORA = 60 * 60;

function clienteAnonimo(): Banco {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (entrada, opcoes) => fetch(entrada, { ...opcoes, cache: "no-store" }) },
  }) as unknown as Banco;
}

export async function GET() {
  const resultado = await gerarFeed(clienteAnonimo(), lerConfiguracaoFeed());

  if (!resultado.ok) {
    const mensagem =
      resultado.motivo === "sem_email"
        ? "Feed indisponível: falta configurar o e-mail do anunciante (VRSYNC_EMAIL)."
        : "Feed temporariamente indisponível. Tente novamente mais tarde.";
    return new Response(mensagem, {
      status: 503,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "Retry-After": "3600",
        "X-Robots-Tag": "noindex",
      },
    });
  }

  return new Response(resultado.xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": `public, max-age=${UMA_HORA}, s-maxage=${UMA_HORA}`,
      "X-Robots-Tag": "noindex",
    },
  });
}
