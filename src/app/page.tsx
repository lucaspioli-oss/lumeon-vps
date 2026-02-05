import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import TodayPageClient from "./today-client"

export default async function TodayPage() {
  const session = await auth()
  
  // Se não está logado, redireciona para welcome
  if (!session?.user) {
    redirect("/welcome")
  }

  return <TodayPageClient />
}
