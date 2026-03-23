import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { AppShell } from "@/components/layout/app-shell"

export default async function DashPage() {
  const session = await auth()

  if (!session?.user) {
    redirect("/")
  }

  let userExists = null
  try {
    userExists = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, onboardingCompleted: true },
    })
  } catch {
    redirect("/manutencao")
  }

  if (!userExists) {
    redirect("/manutencao")
  }

  return <AppShell />
}
