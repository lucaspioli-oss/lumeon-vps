import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { AppShell } from "@/components/layout/app-shell"

export default async function AnalyticsPage() {
  const session = await auth()

  if (!session?.user) {
    redirect("/welcome")
  }

  return <AppShell />
}
