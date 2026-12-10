import PassosRenumeracao from "@/components/corretor/PassosRenumeracao";
import { cartao } from "@/components/corretor/estilos";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { PREFIXO_GENERICO, PREFIXOS } from "@/lib/imoveis/codigo";
import { simularRenumeracao } from "@/lib/imoveis/codigo-servidor";

const LIMITE_PREVIA = 500;

// Passo 1: simulação. Nada é gravado nesta tela.
export default async function RenumerarCodigos() {
  const banco = await exigirCorretor();
  const { itens, resumo } = await simularRenumeracao(banco);
  const rotulos = new Map(Object.values(PREFIXOS).map(({ prefixo, rotulo }) => [prefixo, rotulo]));
  // Os que mudam primeiro na prévia.
  const previa = [...itens.filter((i) => i.muda), ...itens.filter((i) => !i.muda)].slice(0, LIMITE_PREVIA);

  return (
    <div className="flex flex-col gap-4 lg:max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-semibold">Renumerar códigos</h1>
        <p className="text-sm text-navy-600">
          Todos os imóveis recebem PREFIXO + número pela ordem de cadastro (o mais antigo primeiro), inclusive os
          que já têm código. Os links já enviados continuam abrindo.
        </p>
      </div>

      <section className={`${cartao} flex flex-col gap-2`} aria-label="Simulação">
        <h2 className="font-display text-lg font-semibold">1. Simulação (nada foi gravado)</h2>
        <ul className="text-base">
          <li>{resumo.total} imóveis</li>
          <li>{resumo.comCodigo} já têm código</li>
          <li>
            <strong>{resumo.mudam}</strong> códigos vão mudar; {resumo.jaCertos} já estão certos
          </li>
        </ul>
        <ul className="flex flex-wrap gap-2 text-sm">
          {resumo.porPrefixo.map(({ prefixo, quantidade }) => (
            <li key={prefixo} className="rounded-full bg-navy-50 px-3 py-1">
              {prefixo} ({rotulos.get(prefixo) ?? "outras categorias"}): {quantidade}
            </li>
          ))}
        </ul>
        {resumo.categoriasSemPrefixo.length > 0 && (
          <p className="text-sm text-amber-800">
            Sem prefixo definido, recebem {PREFIXO_GENERICO}:{" "}
            {resumo.categoriasSemPrefixo.map((c) => `${c.categoria} (${c.quantidade})`).join(", ")}.
          </p>
        )}
        {resumo.repetidosHoje.length > 0 && (
          <p className="text-sm text-amber-800">
            Códigos repetidos hoje: {resumo.repetidosHoje.map((r) => `${r.codigo} (${r.quantidade})`).join(", ")}. A
            renumeração resolve.
          </p>
        )}
      </section>

      {resumo.mudam > 0 ? (
        <PassosRenumeracao mudam={resumo.mudam} />
      ) : (
        <p className={`${cartao} font-semibold text-green-700`}>Todos os códigos já estão certos. Nada a trocar.</p>
      )}

      <section className="flex flex-col gap-2" aria-label="Prévia">
        <h2 className="font-display text-lg font-semibold">Prévia</h2>
        {itens.length > LIMITE_PREVIA && (
          <p className="text-sm text-navy-500">
            Mostrando {LIMITE_PREVIA} de {itens.length}. O arquivo de referência tem todos.
          </p>
        )}
        <ul className="flex flex-col divide-y divide-navy-100 rounded-2xl border border-navy-100 bg-white">
          {previa.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0 truncate text-sm text-navy-800">{item.titulo}</span>
              <span className="shrink-0 font-mono text-sm">
                <span className={item.muda ? "text-navy-400 line-through" : "text-navy-600"}>
                  {item.codigoAtual || "—"}
                </span>
                {item.muda && <span className="font-semibold text-navy-900"> → {item.codigoNovo}</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
