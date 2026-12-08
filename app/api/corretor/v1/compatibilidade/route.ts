import {
  formatarClienteApi,
  formatarImovelApi,
  invalido,
  lerParametros,
  naoEncontrado,
  responder,
  rota,
} from "@/lib/corretor/api";
import {
  buscarCliente,
  buscarImovel,
  clientesCompativeis,
  ehUuid,
  imoveisCompativeis,
} from "@/lib/corretor/repositorio";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

export const GET = rota(async (requisicao, banco) => {
  const parametros = lerParametros(requisicao, ["cliente_id", "imovel_id"]);
  const clienteId = parametros.texto("cliente_id");
  const imovelId = parametros.texto("imovel_id");
  if (Boolean(clienteId) === Boolean(imovelId)) {
    throw invalido({ consulta: "informe cliente_id ou imovel_id (um só)" });
  }

  if (clienteId) {
    const cliente = ehUuid(clienteId) ? await buscarCliente(banco, clienteId) : null;
    if (!cliente) throw naoEncontrado();
    const sugestoes = await imoveisCompativeis(banco, cliente);
    return responder({
      cliente: formatarClienteApi(cliente),
      dados: sugestoes.map(({ item, classificacao, motivo }) => ({
        classificacao,
        motivo,
        imovel: formatarImovelApi(item),
      })),
    });
  }

  const imovel = ehUuid(imovelId!) ? await buscarImovel(banco, imovelId!) : null;
  if (!imovel) throw naoEncontrado();
  const sugestoes = await clientesCompativeis(banco, imovel);
  return responder({
    imovel: formatarImovelApi(imovel),
    dados: sugestoes.map(({ item, classificacao, motivo }) => ({
      classificacao,
      motivo,
      cliente: formatarClienteApi(item),
    })),
  });
});
