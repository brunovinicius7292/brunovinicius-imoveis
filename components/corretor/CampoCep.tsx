"use client";

// CEP do imóvel, exigido pelo VRSync em todos os anúncios. Não aparece no
// anúncio (o feed mostra só bairro e cidade), mas o portal exige.
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { campo } from "@/components/corretor/estilos";
import { salvarCepPortais } from "@/app/corretor/portais-actions";

export function mascararCep(texto: string): string {
  const digitos = texto.replace(/\D/g, "").slice(0, 8);
  return digitos.length > 5 ? `${digitos.slice(0, 5)}-${digitos.slice(5)}` : digitos;
}

export default function CampoCep({ id, cep }: { id: string; cep: string | null }) {
  const router = useRouter();
  const [valor, setValor] = useState(mascararCep(cep ?? ""));
  const [salvando, setSalvando] = useState(false);
  const [retorno, setRetorno] = useState<{ ok: boolean; texto: string } | null>(null);
  const mudou = valor !== mascararCep(cep ?? "");

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setSalvando(true);
    setRetorno(null);
    const resultado = await salvarCepPortais(id, valor).catch(() => ({ ok: false as const, erro: "Sem conexão. Tente de novo." }));
    setSalvando(false);
    if (!resultado.ok) {
      setRetorno({ ok: false, texto: resultado.erro });
      return;
    }
    setRetorno({ ok: true, texto: resultado.cep ? "CEP salvo." : "CEP removido." });
    router.refresh();
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-1">
      <label className="text-sm font-medium text-navy-700" htmlFor={`cep-${id}`}>
        CEP (exigido pelos portais; não aparece no anúncio)
      </label>
      <div className="flex gap-2">
        <input
          id={`cep-${id}`}
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="45600-000"
          value={valor}
          onChange={(e) => {
            setValor(mascararCep(e.target.value));
            setRetorno(null);
          }}
          className={campo}
        />
        <button
          type="submit"
          disabled={salvando || !mudou}
          className="min-h-[48px] shrink-0 rounded-xl bg-navy-800 px-4 text-base font-semibold text-white disabled:opacity-50"
        >
          {salvando ? "..." : "Salvar"}
        </button>
      </div>
      {retorno && (
        <p role={retorno.ok ? "status" : "alert"} className={`text-sm ${retorno.ok ? "text-green-700" : "text-red-600"}`}>
          {retorno.texto}
        </p>
      )}
    </form>
  );
}
