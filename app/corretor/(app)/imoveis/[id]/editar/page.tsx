import { notFound } from "next/navigation";
import BotaoAnunciarPortais from "@/components/corretor/BotaoAnunciarPortais";
import FormEditarImovel from "@/components/corretor/FormEditarImovel";
import { cartao } from "@/components/corretor/estilos";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { buscarImovel, ehUuid } from "@/lib/corretor/repositorio";
import { getSugestoesFormulario } from "@/lib/supabase/imoveis-admin";

export default async function EditarImovel({ params }: { params: { id: string } }) {
  const banco = await exigirCorretor();
  const imovel = ehUuid(params.id) ? await buscarImovel(banco, params.id) : null;
  if (!imovel) notFound();

  return (
    <div className="flex flex-col gap-4">
      {/* Grava na hora, separado do "Salvar" do formulário. */}
      <div className={`${cartao} flex flex-col gap-2`}>
        <p className="text-sm font-semibold text-navy-700">Portais (OLX, ZAP, Viva Real)</p>
        <BotaoAnunciarPortais id={imovel.id} publicado={imovel.publicado === true} temFoto={!!imovel.fotoCapaUrl} />
      </div>
      <FormEditarImovel key={imovel.id} imovel={imovel} sugestoes={await getSugestoesFormulario(banco)} />
    </div>
  );
}
