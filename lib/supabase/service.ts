// Cliente com a chave de serviço (ignora RLS). SOMENTE no servidor e somente
// pela API /api/corretor, depois de autenticar a requisição. Nunca devolver,
// registrar em log ou expor esta chave.
import "server-only";
import { createClient } from "@supabase/supabase-js";

export function createSupabaseServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error("Supabase de serviço não configurado.");

  return createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
    // O Next 14 guarda respostas de fetch em cache por padrão; aqui não pode.
    global: { fetch: (entrada, opcoes) => fetch(entrada, { ...opcoes, cache: "no-store" }) },
  });
}
