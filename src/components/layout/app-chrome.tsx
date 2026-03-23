"use client"

import { usePathname } from "next/navigation"
import { Sidebar } from "@/components/layout/sidebar"
import { BottomNav } from "@/components/layout/bottom-nav"

const PUBLIC_PATHS = ["/", "/welcome", "/welcome-c", "/login", "/cadastro", "/manutencao", "/privacidade", "/termos", "/quiz", "/reset-password", "/checkout-sucesso", "/bem-vindo", "/assinatura", "/homepage"]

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
    </>
  )
}
