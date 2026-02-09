import { auth } from "@/lib/auth"
import { NextResponse } from "next/server"

export default auth((req) => {
  const isLoggedIn = !!req.auth
  const { pathname } = req.nextUrl

  // Rotas publicas que nao precisam de autenticacao
  const publicRoutes = ["/welcome", "/login", "/cadastro"]
  const isPublicRoute = publicRoutes.includes(pathname) || pathname.startsWith("/api/auth") || pathname.startsWith("/api/pluggy/webhook")

  // Se esta logado e tenta acessar rotas publicas (exceto welcome), redireciona para home
  if (isLoggedIn && (pathname === "/login" || pathname === "/cadastro")) {
    return NextResponse.redirect(new URL("/", req.url))
  }

  // Se NAO esta logado e tenta acessar rota protegida
  // TODAS as rotas protegidas redirecionam para /welcome
  if (!isLoggedIn && !isPublicRoute) {
    return NextResponse.redirect(new URL("/welcome", req.url))
  }

  return NextResponse.next()
})

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"]
}
