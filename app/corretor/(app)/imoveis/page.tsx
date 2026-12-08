import ListaImoveis from "@/components/corretor/ListaImoveis";
import { resumirImovel } from "@/components/corretor/resumos";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { lerImoveis } from "@/lib/corretor/repositorio";

export default async function Imoveis() {
  const banco = await exigirCorretor();
  const imoveis = await lerImoveis(banco);
  return <ListaImoveis imoveis={imoveis.map(resumirImovel)} />;
}
