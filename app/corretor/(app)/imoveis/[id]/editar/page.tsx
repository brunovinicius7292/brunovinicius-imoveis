import { notFound } from "next/navigation";
import FormEditarImovel from "@/components/corretor/FormEditarImovel";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { buscarImovel, ehUuid } from "@/lib/corretor/repositorio";
import { getSugestoesFormulario } from "@/lib/supabase/imoveis-admin";

export default async function EditarImovel({ params }: { params: { id: string } }) {
  const banco = await exigirCorretor();
  const imovel = ehUuid(params.id) ? await buscarImovel(banco, params.id) : null;
  if (!imovel) notFound();

  return (
    <FormEditarImovel key={imovel.id} imovel={imovel} sugestoes={await getSugestoesFormulario(banco)} />
  );
}
