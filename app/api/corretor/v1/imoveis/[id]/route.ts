import {
  formatarImovelApi,
  invalido,
  lerCorpo,
  naoEncontrado,
  responder,
  rota,
} from "@/lib/corretor/api";
import { Banco, atualizarImovel, buscarImovel, ehUuid } from "@/lib/corretor/repositorio";
import { validarImovel } from "@/lib/corretor/validacao";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

async function obter(banco: Banco, id = "") {
  const imovel = ehUuid(id) ? await buscarImovel(banco, id) : null;
  if (!imovel) throw naoEncontrado();
  return imovel;
}

export const GET = rota(async (_requisicao, banco, { params }) => {
  return responder({ dados: formatarImovelApi(await obter(banco, params.id)) });
});

export const PATCH = rota(async (requisicao, banco, { params }) => {
  const atual = await obter(banco, params.id);
  const validacao = validarImovel(await lerCorpo(requisicao), formatarImovelApi(atual));
  if (!validacao.ok) throw invalido(validacao.erros);
  if (!Object.keys(validacao.linha).length) throw invalido({ corpo: "nada para atualizar" });

  await atualizarImovel(banco, atual.id, validacao.linha);
  return responder({ dados: formatarImovelApi(await obter(banco, atual.id)) });
});
