// Motor do radar de compatibilidade entre clientes e imóveis — cálculo 100%
// local (sem IA externa), usado tanto na edição do cliente ("Imóveis
// compatíveis") quanto na edição do imóvel ("Clientes compatíveis").
//
// Regras de negócio (não repetir/alterar sem revisar a tarefa original):
//   - Só imóveis publicados e com status "disponivel" entram no radar.
//   - Clientes com momento "fechado" ou "encerrado_sem_negocio" não entram
//     no radar automático (não recebem novas sugestões nem aparecem como
//     "cliente compatível" na edição de um imóvel) — relações manuais
//     anteriores são preservadas pelas telas que já tratam origem "manual"
//     separadamente.
//   - Finalidade precisa ser compatível (venda/aluguel), usando `preco` para
//     venda e `preco_aluguel` para aluguel — mesma regra de
//     lib/utils/preco.ts#valorParaFinalidade, reaproveitada aqui.
//   - Critérios fortes (bloqueiam se não baterem): tipo do imóvel, valor
//     máximo do cliente e financiamento.
//   - Critérios de mínimo (bloqueiam se o imóvel tiver menos, mas um valor
//     maior continua compatível): quartos e vagas.
//   - Bairro, valor de entrada, parcela máxima, urgência, motivação de
//     compra, observações e andar NÃO entram no cálculo nesta versão.
//   - O resultado é uma classificação interna (Alta/Média/Baixa
//     compatibilidade) — nunca chamada de "probabilidade de venda".

import { Cliente } from "@/lib/types/cliente";
import { Imovel } from "@/lib/types/imovel";
import { Classificacao, ResultadoCompatibilidade } from "@/lib/types/compatibilidade";
import { formatarMoeda, valorParaFinalidade } from "@/lib/utils/preco";
import { capitalizarPalavras, chaveNormalizada } from "@/lib/utils/texto";

export const ROTULOS_CLASSIFICACAO: Record<Classificacao, string> = {
  alta: "Alta compatibilidade",
  media: "Média compatibilidade",
  baixa: "Baixa compatibilidade",
};

const RESULTADO_INCOMPATIVEL: ResultadoCompatibilidade = {
  compativel: false,
  classificacao: "baixa",
  motivos: [],
};

// Momentos em que o cliente não está mais procurando ativamente (negócio já
// fechado ou atendimento encerrado sem negócio) — saem do radar automático.
const MOMENTOS_FORA_DO_RADAR: ReadonlySet<Cliente["momento"]> = new Set([
  "fechado",
  "encerrado_sem_negocio",
]);

function plural(quantidade: number, singular: string, plural: string) {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`;
}

// Avalia um par cliente/imóvel e devolve se são compatíveis, a classificação
// (só relevante quando `compativel` é true) e os motivos legíveis da
// sugestão — ex.: ["Apartamento", "financiável", "até R$ 230.000", "2
// quartos e 1 vaga"].
export function avaliarCompatibilidade(
  cliente: Cliente,
  imovel: Imovel
): ResultadoCompatibilidade {
  if (imovel.publicado !== true) return RESULTADO_INCOMPATIVEL;
  if (imovel.status !== "disponivel") return RESULTADO_INCOMPATIVEL;
  if (MOMENTOS_FORA_DO_RADAR.has(cliente.momento)) return RESULTADO_INCOMPATIVEL;

  const valorReferencia = valorParaFinalidade(imovel, cliente.finalidade);
  if (valorReferencia == null) return RESULTADO_INCOMPATIVEL;

  const interesseTipos = cliente.interesseTipos ?? [];
  const tipoCompativel =
    interesseTipos.length === 0 ||
    interesseTipos.some(
      (tipo) => chaveNormalizada(tipo) === chaveNormalizada(imovel.tipo)
    );
  if (!tipoCompativel) return RESULTADO_INCOMPATIVEL;

  if (cliente.valorMax != null && valorReferencia > cliente.valorMax) {
    return RESULTADO_INCOMPATIVEL;
  }

  if (cliente.financiamento === "precisa_aceita" && !imovel.aceitaFinanciamento) {
    return RESULTADO_INCOMPATIVEL;
  }

  if (cliente.quartosMin > 0 && imovel.quartos < cliente.quartosMin) {
    return RESULTADO_INCOMPATIVEL;
  }

  if (cliente.vagasMin > 0 && imovel.vagas < cliente.vagasMin) {
    return RESULTADO_INCOMPATIVEL;
  }

  // A partir daqui o par já é compatível — a pontuação abaixo só decide o
  // nível (Alta/Média/Baixa), somando até 2 pontos por critério (valor,
  // financiamento, quartos, vagas), com mínimo de 1 ponto quando o critério
  // é neutro (ex.: cliente não definiu valor máximo).
  let pontos = 0;

  if (cliente.valorMax != null) {
    const proporcaoDoOrcamento = valorReferencia / cliente.valorMax;
    pontos += proporcaoDoOrcamento <= 0.85 ? 2 : 1;
  } else {
    pontos += 1;
  }

  if (cliente.financiamento === "precisa_aceita") {
    pontos += 2;
  } else if (cliente.financiamento === "indiferente" && imovel.aceitaFinanciamento) {
    pontos += 2;
  } else {
    pontos += 1;
  }

  if (cliente.quartosMin > 0) {
    pontos += imovel.quartos > cliente.quartosMin ? 2 : 1;
  } else {
    pontos += 1;
  }

  if (cliente.vagasMin > 0) {
    pontos += imovel.vagas > cliente.vagasMin ? 2 : 1;
  } else {
    pontos += 1;
  }

  const proporcao = pontos / 8;
  const classificacao: Classificacao =
    proporcao >= 0.8 ? "alta" : proporcao >= 0.6 ? "media" : "baixa";

  const motivos = [
    capitalizarPalavras(imovel.tipo),
    imovel.aceitaFinanciamento ? "financiável" : null,
    `até ${formatarMoeda(valorReferencia)}`,
    `${plural(imovel.quartos, "quarto", "quartos")} e ${plural(imovel.vagas, "vaga", "vagas")}`,
  ].filter((motivo): motivo is string => Boolean(motivo));

  return { compativel: true, classificacao, motivos };
}

const ORDEM_CLASSIFICACAO: Record<Classificacao, number> = {
  alta: 0,
  media: 1,
  baixa: 2,
};

// Comparador (Alta > Média > Baixa) para usar em Array#sort — reaproveitado
// tanto para listas de imóveis quanto de clientes.
export function compararClassificacao(a: Classificacao, b: Classificacao): number {
  return ORDEM_CLASSIFICACAO[a] - ORDEM_CLASSIFICACAO[b];
}

// Ordena por classificação (Alta > Média > Baixa), mantendo a ordem relativa
// original dentro de cada nível (sort estável).
export function ordenarPorClassificacao<T extends { classificacao: Classificacao }>(
  itens: T[]
): T[] {
  return [...itens].sort((a, b) => compararClassificacao(a.classificacao, b.classificacao));
}

// Motivo curto de uma sugestão, ex.: "2 quartos, 1 vaga, dentro do orçamento".
// Só faz sentido para um par já aprovado por avaliarCompatibilidade.
export function resumirMotivo(cliente: Cliente, imovel: Imovel): string {
  return [
    plural(imovel.quartos, "quarto", "quartos"),
    plural(imovel.vagas, "vaga", "vagas"),
    cliente.valorMax != null ? "dentro do orçamento" : "sem teto de valor definido",
    cliente.financiamento === "precisa_aceita" ? "aceita financiamento" : null,
  ]
    .filter(Boolean)
    .join(", ");
}

export interface Sugestao<T> {
  item: T;
  classificacao: Classificacao;
  motivo: string;
}

function sugerir<T>(
  itens: T[],
  par: (item: T) => [Cliente, Imovel]
): Sugestao<T>[] {
  const sugestoes = itens.flatMap((item) => {
    const [cliente, imovel] = par(item);
    const resultado = avaliarCompatibilidade(cliente, imovel);
    return resultado.compativel
      ? [{ item, classificacao: resultado.classificacao, motivo: resumirMotivo(cliente, imovel) }]
      : [];
  });
  return ordenarPorClassificacao(sugestoes);
}

// Sugestões nos dois sentidos, usadas pela área do corretor e pela API.
// `ocultos` são os ids marcados como "ocultar para este cliente".
export function sugerirImoveis(
  cliente: Cliente,
  imoveis: Imovel[],
  ocultos: ReadonlySet<string> = new Set()
): Sugestao<Imovel>[] {
  return sugerir(
    imoveis.filter((imovel) => !ocultos.has(imovel.id)),
    (imovel) => [cliente, imovel]
  );
}

export function sugerirClientes(
  imovel: Imovel,
  clientes: Cliente[],
  ocultos: ReadonlySet<string> = new Set()
): Sugestao<Cliente>[] {
  return sugerir(
    clientes.filter((cliente) => !ocultos.has(cliente.id)),
    (cliente) => [cliente, imovel]
  );
}
