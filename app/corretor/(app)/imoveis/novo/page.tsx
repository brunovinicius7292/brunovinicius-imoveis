import FormImovel from "@/components/corretor/FormImovel";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { cidadePadrao, lerImoveis } from "@/lib/corretor/repositorio";
import { getSugestoesFormulario } from "@/lib/supabase/imoveis-admin";

export default async function NovoImovel() {
  const banco = await exigirCorretor();
  const [sugestoes, imoveis] = await Promise.all([getSugestoesFormulario(banco), lerImoveis(banco)]);
  return <FormImovel sugestoes={sugestoes} cidadeInicial={cidadePadrao(imoveis)} />;
}
