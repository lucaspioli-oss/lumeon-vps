"use client"

import { usePathname } from "next/navigation"
import dynamic from "next/dynamic"

// next/dynamic (SSR mantido): a navegação continua server-renderizada pro app
// (sem flash), mas vira chunk separado — páginas públicas/LPs, que retornam
// cedo sem Sidebar/BottomNav, não baixam esse código.
const Sidebar = dynamic(() => import("@/components/layout/sidebar").then((m) => m.Sidebar))
const BottomNav = dynamic(() => import("@/components/layout/bottom-nav").then((m) => m.BottomNav))
const PaywallGate = dynamic(() => import("@/components/layout/paywall-gate").then((m) => m.PaywallGate))

const PUBLIC_PATHS = ["/", "/2", "/en", "/en3", "/es", "/es3", "/welcome", "/welcome-c", "/login", "/cadastro", "/privacidade", "/termos", "/suporte", "/institucional", "/quiz", "/reset-password", "/checkout-sucesso", "/bem-vindo", "/assinatura", "/homepage"]

interface AppChromeProps {
  isAdmin: boolean
  children: React.ReactNode
}

export function AppChrome({ isAdmin, children }: AppChromeProps) {
  const pathname = usePathname()
  const isPublic = PUBLIC_PATHS.includes(pathname) || pathname.startsWith("/u/") || pathname.startsWith("/privacidade/") || pathname.startsWith("/homepage/") || pathname.startsWith("/quiz") || pathname.startsWith("/welcome-")

  if (isPublic) {
    return <>{children}</>
  }

  return (
    <>
      <Sidebar isAdmin={isAdmin} />
      <div className="pb-[calc(5rem+env(safe-area-inset-bottom,0px))] lg:pb-0 relative transition-all duration-300" id="main-content">
        {children}
      </div>
      <BottomNav isAdmin={isAdmin} />
      <PaywallGate isAdmin={isAdmin} pathname={pathname} />
    </>
  )
}
