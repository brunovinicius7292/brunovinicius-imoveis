"use client";

import { FormEvent, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { botao, campo } from "@/components/corretor/estilos";

export default function LoginCorretor() {
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function entrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    setErro(null);
    setCarregando(true);

    // Mesma autenticação do /login do painel.
    const { error } = await createSupabaseBrowserClient().auth.signInWithPassword({
      email: String(dados.get("email")),
      password: String(dados.get("password")),
    });

    if (error) {
      setCarregando(false);
      setErro("E-mail ou senha inválidos.");
      return;
    }
    window.location.assign("/corretor");
  }

  return (
    <form onSubmit={entrar} className="flex flex-col gap-3">
      <input name="email" type="email" autoComplete="username" required placeholder="E-mail" aria-label="E-mail" className={campo} />
      <input name="password" type="password" autoComplete="current-password" required placeholder="Senha" aria-label="Senha" className={campo} />
      {erro && (
        <p role="alert" className="text-sm text-red-600">
          {erro}
        </p>
      )}
      <button type="submit" disabled={carregando} className={botao}>
        {carregando ? "Entrando..." : "Entrar"}
      </button>
    </form>
  );
}
