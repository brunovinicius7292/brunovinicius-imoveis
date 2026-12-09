"use server";

// Renumeração em lote dos códigos de TODOS os imóveis. Só roda com:
//   1. usuário do corretor (CORRETOR_USER_IDS);
//   2. o arquivo de referência baixado (cookie com o mesmo plano);
//   3. a palavra RENUMERAR digitada.

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { executarRenumeracao, ResultadoRenumeracao, simularRenumeracao } from "@/lib/imoveis/codigo-servidor";
import { COOKIE_REFERENCIA, PALAVRA_CONFIRMACAO } from "@/lib/imoveis/referencia";

export type RespostaRenumeracao = { ok: true; resultado: ResultadoRenumeracao } | { ok: false; erro: string };

export async function renumerarCodigos(confirmacao: string): Promise<RespostaRenumeracao> {
  const banco = await exigirCorretor();
  if (confirmacao !== PALAVRA_CONFIRMACAO) {
    return { ok: false, erro: `Digite ${PALAVRA_CONFIRMACAO} para confirmar.` };
  }

  const baixado = cookies().get(COOKIE_REFERENCIA)?.value;
  if (!baixado) {
    return { ok: false, erro: "Baixe o arquivo de referência (CSV) antes de renumerar." };
  }

  try {
    const plano = await simularRenumeracao(banco);
    if (plano.hash !== baixado) {
      return {
        ok: false,
        erro: "Os imóveis mudaram depois do download. Baixe o arquivo de referência de novo e confira.",
      };
    }

    const resultado = await executarRenumeracao(banco, plano.itens);
    // Com erro, o cookie fica: rodar de novo termina a troca com o mesmo arquivo.
    if (resultado.erros.length === 0) {
      cookies().set(COOKIE_REFERENCIA, "", { path: "/corretor", maxAge: 0 });
    }
    revalidatePath("/corretor", "layout");
    revalidatePath("/admin/imoveis");
    return { ok: true, resultado };
  } catch (erro) {
    console.error("Erro na renumeração dos códigos:", (erro as Error).message);
    return { ok: false, erro: "Não foi possível renumerar. Nada foi perdido: rode de novo para terminar." };
  }
}
