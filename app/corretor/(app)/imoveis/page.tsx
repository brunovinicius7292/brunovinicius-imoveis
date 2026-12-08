import ListaImoveis from "@/components/corretor/ListaImoveis";
import { resumirImovel } from "@/components/corretor/resumos";
import { buscarImoveis } from "@/lib/corretor/consulta-imoveis";
import { lerFiltros } from "@/lib/corretor/filtros-imoveis";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { getSugestoesFormulario } from "@/lib/supabase/imoveis-admin";

export default async function Imoveis({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const banco = await exigirCorretor();
  const { filtros } = lerFiltros((nome) => {
    const valor = searchParams[nome];
    return (Array.isArray(valor) ? valor[0] : valor)?.trim().slice(0, 200) || undefined;
  });

  const [{ itens }, sugestoes] = await Promise.all([
    buscarImoveis(banco, filtros, { agrupar: true }),
    getSugestoesFormulario(banco),
  ]);

  return (
    <ListaImoveis
      filtrosDaUrl={filtros}
      itens={itens.map(({ grupo, imovel }) => ({ grupo, imovel: resumirImovel(imovel) }))}
      categorias={sugestoes.tipos}
      bairros={sugestoes.bairros}
    />
  );
}
