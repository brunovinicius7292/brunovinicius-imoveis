import {
  ErroApi,
  PARAMETROS_PAGINA,
  formatarImovelApi,
  invalido,
  lerCorpoCriacao,
  lerParametros,
  paginar,
  responder,
  rota,
} from "@/lib/corretor/api";
import { buscarImovel, criarImovel, lerImoveis } from "@/lib/corretor/repositorio";
import { imovelAtendeFiltros } from "@/lib/corretor/busca";
import { validarImovel } from "@/lib/corretor/validacao";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

const FILTROS = ["q", "publicado", "finalidade", "bairro", "quartos", "vagas", "preco_max"];

export const GET = rota(async (requisicao, banco) => {
  const parametros = lerParametros(requisicao, [...FILTROS, ...PARAMETROS_PAGINA]);
  const publicado = parametros.texto("publicado");
  const finalidade = parametros.texto("finalidade");
  if (publicado && publicado !== "true" && publicado !== "false") {
    throw invalido({ publicado: "use true ou false" });
  }
  if (finalidade && finalidade !== "venda" && finalidade !== "aluguel") {
    throw invalido({ finalidade: "use venda ou aluguel" });
  }

  const filtros = {
    q: parametros.texto("q"),
    publicado: publicado ? publicado === "true" : undefined,
    finalidade: finalidade as "venda" | "aluguel" | undefined,
    bairro: parametros.texto("bairro"),
    quartos: parametros.numero("quartos", { inteiro: true }),
    vagas: parametros.numero("vagas", { inteiro: true }),
    precoMax: parametros.numero("preco_max"),
  };
  const imoveis = (await lerImoveis(banco)).filter((i) => imovelAtendeFiltros(i, filtros));
  const { itens, ...pagina } = paginar(imoveis, parametros);
  return responder({ dados: itens.map(formatarImovelApi), ...pagina });
});

export const POST = rota(async (requisicao, banco) => {
  const { campos, confirmar } = await lerCorpoCriacao(requisicao);
  const validacao = validarImovel(campos);
  if (!validacao.ok) throw invalido(validacao.erros);

  const resultado = await criarImovel(banco, validacao.linha, confirmar);
  if (resultado.tipo === "sem_cidade") throw invalido({ cidade: "é obrigatório" });
  if (resultado.tipo === "duplicado") {
    throw new ErroApi(409, {
      erro: "duplicado",
      existentes: resultado.existentes.map(formatarImovelApi),
    });
  }

  const criado = await buscarImovel(banco, resultado.id);
  return responder({ dados: formatarImovelApi(criado!) }, 201);
});
