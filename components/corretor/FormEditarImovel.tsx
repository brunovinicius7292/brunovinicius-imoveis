"use client";

// Edição completa do imóvel no celular: os mesmos campos do painel admin.
import { FormEvent, useState } from "react";
import { Campo } from "@/components/ui/CampoFormulario";
import AlertaDuplicado from "@/components/corretor/AlertaDuplicado";
import BarraSalvar from "@/components/corretor/BarraSalvar";
import { campo, cartao } from "@/components/corretor/estilos";
import { lerNumero, numeroParaCampo as paraTexto } from "@/components/corretor/numero";
import { useAvisoSaida } from "@/components/corretor/useAvisoSaida";
import { editarImovel, ResultadoSalvar } from "@/app/corretor/actions";
import type { SugestoesFormulario } from "@/lib/supabase/imoveis-admin";
import type { Finalidade, Imovel } from "@/lib/types/imovel";
import { ehLinkYoutubeValido, MENSAGEM_VIDEO_INVALIDO } from "@/lib/utils/youtube";
import { ROTULOS_FINALIDADE } from "@/lib/utils/preco";

export default function FormEditarImovel({
  imovel,
  sugestoes,
}: {
  imovel: Imovel;
  sugestoes: SugestoesFormulario;
}) {
  const inicial = () => ({
    codigo: imovel.codigo ?? "",
    titulo: imovel.titulo,
    descricao: imovel.descricao ?? "",
    finalidade: imovel.finalidade as Finalidade,
    tipo: imovel.tipo,
    cidade: imovel.cidade,
    bairro: imovel.bairro,
    preco: paraTexto(imovel.preco),
    precoAluguel: paraTexto(imovel.precoAluguel),
    quartos: paraTexto(imovel.quartos),
    banheiros: paraTexto(imovel.banheiros),
    vagas: paraTexto(imovel.vagas),
    areaM2: paraTexto(imovel.areaM2),
    video: imovel.videoYoutubeUrl ?? "",
    aceitaFinanciamento: !!imovel.aceitaFinanciamento,
    destaque: !!imovel.destaque,
    publicado: imovel.publicado === true,
  });
  const [valores, setValores] = useState(inicial);
  const [salvo, setSalvo] = useState(() => JSON.stringify(inicial()));
  const [salvando, setSalvando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoSalvar | null>(null);
  const sair = useAvisoSaida(JSON.stringify(valores) !== salvo);

  type Valores = typeof valores;
  const mudar = <K extends keyof Valores>(chave: K, valor: Valores[K]) => {
    setValores((atual) => ({ ...atual, [chave]: valor }));
    setResultado(null); // o alerta de duplicado é conferido de novo
  };
  const texto = (chave: "codigo" | "titulo" | "tipo" | "cidade" | "bairro" | "preco" | "precoAluguel" | "quartos" | "banheiros" | "vagas" | "areaM2") => ({
    value: valores[chave],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => mudar(chave, e.target.value),
    className: campo,
  });
  const vendaEAluguel = valores.finalidade === "venda_aluguel";

  async function salvar(confirmar: boolean) {
    if (valores.video.trim() && !ehLinkYoutubeValido(valores.video)) {
      setResultado({ ok: false, erro: MENSAGEM_VIDEO_INVALIDO });
      return;
    }
    setSalvando(true);
    setResultado(null);
    try {
      const resposta = await editarImovel(
        imovel.id,
        {
          codigo: valores.codigo,
          titulo: valores.titulo,
          descricao: valores.descricao,
          finalidade: valores.finalidade,
          tipo: valores.tipo,
          cidade: valores.cidade,
          bairro: valores.bairro,
          preco: lerNumero(valores.preco),
          preco_aluguel: vendaEAluguel ? lerNumero(valores.precoAluguel) : null,
          quartos: lerNumero(valores.quartos) ?? 0,
          banheiros: lerNumero(valores.banheiros) ?? 0,
          vagas: lerNumero(valores.vagas) ?? 0,
          area_m2: lerNumero(valores.areaM2) ?? 0,
          aceita_financiamento: valores.aceitaFinanciamento,
          destaque: valores.destaque,
          publicado: valores.publicado,
          video_youtube_url: valores.video,
        },
        confirmar
      );
      if (resposta.ok) {
        setSalvo(JSON.stringify(valores));
        sair(`/corretor/imoveis/${imovel.id}`);
        return;
      }
      setResultado(resposta);
    } catch {
      setResultado({ ok: false, erro: "Sem conexão. Suas alterações continuam na tela." });
    }
    setSalvando(false);
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    salvar(false);
  }

  const interruptor = (rotulo: string, marcado: boolean, aoMudar: (v: boolean) => void) => (
    <label className="flex min-h-[48px] items-center justify-between gap-3 text-base font-medium">
      {rotulo}
      <input type="checkbox" role="switch" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} className="h-7 w-7 shrink-0" />
    </label>
  );

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8">
      <h1 className="font-display text-xl font-semibold lg:col-span-2">Editar imóvel</h1>
      <div className="flex flex-col gap-4">
        <Campo label="Título" obrigatorio>
          <input required maxLength={200} {...texto("titulo")} />
        </Campo>
        <Campo label="Código">
          <input maxLength={50} {...texto("codigo")} />
        </Campo>
        <Campo label="Finalidade" obrigatorio>
          <select value={valores.finalidade} onChange={(e) => mudar("finalidade", e.target.value as Finalidade)} className={campo}>
            {Object.entries(ROTULOS_FINALIDADE).map(([v, r]) => (
              <option key={v} value={v}>{r}</option>
            ))}
          </select>
        </Campo>
        <Campo label="Categoria" obrigatorio>
          <input required maxLength={100} list="categorias" {...texto("tipo")} />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Cidade" obrigatorio>
            <input required maxLength={100} list="cidades" {...texto("cidade")} />
          </Campo>
          <Campo label="Bairro" obrigatorio>
            <input required maxLength={100} list="bairros" {...texto("bairro")} />
          </Campo>
          <Campo label={valores.finalidade === "aluguel" ? "Aluguel (R$)" : "Venda (R$)"} obrigatorio>
            <input required inputMode="decimal" {...texto("preco")} />
          </Campo>
          {vendaEAluguel && (
            <Campo label="Aluguel (R$)" obrigatorio>
              <input required inputMode="decimal" {...texto("precoAluguel")} />
            </Campo>
          )}
          <Campo label="Área (m²)" obrigatorio>
            <input required inputMode="decimal" {...texto("areaM2")} />
          </Campo>
        </div>
        <datalist id="categorias">
          {sugestoes.tipos.map((t) => <option key={t} value={t} />)}
        </datalist>
        <datalist id="cidades">
          {sugestoes.cidades.map((c) => <option key={c} value={c} />)}
        </datalist>
        <datalist id="bairros">
          {sugestoes.bairros.map((b) => <option key={b} value={b} />)}
        </datalist>
        <div className="grid grid-cols-3 gap-3">
          <Campo label="Quartos">
            <input inputMode="numeric" {...texto("quartos")} />
          </Campo>
          <Campo label="Banheiros">
            <input inputMode="numeric" {...texto("banheiros")} />
          </Campo>
          <Campo label="Vagas">
            <input inputMode="numeric" {...texto("vagas")} />
          </Campo>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <Campo label="Descrição">
          <textarea rows={8} maxLength={10000} value={valores.descricao} onChange={(e) => mudar("descricao", e.target.value)} className={campo} />
        </Campo>
        <Campo label="Vídeo do YouTube">
          <input type="url" inputMode="url" maxLength={300} placeholder="https://youtu.be/..." value={valores.video} onChange={(e) => mudar("video", e.target.value)} className={campo} />
        </Campo>
        <div className={cartao}>
          {interruptor("Publicado no site", valores.publicado, (v) => mudar("publicado", v))}
          {interruptor("Destaque", valores.destaque, (v) => mudar("destaque", v))}
          {interruptor("Não aceita financiamento", !valores.aceitaFinanciamento, (v) => mudar("aceitaFinanciamento", !v))}
        </div>

      </div>
      <div className="lg:col-span-2">
        <BarraSalvar
          salvando={salvando}
          erro={resultado && "erro" in resultado ? resultado.erro : undefined}
          alerta={
            resultado && "duplicados" in resultado ? (
              <AlertaDuplicado
                titulo="Já existe outro imóvel com este título e preço."
                base="/corretor/imoveis"
                itens={resultado.duplicados}
                ocupado={salvando}
                aoConfirmar={() => salvar(true)}
              />
            ) : undefined
          }
        />
      </div>
    </form>
  );
}
