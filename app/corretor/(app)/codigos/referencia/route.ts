// CSV de referência da renumeração (id, título, código antigo e código novo).
// Baixar este arquivo é o que libera a renumeração (ver lib/imoveis/referencia).
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { decidirAcesso } from "@/lib/corretor/acesso";
import { simularRenumeracao } from "@/lib/imoveis/codigo-servidor";
import { gerarCsvReferencia } from "@/lib/imoveis/renumeracao";
import { COOKIE_REFERENCIA, VALIDADE_REFERENCIA_S } from "@/lib/imoveis/referencia";
import type { Banco } from "@/lib/corretor/repositorio";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const banco = createSupabaseServerClient();
  const {
    data: { user },
  } = await banco.auth.getUser();
  if (decidirAcesso(user?.id) !== "ok") {
    return new NextResponse("Acesso negado.", { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  let plano;
  try {
    plano = await simularRenumeracao(banco as Banco);
  } catch (erro) {
    console.error("Erro ao gerar o arquivo de referência:", (erro as Error).message);
    return new NextResponse("Não foi possível gerar o arquivo.", { status: 500, headers: { "Cache-Control": "no-store" } });
  }

  const data = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Bahia" });
  const resposta = new NextResponse(gerarCsvReferencia(plano.itens), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="codigos-imoveis-${data}.csv"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
  resposta.cookies.set(COOKIE_REFERENCIA, plano.hash, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/corretor",
    maxAge: VALIDADE_REFERENCIA_S,
  });
  return resposta;
}
