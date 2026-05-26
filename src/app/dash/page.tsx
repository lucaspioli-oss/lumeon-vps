import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { AppShell } from "@/components/layout/app-shell"

export default async function DashPage() {
  const session = await auth()

  if (!session?.user) {
    // Sem sessão válida — manda pro login (NÃO pra LP "/").
    // Antes redirecionava pra "/" e isso causava o bug de "voltei pra LP
    // depois de concluir o checkout" quando o auto-signIn do onboarding
    // falhava silenciosamente (cookie samesite, race do webhook, etc).
    redirect("/login?next=/dash")
  }

  const userExists = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, onboardingCompleted: true },
  })

  if (!userExists) {
    redirect("/login")
  }

  // Não força redirect pra /bem-vindo aqui pra evitar loop com middleware
  // (que redireciona /bem-vindo sem session_id pra /dash). O onboarding pós-checkout
  // já é forçado pelo success_url do Stripe + /checkout-sucesso fallback.

  return <AppShell />
}
