"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Campo } from "@/components/ui/CampoFormulario";
import AlertaDuplicado from "@/components/corretor/AlertaDuplicado";
import Progresso from "@/components/corretor/Progresso";
import { botao, campo } from "@/components/corretor/estilos";
import { lerNumero } from "@/components/corretor/numero";
import { enviarFotosReduzidas } from "@/components/corretor/fotos";
import { definirPublicado, ResultadoSalvar, salvarImovel } from "@/app/corretor/actions";
import type { SugestoesFormulario } from "@/lib/supabase/imoveis-admin";
import { ehLinkYoutubeValido, MENSAGEM_VIDEO_INVALIDO } from "@/lib/utils/youtube";

export default function FormImovel({
  sugestoes,
  cidadeInicial,
}: {
  sugestoes: SugestoesFormulario;
  cidadeInicial: string;
}) {
  const router = useRouter();
  const [titulo, setTitulo] = useState("");
  const [finalidade, setFinalidade] = useState("venda");
  const [tipo, setTipo] = useState("");
  const [cidade, setCidade] = useState(cidadeInicial);
  const [bairro, setBairro] = useState("");
  const [preco, setPreco] = useState("");
  const [quartos, setQuartos] = useState("");
  const [banheiros, setBanheiros] = useState("");
  const [vagas, setVagas] = useState("");
  const [area, setArea] = useState("");
  const [descricao, setDescricao] = useState("");
  const [video, setVideo] = useState("");
  const [fotos, setFotos] = useState<File[]>([]);
  const [publicado, setPublicado] = useState(false);

  const [salvando, setSalvando] = useState(false);
  const [enviadas, setEnviadas] = useState<number | null>(null);
  const [resultado, setResultado] = useState<ResultadoSalvar | null>(null);
  // Imóvel já criado, mas algo depois falhou: não deixa criar de novo.
  const [pendencia, setPendencia] = useState<{ id: string; aviso: string } | null>(null);

  async function salvar(confirmar: boolean) {
    if (video.trim() && !ehLinkYoutubeValido(video)) {
      setResultado({ ok: false, erro: MENSAGEM_VIDEO_INVALIDO });
      return;
    }
    setSalvando(true);
    setResultado(null);

    let id: string;
    try {
      // Cria sem publicar; só publica depois que as fotos subirem.
      const resposta = await salvarImovel(
        {
          titulo,
          finalidade,
          tipo,
          cidade: cidade.trim() || undefined,
          bairro,
          preco: lerNumero(preco),
          quartos: lerNumero(quartos) ?? 0,
          banheiros: lerNumero(banheiros) ?? 0,
          vagas: lerNumero(vagas) ?? 0,
          area_m2: lerNumero(area) ?? 0,
          descricao,
          video_youtube_url: video,
          publicado: false,
        },
        confirmar
      );
      if (!resposta.ok) {
        setResultado(resposta);
        setSalvando(false);
        return;
      }
      id = resposta.id;
    } catch {
      setResultado({ ok: false, erro: "Sem conexão. Confira na busca antes de tentar de novo." });
      setSalvando(false);
      return;
    }

    const envio = await enviarFotosReduzidas(id, fotos, setEnviadas);
    if (envio.erro) {
      setPendencia({
        id,
        aviso: `Imóvel salvo SEM publicar. ${envio.enviadas} de ${fotos.length} foto(s) enviada(s): ${envio.erro}.`,
      });
      return;
    }
    if (publicado) {
      const publicacao = await definirPublicado(id, true).catch(() => ({ ok: false }));
      if (!publicacao.ok) {
        setPendencia({ id, aviso: "Imóvel salvo, mas não foi possível publicar." });
        return;
      }
    }
    router.replace(`/corretor/imoveis/${id}`);
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    salvar(false);
  }

  if (pendencia) {
    return (
      <div className="flex flex-col gap-4">
        <p role="alert" className="text-base text-red-600">{pendencia.aviso}</p>
        <Link href={`/corretor/imoveis/${pendencia.id}`} className={botao}>
          Abrir o imóvel
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} onChange={() => setResultado(null)} className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8">
      <div className="flex flex-col gap-4">
        <Campo label="Título" obrigatorio>
          <input required maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} className={campo} />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Finalidade">
            <select value={finalidade} onChange={(e) => setFinalidade(e.target.value)} className={campo}>
              <option value="venda">Venda</option>
              <option value="aluguel">Aluguel</option>
            </select>
          </Campo>
          <Campo label="Categoria" obrigatorio>
            <select required value={tipo} onChange={(e) => setTipo(e.target.value)} className={campo}>
              <option value="">Escolha</option>
              {sugestoes.tipos.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Campo>
          <Campo label="Bairro" obrigatorio>
            <input required list="bairros" value={bairro} onChange={(e) => setBairro(e.target.value)} className={campo} />
          </Campo>
          <Campo label="Cidade" obrigatorio>
            <input required list="cidades" value={cidade} onChange={(e) => setCidade(e.target.value)} className={campo} />
          </Campo>
          <Campo label="Preço (R$)" obrigatorio>
            <input required inputMode="numeric" value={preco} onChange={(e) => setPreco(e.target.value)} className={campo} />
          </Campo>
          <Campo label="Área (m²)">
            <input inputMode="decimal" value={area} onChange={(e) => setArea(e.target.value)} className={campo} />
          </Campo>
        </div>
        <datalist id="bairros">
          {sugestoes.bairros.map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
        <datalist id="cidades">
          {sugestoes.cidades.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <div className="grid grid-cols-3 gap-3">
          <Campo label="Quartos">
            <input inputMode="numeric" value={quartos} onChange={(e) => setQuartos(e.target.value)} className={campo} />
          </Campo>
          <Campo label="Banheiros">
            <input inputMode="numeric" value={banheiros} onChange={(e) => setBanheiros(e.target.value)} className={campo} />
          </Campo>
          <Campo label="Vagas">
            <input inputMode="numeric" value={vagas} onChange={(e) => setVagas(e.target.value)} className={campo} />
          </Campo>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <Campo label="Descrição">
          <textarea rows={5} maxLength={10000} value={descricao} onChange={(e) => setDescricao(e.target.value)} className={campo} />
        </Campo>
        <Campo label="Link do YouTube (opcional)">
          <input type="url" inputMode="url" maxLength={300} placeholder="https://youtu.be/..." value={video} onChange={(e) => setVideo(e.target.value)} className={campo} />
        </Campo>
        <Campo label="Fotos (a primeira vira a capa)">
          <input type="file" accept="image/*" multiple onChange={(e) => setFotos(Array.from(e.target.files ?? []))} className={campo} />
        </Campo>
        <label className="flex min-h-[48px] items-center justify-between text-base font-medium">
          Publicado
          <input type="checkbox" role="switch" checked={publicado} onChange={(e) => setPublicado(e.target.checked)} className="h-7 w-7" />
        </label>

      </div>
      <div className="flex flex-col gap-4 lg:col-span-2 lg:max-w-md">
        {salvando && enviadas !== null && fotos.length > 0 && (
          <Progresso enviadas={enviadas} total={fotos.length} />
        )}
        {resultado && "erro" in resultado && (
          <p role="alert" className="text-sm text-red-600">{resultado.erro}</p>
        )}
        {resultado && "duplicados" in resultado ? (
          <AlertaDuplicado
            titulo="Já existe imóvel com este título e preço."
            base="/corretor/imoveis"
            itens={resultado.duplicados}
            ocupado={salvando}
            aoConfirmar={() => salvar(true)}
          />
        ) : (
          <button type="submit" disabled={salvando} className={botao}>
            {salvando ? "Salvando..." : "Salvar imóvel"}
          </button>
        )}
      </div>
    </form>
  );
}
