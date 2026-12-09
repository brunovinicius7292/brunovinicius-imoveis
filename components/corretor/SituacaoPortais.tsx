// O que falta para o anúncio ser aceito pelos portais (lista de pendências e
// avisos), usado na ficha do imóvel e na tela "Portais".
import type { Avaliacao } from "@/lib/portais/vrsync";

export default function SituacaoPortais({
  avaliacao,
  selecionado,
  feedAtivo,
}: {
  avaliacao: Avaliacao;
  selecionado: boolean;
  feedAtivo: boolean; // e-mail do anunciante configurado
}) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      {avaliacao.apto ? (
        <p className="font-semibold text-green-700">
          {selecionado
            ? feedAtivo
              ? "✓ Apto: está no feed dos portais."
              : "✓ Apto: entra no feed assim que o e-mail do anunciante for configurado."
            : "✓ Apto: cumpre todas as regras dos portais."}
        </p>
      ) : (
        <>
          <p className="font-semibold text-amber-800">
            {avaliacao.semFoto
              ? "Sem foto, não pode ser anunciado."
              : selecionado
                ? "Fora do feed até resolver:"
                : "Para ser aceito pelos portais, falta:"}
          </p>
          {!(avaliacao.semFoto && avaliacao.pendencias.length === 1) && (
            <ul className="list-disc pl-5 text-amber-800">
              {avaliacao.pendencias
                .filter((pendencia) => !pendencia.startsWith("Sem foto"))
                .map((pendencia) => (
                  <li key={pendencia}>{pendencia}</li>
                ))}
            </ul>
          )}
        </>
      )}
      {avaliacao.avisos.map((aviso) => (
        <p key={aviso} className="text-navy-500">{aviso}</p>
      ))}
    </div>
  );
}
