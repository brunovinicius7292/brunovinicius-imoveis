import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { decidirAcesso } from "@/lib/corretor/acesso";

// Segunda barreira, além do middleware. getUser() valida o token no Supabase
// (não confia só no conteúdo do cookie). Toda server action da área do
// corretor precisa chamar isto: uma action pode ser disparada por qualquer URL.
export async function exigirCorretor() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const decisao = decidirAcesso(user?.id);
  if (decisao === "sem_login") redirect("/corretor/login");
  if (decisao === "negado") redirect("/corretor/login?negado=1");

  return supabase;
}
