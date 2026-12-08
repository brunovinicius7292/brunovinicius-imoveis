import { notFound } from "next/navigation";
import FormCliente from "@/components/corretor/FormCliente";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { buscarCliente, ehUuid } from "@/lib/corretor/repositorio";
import { getSugestoesInteresse } from "@/lib/supabase/clientes-admin";

export default async function EditarCliente({ params }: { params: { id: string } }) {
  const banco = await exigirCorretor();
  const cliente = ehUuid(params.id) ? await buscarCliente(banco, params.id) : null;
  if (!cliente) notFound();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-xl font-semibold">Editar cliente</h1>
      <FormCliente key={cliente.id} cliente={cliente} sugestoes={await getSugestoesInteresse(banco)} />
    </div>
  );
}
