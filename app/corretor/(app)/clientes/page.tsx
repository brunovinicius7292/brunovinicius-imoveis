import ListaClientes from "@/components/corretor/ListaClientes";
import { resumirClienteParaLista } from "@/components/corretor/resumos";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { lerClientes } from "@/lib/corretor/repositorio";

export default async function Clientes() {
  const banco = await exigirCorretor();
  const clientes = await lerClientes(banco);
  return <ListaClientes clientes={clientes.map(resumirClienteParaLista)} />;
}
