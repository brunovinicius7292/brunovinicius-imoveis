import {
  formatarClienteApi,
  invalido,
  lerCorpo,
  naoEncontrado,
  responder,
  rota,
} from "@/lib/corretor/api";
import { Banco, atualizarCliente, buscarCliente, ehUuid } from "@/lib/corretor/repositorio";
import { validarCliente } from "@/lib/corretor/validacao";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

async function obter(banco: Banco, id = "") {
  const cliente = ehUuid(id) ? await buscarCliente(banco, id) : null;
  if (!cliente) throw naoEncontrado();
  return cliente;
}

export const GET = rota(async (_requisicao, banco, { params }) => {
  return responder({ dados: formatarClienteApi(await obter(banco, params.id)) });
});

export const PATCH = rota(async (requisicao, banco, { params }) => {
  const atual = await obter(banco, params.id);
  const validacao = validarCliente(await lerCorpo(requisicao), formatarClienteApi(atual));
  if (!validacao.ok) throw invalido(validacao.erros);
  if (!Object.keys(validacao.linha).length) throw invalido({ corpo: "nada para atualizar" });

  await atualizarCliente(banco, atual.id, validacao.linha);
  return responder({ dados: formatarClienteApi(await obter(banco, atual.id)) });
});
