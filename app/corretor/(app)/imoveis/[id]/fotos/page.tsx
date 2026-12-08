import { notFound } from "next/navigation";
import FotosImovel from "@/components/corretor/FotosImovel";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { buscarImovel, ehUuid, lerFotos } from "@/lib/corretor/repositorio";

export default async function PaginaFotos({ params }: { params: { id: string } }) {
  const banco = await exigirCorretor();
  const imovel = ehUuid(params.id) ? await buscarImovel(banco, params.id) : null;
  if (!imovel) notFound();

  const { fotos, temLegenda } = await lerFotos(banco, imovel.id);
  return <FotosImovel key={imovel.id} imovelId={imovel.id} fotos={fotos} temLegenda={temLegenda} />;
}
