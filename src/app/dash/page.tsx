import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { AppShell } from "@/components/layout/app-shell"

export default async function DashPage() {
  const session = await auth()

  if (!session?.user) {
    redirect("/")
  }

  const userExists = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, onboardingCompleted: true },
  })

  if (!userExists) {
    redirect("/login")
  }

  return <AppShell />
}
