import FormCliente from "@/components/corretor/FormCliente";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { getSugestoesInteresse } from "@/lib/supabase/clientes-admin";

export default async function NovoCliente() {
  const banco = await exigirCorretor();
  return <FormCliente sugestoes={await getSugestoesInteresse(banco)} />;
}
