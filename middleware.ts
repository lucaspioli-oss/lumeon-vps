import { auth } from "@/lib/auth"
import { isAdmin } from "@/lib/admin"
import { NextResponse } from "next/server"

export default auth((req) => {
  const isLoggedIn = !!req.auth
  const { pathname } = req.nextUrl

  // Rotas publicas que nao precisam de autenticacao
  const publicRoutes = ["/", "/welcome", "/welcome-c", "/welcome-d", "/welcome-e", "/welcome-f", "/welcome-g", "/welcome-h", "/welcome-i", "/welcome-j", "/homepage", "/login", "/manutencao", "/privacidade", "/termos", "/quiz", "/reset-password", "/checkout-sucesso", "/bem-vindo"]

  // /cadastro foi removido — redireciona para /
  if (pathname === "/cadastro") {
    return NextResponse.redirect(new URL("/", req.url))
  }

  // /bem-vindo só é acessível via checkout do Stripe (exige session_id)
  if (pathname === "/bem-vindo") {
    const sessionId = req.nextUrl.searchParams.get("session_id")
    if (!sessionId) {
      return NextResponse.redirect(new URL(isLoggedIn ? "/dash" : "/login", req.url))
    }
  }
  const isPublicRoute = publicRoutes.includes(pathname) || pathname.startsWith("/welcome-") || pathname.startsWith("/privacidade/") || pathname.startsWith("/homepage/") || pathname.startsWith("/api/auth") || pathname.startsWith("/api/pluggy/webhook") || pathname.startsWith("/api/strava/webhook") || pathname.startsWith("/api/stripe") || pathname.startsWith("/api/onboarding") || pathname.startsWith("/api/health") || pathname.startsWith("/api/analytics") || pathname.startsWith("/u/") || pathname.startsWith("/add/") || pathname.startsWith("/quiz") || pathname.startsWith("/api/internal/") || pathname.startsWith("/convite/") || pathname.startsWith("/api/invite/") || pathname.startsWith("/api/resend/")
  // Se esta logado e tenta acessar login/cadastro, redireciona para o destino correto
  if (isLoggedIn && pathname === "/login") {
    const planStatus = (req.auth?.user as Record<string, unknown>)?.planStatus as string | null
    const onboardingCompleted = (req.auth?.user as Record<string, unknown>)?.onboardingCompleted
    const admin = isAdmin(req.auth?.user?.email)

    if (!admin && planStatus !== "active" && planStatus !== "trialing") {
      return NextResponse.redirect(new URL("/assinatura", req.url))
    }
    return NextResponse.redirect(new URL("/dash", req.url))
  }

  // Se NAO esta logado e tenta acessar rota protegida, redireciona para /login
  if (!isLoggedIn && !isPublicRoute) {
    return NextResponse.redirect(new URL("/login", req.url))
  }

  // Protecao admin: apenas emails autorizados acessam /admin e /api/admin
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    if (!isAdmin(req.auth?.user?.email)) {
      return NextResponse.redirect(new URL("/dash", req.url))
    }
  }

  // Paywall: redireciona para /assinatura se plano nao esta ativo
  if (isLoggedIn && !isPublicRoute) {
    const planStatus = (req.auth?.user as Record<string, unknown>)?.planStatus as string | null
    const admin = isAdmin(req.auth?.user?.email)

    // Rotas isentas do paywall
    const hasCheckoutParam = req.nextUrl.searchParams.get("checkout") === "success"
    const paywallExempt = pathname === "/assinatura"
      || pathname.startsWith("/api/stripe")
      || pathname.startsWith("/api/auth")
      || pathname.startsWith("/api/profile")
      || pathname.startsWith("/admin")
      || pathname.startsWith("/api/admin")
      || pathname === "/settings"
      || pathname.startsWith("/api/settings")
      || hasCheckoutParam

    if (!admin && !paywallExempt && planStatus !== "active" && planStatus !== "trialing") {
      return NextResponse.redirect(new URL("/assinatura", req.url))
    }

  }

  return NextResponse.next()
})

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"]
}
