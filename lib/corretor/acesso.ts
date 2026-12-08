// Quem pode usar /corretor: só os IDs listados na variável de servidor
// CORRETOR_USER_IDS (separados por vírgula). Lista vazia ou ausente bloqueia
// todo mundo (fail closed). Módulo puro: usado pelo middleware, pelos layouts
// e pelas server actions.

export type DecisaoAcesso = "ok" | "sem_login" | "negado";

export function decidirAcesso(
  usuarioId: string | null | undefined,
  listaIds: string | undefined = process.env.CORRETOR_USER_IDS
): DecisaoAcesso {
  if (!usuarioId) return "sem_login";

  const permitidos = (listaIds ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  return permitidos.includes(usuarioId) ? "ok" : "negado";
}
