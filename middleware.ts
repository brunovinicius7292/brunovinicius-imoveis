import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decidirAcesso } from "@/lib/corretor/acesso";

export async function middleware(request: NextRequest) {
  // A sessão pode vir dividida em vários cookies: guarda todos os que o
  // Supabase pedir para gravar e aplica na resposta final (inclusive redirect).
  const cookiesParaGravar = new Map<string, { name: string; value: string } & CookieOptions>();

  function gravar(name: string, value: string, options: CookieOptions) {
    request.cookies.set({ name, value, ...options });
    cookiesParaGravar.set(name, { name, value, ...options });
  }

  function comCookies(response: NextResponse) {
    cookiesParaGravar.forEach((cookie) => response.cookies.set(cookie));
    return response;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          gravar(name, value, options);
        },
        remove(name: string, options: CookieOptions) {
          gravar(name, "", options);
        },
      },
    }
  );

  const seguir = () => comCookies(NextResponse.next({ request: { headers: request.headers } }));
  const irPara = (caminho: string) =>
    comCookies(NextResponse.redirect(new URL(caminho, request.url)));

  const { pathname } = request.nextUrl;

  // Área do corretor: login válido E id presente em CORRETOR_USER_IDS.
  if (pathname === "/corretor" || pathname.startsWith("/corretor/")) {
    // getUser() valida o token no Supabase, não só o conteúdo do cookie.
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const decisao = decidirAcesso(user?.id);

    if (pathname === "/corretor/login") {
      return decisao === "ok" ? irPara("/corretor") : seguir();
    }
    if (decisao === "sem_login") return irPara("/corretor/login");
    if (decisao === "negado") return irPara("/corretor/login?negado=1");
    return seguir();
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  const ehRotaAdmin = pathname.startsWith("/admin");
  const ehPaginaLogin = pathname === "/login";

  // Sem sessão tentando acessar o painel → manda para o login
  if (ehRotaAdmin && !session) {
    return irPara("/login");
  }

  // Já autenticado tentando acessar o login → manda direto para o painel
  if (ehPaginaLogin && session) {
    return irPara("/admin");
  }

  return seguir();
}

export const config = {
  // "/corretor/:path*" também cobre "/corretor". Os arquivos do PWA ficam fora
  // (/corretor.webmanifest, /corretor-sw.js, /corretor-icones/...).
  matcher: ["/admin/:path*", "/login", "/corretor/:path*"],
};
