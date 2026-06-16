import { auth } from "@/lib/auth"
import { isAdmin } from "@/lib/admin"
import { NextResponse } from "next/server"

export default auth(async (req) => {
  const isLoggedIn = !!req.auth
  const { pathname } = req.nextUrl

  // Rotas publicas que nao precisam de autenticacao
  const publicRoutes = ["/", "/welcome", "/welcome-c", "/welcome-d", "/welcome-e", "/welcome-f", "/welcome-g", "/welcome-h", "/welcome-i", "/welcome-j", "/homepage", "/login", "/privacidade", "/termos", "/suporte", "/quiz", "/reset-password", "/checkout-sucesso", "/bem-vindo", "/preview/onboarding"]

  // /cadastro foi removido — redireciona para /
  if (pathname === "/cadastro") {
    return NextResponse.redirect(new URL("/", req.url))
  }

  // /bem-vindo: acessível com session_id (pós-checkout) OU por usuário logado
  // que ainda não completou onboarding (ex: refresh durante o flow, voltou
  // depois de fechar aba etc). Se logado E já completou, manda pra /dash.
  if (pathname === "/bem-vindo") {
    const sessionId = req.nextUrl.searchParams.get("session_id")
    if (!sessionId) {
      if (!isLoggedIn) {
        return NextResponse.redirect(new URL("/login", req.url))
      }
      const onboardingCompleted = (req.auth?.user as Record<string, unknown>)?.onboardingCompleted
      if (onboardingCompleted) {
        return NextResponse.redirect(new URL("/dash", req.url))
      }
      // Logado e onboarding incompleto → deixa passar
    }
  }
  const isPublicRoute = publicRoutes.includes(pathname) || pathname.startsWith("/welcome-") || pathname.startsWith("/privacidade/") || pathname.startsWith("/homepage/") || pathname.startsWith("/api/auth") || pathname.startsWith("/api/pluggy/webhook") || pathname.startsWith("/api/strava/webhook") || pathname.startsWith("/api/stripe") || pathname.startsWith("/api/onboarding") || pathname.startsWith("/api/health") || pathname.startsWith("/api/analytics") || pathname.startsWith("/u/") || pathname.startsWith("/add/") || pathname.startsWith("/quiz") || pathname.startsWith("/api/internal/") || pathname.startsWith("/convite/") || pathname.startsWith("/api/invite/") || pathname.startsWith("/api/resend/") || pathname.startsWith("/api/test-login")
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

  // Paywall: verifica plano direto no DB (não depende do JWT que pode ficar stale)
  if (isLoggedIn && !isPublicRoute) {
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
      || pathname.startsWith("/api/onboarding")
      || pathname.startsWith("/api/health")
      || pathname.startsWith("/api/errors")
      || hasCheckoutParam

    if (!admin && !paywallExempt) {
      // Fetch DB plan status directly (works in Edge runtime, unlike Prisma)
      const userId = (req.auth?.user as Record<string, unknown>)?.id as string | undefined
      let planStatus = (req.auth?.user as Record<string, unknown>)?.planStatus as string | null

      if (userId) {
        try {
          const checkUrl = new URL(`/api/internal/plan-check?uid=${userId}`, req.url)
          const res = await fetch(checkUrl, { cache: "no-store" })
          if (res.ok) {
            const { status } = await res.json()
            if (status) planStatus = status
          }
        } catch {
          // Fallback to JWT planStatus if fetch fails
        }
      }

      if (planStatus !== "active" && planStatus !== "trialing") {
        if (pathname.startsWith("/api/")) {
          return NextResponse.json(
            { error: "Plano inativo", code: "PLAN_INACTIVE" },
            { status: 403 }
          )
        }
        return NextResponse.redirect(new URL("/assinatura", req.url))
      }
    }
  }

  return NextResponse.next()
})

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"]
}
