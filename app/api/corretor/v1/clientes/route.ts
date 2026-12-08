import {
  ErroApi,
  PARAMETROS_PAGINA,
  formatarClienteApi,
  invalido,
  lerCorpoCriacao,
  lerParametros,
  paginar,
  responder,
  rota,
} from "@/lib/corretor/api";
import { buscarCliente, criarCliente, lerClientes } from "@/lib/corretor/repositorio";
import { clienteCorrespondeBusca } from "@/lib/corretor/busca";
import { validarCliente } from "@/lib/corretor/validacao";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

export const GET = rota(async (requisicao, banco) => {
  const parametros = lerParametros(requisicao, ["q", ...PARAMETROS_PAGINA]);
  const q = parametros.texto("q") ?? "";
  const clientes = (await lerClientes(banco)).filter((c) => clienteCorrespondeBusca(c, q));
  const { itens, ...pagina } = paginar(clientes, parametros);
  return responder({ dados: itens.map(formatarClienteApi), ...pagina });
});

export const POST = rota(async (requisicao, banco) => {
  const { campos, confirmar } = await lerCorpoCriacao(requisicao);
  const validacao = validarCliente(campos);
  if (!validacao.ok) throw invalido(validacao.erros);

  const resultado = await criarCliente(banco, validacao.linha, confirmar);
  if (resultado.tipo === "duplicado") {
    throw new ErroApi(409, {
      erro: "duplicado",
      existentes: resultado.existentes.map(formatarClienteApi),
    });
  }

  const criado = await buscarCliente(banco, resultado.id);
  return responder({ dados: formatarClienteApi(criado!) }, 201);
});
