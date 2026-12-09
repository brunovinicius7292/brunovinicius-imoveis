import {
  ErroApi,
  PARAMETROS_PAGINA,
  formatarImovelApi,
  invalido,
  lerCorpoCriacao,
  lerPagina,
  lerParametros,
  responder,
  rota,
} from "@/lib/corretor/api";
import { buscarImovel, criarImovel } from "@/lib/corretor/repositorio";
import { semAcentos } from "@/lib/corretor/busca";
import { buscarImoveis } from "@/lib/corretor/consulta-imoveis";
import { lerFiltros, PARAMETROS_FILTRO } from "@/lib/corretor/filtros-imoveis";
import { getSugestoesFormulario } from "@/lib/supabase/imoveis-admin";
import { validarImovel } from "@/lib/corretor/validacao";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

// Sem `finalidade` e ordenando por preço, a lista vem com o grupo de venda
// seguido do de aluguel, e cada item informa o seu em `grupo`.
export const GET = rota(async (requisicao, banco) => {
  const parametros = lerParametros(requisicao, [...PARAMETROS_FILTRO, ...PARAMETROS_PAGINA]);
  const { filtros, erros } = lerFiltros(parametros.texto);
  if (Object.keys(erros).length) throw invalido(erros);

  if (filtros.categoria) {
    const { tipos } = await getSugestoesFormulario(banco);
    const pedida = semAcentos(filtros.categoria);
    if (!tipos.some((tipo) => semAcentos(tipo) === pedida)) {
      throw invalido({ categoria: `use uma destas: ${tipos.join(", ")}` });
    }
  }

  const { limit, offset, desde } = lerPagina(parametros);
  const agrupar = !filtros.finalidade && filtros.ordem !== "recentes";
  const { itens, total } = await buscarImoveis(banco, filtros, {
    agrupar,
    desde,
    pagina: { limit, offset },
  });

  return responder({
    dados: itens.map(({ grupo, imovel }) => ({
      ...formatarImovelApi(imovel),
      ...(agrupar && { grupo }),
    })),
    total,
    limit,
    offset,
  });
});

export const POST = rota(async (requisicao, banco) => {
  const { campos, confirmar } = await lerCorpoCriacao(requisicao);
  const validacao = validarImovel(campos);
  if (!validacao.ok) throw invalido(validacao.erros);

  const resultado = await criarImovel(banco, validacao.linha, confirmar);
  if (resultado.tipo === "sem_cidade") throw invalido({ cidade: "é obrigatório" });
  // Sem `codigo` no corpo, o código é gerado automaticamente (AP001, CA002...).
  if (resultado.tipo === "codigo_repetido") throw invalido({ codigo: "já é usado por outro imóvel" });
  if (resultado.tipo === "duplicado") {
    throw new ErroApi(409, {
      erro: "duplicado",
      existentes: resultado.existentes.map(formatarImovelApi),
    });
  }

  const criado = await buscarImovel(banco, resultado.id);
  return responder({ dados: formatarImovelApi(criado!) }, 201);
});
