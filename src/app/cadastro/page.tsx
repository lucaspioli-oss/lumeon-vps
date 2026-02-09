import Link from "next/link"
import { RegisterForm } from "@/components/auth/register-form"
import { Sparkles } from "lucide-react"

export default function CadastroPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950 flex flex-col">
      <header className="p-6">
        <Link href="/welcome" className="flex items-center gap-2 text-white font-bold text-xl">
          <Sparkles className="text-primary-500" />
          LifeQuest
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <RegisterForm />
      </main>
    </div>
  )
}
