"use client";

import { ChangeEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Progresso from "@/components/corretor/Progresso";
import { botaoClaro } from "@/components/corretor/estilos";
import { enviarFotosReduzidas } from "@/components/corretor/fotos";

export default function AdicionarFotos({ imovelId }: { imovelId: string }) {
  const router = useRouter();
  const [progresso, setProgresso] = useState<{ enviadas: number; total: number } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function escolher(evento: ChangeEvent<HTMLInputElement>) {
    const arquivos = Array.from(evento.target.files ?? []);
    evento.target.value = "";
    if (!arquivos.length) return;

    setErro(null);
    const envio = await enviarFotosReduzidas(imovelId, arquivos, (enviadas) =>
      setProgresso({ enviadas, total: arquivos.length })
    );
    setProgresso(null);
    if (envio.erro) setErro(`${envio.enviadas} de ${arquivos.length} enviada(s): ${envio.erro}.`);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      {progresso ? (
        <Progresso {...progresso} />
      ) : (
        <label className={`${botaoClaro} cursor-pointer`}>
          Adicionar fotos
          <input type="file" accept="image/*" multiple onChange={escolher} className="sr-only" />
        </label>
      )}
      {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}
    </div>
  );
}
