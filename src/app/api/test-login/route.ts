import { NextRequest, NextResponse } from "next/server";
import { signIn } from "@/lib/auth";

/**
 * GET /api/test-login?key=SECRET
 *
 * Auto-login SEM formulário para um único usuário de TESTE pré-criado.
 * Usado para testar o fluxo de novo usuário (onboarding + tutorial) abrindo
 * apenas uma URL.
 *
 * Segurança:
 *  - Só funciona se TEST_LOGIN_SECRET estiver setado no ambiente (kill switch:
 *    remova a env var e o endpoint volta a responder 404).
 *  - Exige ?key= idêntico ao segredo.
 *  - Loga EXCLUSIVAMENTE no usuário de TEST_LOGIN_EMAIL — nunca em conta real.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.TEST_LOGIN_SECRET;
  const email = process.env.TEST_LOGIN_EMAIL;
  const password = process.env.TEST_LOGIN_PASSWORD;

  // Desligado se não configurado
  if (!secret || !email || !password) {
    return new NextResponse("Not found", { status: 404 });
  }

  const key = req.nextUrl.searchParams.get("key");
  if (key !== secret) {
    return new NextResponse("Not found", { status: 404 });
  }

  try {
    // signIn lança um redirect (NEXT_REDIRECT) em caso de sucesso e anexa o
    // cookie de sessão à resposta de redirect.
    await signIn("credentials", { email, password, redirectTo: "/bem-vindo" });
  } catch (err) {
    // Repassa o redirect de sucesso do NextAuth
    if (err && typeof err === "object" && "digest" in err && String((err as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")) {
      throw err;
    }
    console.error("[test-login] signIn falhou:", err);
    return NextResponse.redirect(new URL("/login?test_login_error=1", req.url));
  }
  // Inalcançável (signIn sempre redireciona), mas satisfaz o tipo de retorno.
  return NextResponse.redirect(new URL("/bem-vindo", req.url));
}
