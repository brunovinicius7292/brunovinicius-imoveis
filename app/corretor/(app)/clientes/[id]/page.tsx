import Link from "next/link";
import { notFound } from "next/navigation";
import BotaoCopiar from "@/components/corretor/BotaoCopiar";
import ConfirmarExclusao from "@/components/corretor/ConfirmarExclusao";
import LinkEditar from "@/components/corretor/LinkEditar";
import MomentoCliente from "@/components/corretor/MomentoCliente";
import { excluirClienteDoApp } from "@/app/corretor/actions";
import { UsarClienteNoEnvio } from "@/components/corretor/BarraSelecao";
import HistoricoCliente from "@/components/corretor/HistoricoCliente";
import RadarCliente from "@/components/corretor/RadarCliente";
import { blocoFicha, botao, botaoClaro, cartao, colunaFicha, ficha } from "@/components/corretor/estilos";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { filtrosDoCliente, paraParametros } from "@/lib/corretor/filtros-imoveis";
import { buscarCliente, ehUuid, lerImoveis } from "@/lib/corretor/repositorio";
import { opcoesParaAdicionar, resumirRadar } from "@/lib/corretor/radar";
import { getAtividadesDoCliente } from "@/lib/supabase/atividades-admin";
import { getRadarDoCliente } from "@/lib/supabase/compatibilidade-admin";
import {
  formatarMinimo,
  ROTULOS_FINALIDADE_CLIENTE,
  ROTULOS_FINANCIAMENTO,
  ROTULOS_PAGAMENTO,
  ROTULOS_TEMPERATURA,
} from "@/lib/utils/cliente";
import { formatarDataHora } from "@/lib/utils/data";
import { formatarMoeda } from "@/lib/utils/preco";
import { formatarWhatsapp, linkWhatsapp, normalizarWhatsapp } from "@/lib/utils/whatsapp";

export default async function FichaCliente({ params }: { params: { id: string } }) {
  const banco = await exigirCorretor();
  const cliente = ehUuid(params.id) ? await buscarCliente(banco, params.id) : null;
  if (!cliente) notFound();

  // Mesmas consultas da tela do cliente no painel admin.
  const [radar, imoveis, atividades] = await Promise.all([
    getRadarDoCliente(cliente),
    lerImoveis(banco),
    getAtividadesDoCliente(cliente.id),
  ]);
  const criterios = [
    ["Finalidade", ROTULOS_FINALIDADE_CLIENTE[cliente.finalidade]],
    ["Quartos (mín.)", formatarMinimo(cliente.quartosMin)],
    ["Vagas (mín.)", formatarMinimo(cliente.vagasMin)],
    ["Valor mínimo", cliente.valorMin != null ? formatarMoeda(cliente.valorMin) : "—"],
    ["Valor máximo", cliente.valorMax != null ? formatarMoeda(cliente.valorMax) : "—"],
    ["Pagamento", ROTULOS_PAGAMENTO[cliente.formaPagamento]],
    ["Financiamento", ROTULOS_FINANCIAMENTO[cliente.financiamento]],
    ["Interesse", cliente.interesseTipos.join(", ") || "Qualquer tipo"],
    ["Temperatura", ROTULOS_TEMPERATURA[cliente.temperatura]],
  ];

  return (
    <div className={ficha}>
      <UsarClienteNoEnvio id={cliente.id} nome={cliente.nome} whatsapp={cliente.whatsapp} />
      <div className={colunaFicha}>
        <div className={`${blocoFicha} order-1`}>
          <div>
            <h1 className="font-display text-2xl font-semibold">{cliente.nome}</h1>
            <p className="text-base text-navy-600">{formatarWhatsapp(cliente.whatsapp)}</p>
            <p className="text-xs text-navy-400">Cadastrado em {formatarDataHora(cliente.criadoEm)}</p>
          </div>
        </div>

        <div className={`${blocoFicha} order-3`}>
          <dl className={`${cartao} grid grid-cols-2 gap-3 xl:grid-cols-3`}>
            {criterios.map(([rotulo, valor]) => (
              <div key={rotulo}>
                <dt className="text-xs uppercase text-navy-400">{rotulo}</dt>
                <dd className="text-base">{valor}</dd>
              </div>
            ))}
          </dl>

          {cliente.observacoes && (
            <div className={cartao}>
              <h2 className="text-xs uppercase text-navy-400">Observações</h2>
              <p className="whitespace-pre-wrap text-base">{cliente.observacoes}</p>
            </div>
          )}
        </div>

        <div className={`${blocoFicha} order-5`}>
          {(cliente.momento === "fechado" || cliente.momento === "encerrado_sem_negocio") && (
            <p className="text-sm text-navy-600">
              Atendimento encerrado: novas sugestões automáticas ficam pausadas. Imóveis adicionados à mão continuam no radar.
            </p>
          )}
          <RadarCliente
            cliente={{ id: cliente.id, nome: cliente.nome, whatsapp: cliente.whatsapp }}
            radar={resumirRadar(radar)}
            opcoes={opcoesParaAdicionar(imoveis, radar)}
          />
        </div>
      </div>

      <div className={colunaFicha}>
        <div className={`${blocoFicha} order-2`}>
          <a href={linkWhatsapp(cliente.whatsapp)} target="_blank" rel="noopener noreferrer" className={botao}>
            Abrir conversa
          </a>
          <BotaoCopiar texto={normalizarWhatsapp(cliente.whatsapp)} rotulo="Copiar WhatsApp" />
          <LinkEditar href={`/corretor/clientes/${cliente.id}/editar`} className={botaoClaro}>
            Editar dados
          </LinkEditar>
          <MomentoCliente
            id={cliente.id}
            momento={cliente.momento}
            motivo={cliente.motivoEncerramento}
          />
        </div>

        <div className={`${blocoFicha} order-4`}>
          <Link href={`/corretor/imoveis?${paraParametros(filtrosDoCliente(cliente))}`} className={botaoClaro}>
            Buscar imóveis para este cliente
          </Link>
        </div>

        <div className={`${blocoFicha} order-6`}>
          <HistoricoCliente clienteId={cliente.id} atividades={atividades} />
        </div>

        <div className={`${blocoFicha} order-7`}>
          <ConfirmarExclusao
            rotulo="Excluir cliente"
            nome={cliente.nome}
            avisos={[
              "O cadastro é apagado de vez.",
              "Favoritos, imóveis ocultos, marcações de enviado e o histórico de atividades vão junto.",
              "Links de seleção já enviados continuam abrindo.",
            ]}
            excluir={excluirClienteDoApp.bind(null, cliente.id)}
          />
        </div>
      </div>
    </div>
  );
}
