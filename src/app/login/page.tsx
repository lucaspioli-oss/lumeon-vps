import { Suspense } from "react"
import Link from "next/link"
import { LoginForm } from "@/components/auth/login-form"
import { Sparkles } from "lucide-react"

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950 flex flex-col">
      <header className="p-6">
        <Link href="/welcome" className="flex items-center gap-2 text-white font-bold text-xl">
          <Sparkles className="text-primary-500" />
          LifeQuest
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4">
        <Suspense fallback={<div className="text-white">Carregando...</div>}>
          <LoginForm />
        </Suspense>
      </main>
    </div>
  )
}
