import Link from "next/link";
import { CartaoCliente, CartaoImovel } from "@/components/corretor/Cartoes";
import { resumirCliente, resumirImovel } from "@/components/corretor/resumos";
import { botao, botaoClaro } from "@/components/corretor/estilos";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { lerClientes, lerImoveis } from "@/lib/corretor/repositorio";

export default async function InicioCorretor() {
  const banco = await exigirCorretor();
  const [clientes, imoveis] = await Promise.all([lerClientes(banco), lerImoveis(banco)]);

  return (
    <div className="flex flex-col gap-6">
      <nav className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link href="/corretor/clientes" className={`${botao} min-h-[88px] text-center`}>Buscar cliente</Link>
        <Link href="/corretor/imoveis" className={`${botao} min-h-[88px] text-center`}>Buscar imóvel</Link>
        <Link href="/corretor/imoveis/novo" className={`${botaoClaro} min-h-[88px] text-center`}>Cadastrar imóvel</Link>
        <Link href="/corretor/clientes/novo" className={`${botaoClaro} min-h-[88px] text-center`}>Cadastrar cliente</Link>
        <Link href="/corretor/portais" className={`${botaoClaro} col-span-2 text-center`}>
          Portais (OLX, ZAP, Viva Real)
        </Link>
        <Link href="/corretor/codigos" className={`${botaoClaro} col-span-2 text-center`}>
          Renumerar códigos dos imóveis
        </Link>
      </nav>

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start">
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-semibold">Clientes recentes</h2>
          {clientes.slice(0, 5).map((c) => (
            <CartaoCliente key={c.id} cliente={resumirCliente(c)} />
          ))}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-semibold">Imóveis recentes</h2>
          {imoveis.slice(0, 5).map((i) => (
            <CartaoImovel key={i.id} imovel={resumirImovel(i)} portais />
          ))}
        </section>
      </div>
    </div>
  );
}
