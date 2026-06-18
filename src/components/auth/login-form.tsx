"use client"

import { useState } from "react"
import { signIn, getSession } from "next-auth/react"
import { useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { Eye, EyeOff } from "lucide-react"

export function LoginForm() {
  const t = useTranslations("auth")
  const router = useRouter()
  const searchParams = useSearchParams()
  const registered = searchParams.get("registered")
  const checkoutSuccess = searchParams.get("checkout") === "success"
  
  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError("")

    let result
    try {
      result = await signIn("credentials", {
        email: formData.email,
        password: formData.password,
        redirect: false,
      })
    } catch {
      // NextAuth pode lançar "Invalid URL" em browsers embarcados (Instagram/FB in-app)
      setError(t("embeddedBrowserError"))
      setIsLoading(false)
      return
    }

    if (result?.error) {
      setError(t("invalidCredentials"))
      setIsLoading(false)
      return
    }

    // Quem ainda não concluiu o onboarding vai pro wizard (/bem-vindo); os
    // demais, direto pro /dash. Perfis de teste "always wizard" ficam sempre
    // com onboardingCompleted=false, então caem aqui a cada login.
    let destination = "/dash"
    try {
      const session = await getSession()
      const onboardingCompleted = (session?.user as Record<string, unknown> | undefined)?.onboardingCompleted
      if (onboardingCompleted === false) destination = "/bem-vindo"
    } catch {
      // fallback para /dash em caso de falha ao ler a sessão
    }

    router.push(destination)
    router.refresh()
  }

  return (
    <Card className="w-full max-w-md p-8 bg-surface-card/80 border-slate-700/60">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-white mb-2">{t("loginTitle")}</h1>
        <p className="text-zinc-400">{t("loginSubtitle")}</p>
      </div>

      {checkoutSuccess && (
        <div className="mb-4 p-3 bg-green-500/20 border border-green-500/50 rounded-xl text-green-400 text-sm text-center">
          {t("checkoutSuccess")}
        </div>
      )}

      {registered && (
        <div className="mb-4 p-3 bg-green-500/20 border border-green-500/50 rounded-xl text-green-400 text-sm text-center">
          {t("registeredSuccess")}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label={t("emailLabel")}
          type="email"
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          placeholder={t("emailPlaceholder")}
          autoComplete="email"
          required
        />

        <div className="relative">
          <Input
            label={t("passwordLabel")}
            type={showPassword ? "text" : "password"}
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            placeholder={t("passwordPlaceholder")}
            autoComplete="current-password"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-[38px] p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
          >
            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>

        {error && (
          <p className="text-red-500 text-sm text-center">{error}</p>
        )}

        <div className="text-right">
          <Link href="/reset-password" className="text-sm text-primary-500 hover:text-primary-400 font-medium">
            {t("forgotPassword")}
          </Link>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full"
          disabled={isLoading}
        >
          {isLoading ? t("signingIn") : t("signIn")}
        </Button>
      </form>

      <p className="mt-6 text-center text-zinc-400">
        {t("noAccount")}{" "}
        <Link href="/" className="text-primary-500 hover:text-primary-400 font-medium">
          {t("createAccount")}
        </Link>
      </p>
    </Card>
  )
}
