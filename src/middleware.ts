import { auth } from "@/lib/auth"
import { isAdmin } from "@/lib/admin"
import { NextResponse } from "next/server"

export default auth(async (req) => {
  const isLoggedIn = !!req.auth
  const { pathname } = req.nextUrl

  // Usuários de teste da FAMÍLIA aguardando aprovação ficam presos na tela de
  // espera até o admin liberar — não acessam onboarding nem o app. Não afeta
  // usuários normais (familyApprovalStatus indefinido). A liberação reseta o
  // JWT via novo login (ver /familia/aguardando).
  if (isLoggedIn) {
    const familyStatus = (req.auth?.user as Record<string, unknown>)?.familyApprovalStatus as string | undefined
    if (familyStatus === "pending") {
      const allowed =
        pathname === "/familia/aguardando" ||
        pathname.startsWith("/api/familia/") ||
        pathname.startsWith("/api/auth")
      if (allowed) return NextResponse.next()
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Aguardando aprovação", code: "FAMILY_PENDING" }, { status: 403 })
      }
      return NextResponse.redirect(new URL("/familia/aguardando", req.url))
    }
  }

  // Locale a gravar no cookie nesta resposta. LPs internacionais (/en, /es)
  // forçam o idioma; assim o checkout volta p/ /bem-vindo já traduzido e o app
  // assume o mesmo idioma. Aplicado ao final, na resposta efetivamente retornada.
  let localeToSet: "en" | "es" | string | null = null
  if (pathname === "/en" || pathname === "/en2" || pathname.startsWith("/en/")) localeToSet = "en"
  else if (pathname === "/es" || pathname === "/es2" || pathname.startsWith("/es/")) localeToSet = "es"

  // Rotas publicas que nao precisam de autenticacao
  const publicRoutes = ["/", "/2", "/en", "/en2", "/es", "/es2", "/welcome", "/welcome-c", "/welcome-d", "/welcome-e", "/welcome-f", "/welcome-g", "/welcome-h", "/welcome-i", "/welcome-j", "/homepage", "/login", "/privacidade", "/termos", "/suporte", "/institucional", "/quiz", "/reset-password", "/checkout-sucesso", "/bem-vindo", "/preview/onboarding", "/30dias"]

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
  const isPublicRoute = publicRoutes.includes(pathname) || pathname.startsWith("/en/") || pathname.startsWith("/es/") || pathname.startsWith("/welcome-") || pathname.startsWith("/privacidade/") || pathname.startsWith("/homepage/") || pathname.startsWith("/api/auth") || pathname.startsWith("/api/pluggy/webhook") || pathname.startsWith("/api/strava/webhook") || pathname.startsWith("/api/stripe") || pathname.startsWith("/api/onboarding") || pathname.startsWith("/api/health") || pathname.startsWith("/api/analytics") || pathname.startsWith("/u/") || pathname.startsWith("/add/") || pathname.startsWith("/quiz") || pathname.startsWith("/api/internal/") || pathname.startsWith("/convite/") || pathname.startsWith("/api/invite/") || pathname.startsWith("/familia/") || pathname.startsWith("/familia-admin/") || pathname.startsWith("/api/familia/") || pathname.startsWith("/api/resend/") || pathname.startsWith("/api/test-login")
    // Webhooks e callbacks OAuth: chamados por terceiros (Apple, Meta, Resend,
    // Google, Strava), sem cookie de sessão. Um redirect aqui derruba o webhook
    // silenciosamente — a Apple não segue redirect. `/api/resend/` acima nem
    // corresponde à rota real, que é `/api/webhooks/resend`.
    || pathname.startsWith("/api/iap/")
    || pathname.startsWith("/api/whatsapp/webhook")
    || pathname.startsWith("/api/webhooks/")
    || pathname.startsWith("/api/google-calendar/callback")
    || pathname.startsWith("/api/strava/callback")
    // Wearables (Whoop/Polar): o webhook chega da marca, sem cookie nenhum, e o
    // callback volta do provedor — os dois seguem o mesmo trilho do Strava. A
    // autorização real do webhook é a assinatura HMAC, validada no handler.
    || pathname.startsWith("/api/whoop/webhook")
    || pathname.startsWith("/api/polar/webhook")
    || pathname.startsWith("/api/whoop/callback")
    || pathname.startsWith("/api/polar/callback")
    || pathname.startsWith("/api/cron/")
  // Se esta logado e tenta acessar login/cadastro, redireciona para o destino correto
  if (isLoggedIn && pathname === "/login") {
    const planStatus = (req.auth?.user as Record<string, unknown>)?.planStatus as string | null
    const onboardingCompleted = (req.auth?.user as Record<string, unknown>)?.onboardingCompleted
    const admin = isAdmin(req.auth?.user?.email)

    // Onboarding incompleto → wizard (perfis de teste "always wizard" caem aqui
    // sempre, pois mantêm onboardingCompleted=false).
    if (onboardingCompleted === false) {
      return NextResponse.redirect(new URL("/bem-vindo", req.url))
    }
    if (!admin && planStatus !== "active" && planStatus !== "trialing") {
      return NextResponse.redirect(new URL("/assinatura", req.url))
    }
    return NextResponse.redirect(new URL("/dash", req.url))
  }

  // Se NAO esta logado e tenta acessar rota protegida, redireciona para /login.
  // Em /api/* devolve 401 JSON: cliente de API (app Flutter) espera um status,
  // não um redirect para HTML de login — que ele leria como resposta de sucesso.
  if (!isLoggedIn && !isPublicRoute) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    return NextResponse.redirect(new URL("/login", req.url))
  }

  // Protecao admin: apenas emails autorizados acessam /admin e /api/admin.
  // /mkt (central de operação de marketing) entra na mesma trava: expõe MRR,
  // CAC real e coortes de receita.
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")
    || pathname.startsWith("/mkt") || pathname.startsWith("/api/mkt")) {
    if (!isAdmin(req.auth?.user?.email)) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      }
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
      // Gate do app mobile: precisa RESPONDER a quem não tem plano (é ele que
      // manda o app abrir o paywall). Bloquear aqui devolveria 403 no lugar da
      // resposta que o app espera.
      || pathname === "/api/me/access"
      // Push continua funcionando sem plano — é assim que o win-back alcança
      // quem cancelou.
      || pathname.startsWith("/api/notifications")
      // Onboarding e suporte: acessíveis mesmo sem plano ativo.
      || pathname.startsWith("/api/tutorial")
      || pathname.startsWith("/api/user/")
      || pathname.startsWith("/api/voice/demo")
      || hasCheckoutParam

    // Kill switch: PAYWALL_MIDDLEWARE=off desliga só o paywall (o resto do
    // middleware continua). Rede de segurança para reativar um gate que passou
    // muito tempo inerte — dá para desligar sem rebuild se algo escapar.
    const paywallLigado = (process.env.PAYWALL_MIDDLEWARE || "on").toLowerCase() !== "off"

    if (!admin && !paywallExempt && paywallLigado) {
      const userId = (req.auth?.user as Record<string, unknown>)?.id as string | undefined
      const jwtStatus = (req.auth?.user as Record<string, unknown>)?.planStatus as string | null | undefined
      const jwtStatusTerminal = !!jwtStatus && jwtStatus !== "active" && jwtStatus !== "trialing"

      let bloquear = false

      if (pathname.startsWith("/api/")) {
        // Rotas de API têm o gate de verdade dentro delas (requireActivePlan lê
        // o banco direto). Aqui só barra o caso óbvio, sem gastar um fetch por
        // request — e nunca barra por informação ausente.
        bloquear = jwtStatusTerminal
      } else if (userId) {
        // Páginas: o banco é a ÚNICA fonte confiável aqui. O `planStatus` do JWT
        // NÃO se atualiza no middleware — o callback `jwt` do NextAuth usa
        // Prisma, que não roda no Edge, então o valor fica congelado no que
        // valia no login. Confiar nele deixaria plano vencido navegando à
        // vontade (foi exatamente o que apareceu no teste pós-deploy).
        try {
          const checkUrl = new URL(`/api/internal/plan-check?uid=${userId}`, req.url)
          const res = await fetch(checkUrl, {
            cache: "no-store",
            headers: { "x-internal-secret": process.env.INTERNAL_API_SECRET || "" },
          })
          if (res.ok) {
            const { status } = await res.json()
            bloquear = status !== "active" && status !== "trialing"
          } else {
            // Não deu para confirmar: na dúvida, deixa entrar. Só barra se o
            // próprio JWT já afirmava um status terminal. Expulsar pagante por
            // falha de infraestrutura é pior que deixar passar uma navegação —
            // a escrita continua bloqueada nas rotas de API.
            bloquear = jwtStatusTerminal
          }
        } catch {
          bloquear = jwtStatusTerminal
        }
      }

      if (bloquear) {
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

  // Repõe o cookie de idioma a partir da preferência do usuário (User.locale,
  // propagada no JWT) quando ele acessa de um device sem o cookie ainda — assim
  // o app já abre traduzido. Não sobrescreve uma escolha manual existente.
  if (!localeToSet && !req.cookies.has("lumeon-locale")) {
    const userLocale = (req.auth?.user as Record<string, unknown>)?.locale as string | undefined
    if (userLocale && userLocale !== "pt-BR") localeToSet = userLocale
  }

  const res = NextResponse.next()
  if (localeToSet) {
    res.cookies.set("lumeon-locale", localeToSet, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365, // 1 ano
      sameSite: "lax",
    })
  }
  return res
})

export const config = {
  // `api/auth` fica FORA do matcher de propósito: este middleware é `auth(...)`,
  // que gera seu próprio token CSRF. Interceptando /api/auth/csrf, a resposta saía
  // com DOIS `__Host-authjs.csrf-token` divergentes — navegador fica com o último e
  // loga, mas o cliente Dart/Flutter fica com o primeiro e todo login morria em
  // MissingCSRF (aparecia no app como "senha inválida"). Nada de segurança muda:
  // /api/auth já era rota pública e isenta de paywall aqui dentro.
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\..*).*)"]
}
