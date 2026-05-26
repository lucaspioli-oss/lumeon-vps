"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { Eye, EyeOff, ArrowLeft, CheckCircle2, Mail } from "lucide-react"

type Step = "request" | "sent" | "reset" | "done"

export function ResetPasswordForm() {
  const t = useTranslations("auth")
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get("token")

  const [step, setStep] = useState<Step>(token ? "reset" : "request")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)

  // Step 1: Request password reset
  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError("")

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || t("sendError"))
        return
      }

      setStep("sent")
    } catch {
      setError(t("connectionError"))
    } finally {
      setIsLoading(false)
    }
  }

  // Step 3: Reset password with token
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password !== confirmPassword) return
    setIsLoading(true)
    setError("")

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || t("resetError"))
        return
      }

      setStep("done")
    } catch {
      setError(t("connectionError"))
    } finally {
      setIsLoading(false)
    }
  }

  // Step: Request email
  if (step === "request") {
    return (
      <Card className="w-full max-w-md p-8 bg-surface-card/80 border-slate-700/60">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white mb-2">{t("forgotTitle")}</h1>
          <p className="text-zinc-400">{t("forgotSubtitle")}</p>
        </div>

        <form onSubmit={handleRequestReset} className="space-y-4">
          <Input
            label={t("emailLabel")}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t("emailPlaceholder")}
            autoComplete="email"
            autoFocus
            required
          />

          {error && <p className="text-red-500 text-sm text-center">{error}</p>}

          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={isLoading}>
            {isLoading ? t("sending") : t("sendLink")}
          </Button>
        </form>

        <p className="mt-6 text-center">
          <Link href="/login" className="text-primary-500 hover:text-primary-400 font-medium text-sm inline-flex items-center gap-1.5">
            <ArrowLeft size={16} /> {t("backToLogin")}
          </Link>
        </p>
      </Card>
    )
  }

  // Step: Email sent confirmation
  if (step === "sent") {
    return (
      <Card className="w-full max-w-md p-8 bg-surface-card/80 border-slate-700/60">
        <div className="text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-primary-500/20 flex items-center justify-center mx-auto">
            <Mail className="w-8 h-8 text-primary-400" />
          </div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">{t("sentTitle")}</h1>
          <p className="text-zinc-400">
            {t.rich("sentDescription", {
              email: email,
              em: (chunks) => <span className="text-zinc-200 font-medium">{chunks}</span>,
            })}
          </p>
          <p className="text-zinc-500 text-sm">{t("sentExpiry")}</p>

          <div className="pt-4 space-y-3">
            <Button variant="secondary" size="lg" className="w-full" onClick={() => { setStep("request"); setError(""); }}>
              {t("resend")}
            </Button>
            <Link href="/login" className="block text-center text-primary-500 hover:text-primary-400 font-medium text-sm">
              {t("backToLogin")}
            </Link>
          </div>
        </div>
      </Card>
    )
  }

  // Step: New password form (with token)
  if (step === "reset") {
    return (
      <Card className="w-full max-w-md p-8 bg-surface-card/80 border-slate-700/60">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white mb-2">{t("resetTitle")}</h1>
          <p className="text-zinc-400">{t("resetSubtitle")}</p>
        </div>

        <form onSubmit={handleResetPassword} className="space-y-4">
          <div className="relative">
            <Input
              label={t("newPasswordLabel")}
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("newPasswordPlaceholder")}
              autoFocus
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

          {password && (
            <div className="flex flex-wrap gap-2">
              <span className={`text-xs px-2 py-0.5 rounded-full ${password.length >= 8 ? "bg-green-500/20 text-green-400" : "bg-zinc-700 text-zinc-400"}`}>
                {t("passwordBadgeMinLength")}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${/[A-Z]/.test(password) ? "bg-green-500/20 text-green-400" : "bg-zinc-700 text-zinc-400"}`}>
                {t("passwordBadgeUppercase")}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${/[0-9]/.test(password) ? "bg-green-500/20 text-green-400" : "bg-zinc-700 text-zinc-400"}`}>
                {t("passwordBadgeNumber")}
              </span>
            </div>
          )}

          <Input
            label={t("confirmNewPasswordLabel")}
            type={showPassword ? "text" : "password"}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder={t("confirmNewPasswordPlaceholder")}
            required
          />

          {confirmPassword && password !== confirmPassword && (
            <p className="text-red-400 text-xs">{t("passwordsDoNotMatch")}</p>
          )}

          {error && <p className="text-red-500 text-sm text-center">{error}</p>}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            disabled={isLoading || password.length < 8 || !/[A-Z]/.test(password) || !/[0-9]/.test(password) || password !== confirmPassword}
          >
            {isLoading ? t("resetting") : t("resetSubmit")}
          </Button>
        </form>
      </Card>
    )
  }

  // Step: Success
  return (
    <Card className="w-full max-w-md p-8 bg-surface-card/80 border-slate-700/60">
      <div className="text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8 text-green-400" />
        </div>
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">{t("doneTitle")}</h1>
        <p className="text-zinc-400">{t("doneDescription")}</p>

        <div className="pt-4">
          <Button variant="primary" size="lg" className="w-full" onClick={() => router.push("/login")}>
            {t("goToLogin")}
          </Button>
        </div>
      </div>
    </Card>
  )
}
