"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { Eye, EyeOff, Check, X, CheckCircle2, AlertTriangle } from "lucide-react"

interface Props {
  token: string
}

type Status = "validating" | "valid" | "invalid" | "success"

export function InviteRegisterForm({ token }: Props) {
  const t = useTranslations("auth")
  const router = useRouter()
  const [status, setStatus] = useState<Status>("validating")
  const [invalidReason, setInvalidReason] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [formData, setFormData] = useState({ name: "", email: "", password: "", confirmPassword: "" })

  const passwordChecks = {
    minLength: formData.password.length >= 8,
    hasUppercase: /[A-Z]/.test(formData.password),
    hasNumber: /[0-9]/.test(formData.password),
  }

  useEffect(() => {
    fetch(`/api/invite/validate?token=${encodeURIComponent(token)}`)
      .then(r => r.json())
      .then(data => {
        if (data.valid) setStatus("valid")
        else { setInvalidReason(data.error || t("inviteInvalidDefault")); setStatus("invalid") }
      })
      .catch(() => { setInvalidReason(t("inviteValidateError")); setStatus("invalid") })
  }, [token])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (formData.password !== formData.confirmPassword) { setError(t("passwordsDoNotMatch")); return }
    setIsLoading(true)
    setError("")
    try {
      const res = await fetch("/api/invite/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, name: formData.name, email: formData.email, password: formData.password }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || t("inviteRegisterError")); return }
      setStatus("success")
    } catch {
      setError(t("connectionError"))
    } finally {
      setIsLoading(false)
    }
  }

  if (status === "validating") {
    return (
      <Card className="w-full max-w-md p-8 bg-surface-card/80 border-slate-700/60 text-center">
        <p className="text-zinc-400">{t("inviteValidating")}</p>
      </Card>
    )
  }

  if (status === "invalid") {
    return (
      <Card className="w-full max-w-md p-8 bg-surface-card/80 border-slate-700/60">
        <div className="text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8 text-red-400" />
          </div>
          <h1 className="text-2xl font-bold text-white">{t("inviteInvalidTitle")}</h1>
          <p className="text-zinc-400">{invalidReason}</p>
          <Link href="/login" className="block text-center text-primary-500 hover:text-primary-400 font-medium text-sm mt-4">
            {t("goToLogin")}
          </Link>
        </div>
      </Card>
    )
  }

  if (status === "success") {
    return (
      <Card className="w-full max-w-md p-8 bg-surface-card/80 border-slate-700/60">
        <div className="text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8 text-green-400" />
          </div>
          <h1 className="text-2xl font-bold text-white">{t("inviteSuccessTitle")}</h1>
          <p className="text-zinc-400">{t("inviteSuccessDescription")}</p>
          <div className="pt-4">
            <Button variant="primary" size="lg" className="w-full" onClick={() => router.push("/login?registered=true")}>
              {t("goToLogin")}
            </Button>
          </div>
        </div>
      </Card>
    )
  }

  return (
    <Card className="w-full max-w-md p-8 bg-surface-card/80 border-slate-700/60">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-white mb-2">{t("inviteTitle")}</h1>
        <p className="text-zinc-400">{t("inviteSubtitle")}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label={t("nameLabel")}
          type="text"
          value={formData.name}
          onChange={e => setFormData({ ...formData, name: e.target.value })}
          placeholder={t("inviteNamePlaceholder")}
          autoComplete="name"
          required
        />

        <Input
          label={t("emailLabel")}
          type="email"
          value={formData.email}
          onChange={e => setFormData({ ...formData, email: e.target.value })}
          placeholder={t("emailPlaceholder")}
          autoComplete="email"
          required
        />

        <div className="relative">
          <Input
            label={t("passwordLabel")}
            type={showPassword ? "text" : "password"}
            value={formData.password}
            onChange={e => setFormData({ ...formData, password: e.target.value })}
            placeholder={t("newPasswordPlaceholder")}
            autoComplete="new-password"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-[38px] p-1 text-zinc-400 hover:text-white transition-colors"
          >
            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>

        {formData.password && (
          <div className="space-y-1 text-sm">
            {[
              { ok: passwordChecks.minLength, label: t("passwordCheckMinLength") },
              { ok: passwordChecks.hasUppercase, label: t("passwordCheckUppercase") },
              { ok: passwordChecks.hasNumber, label: t("passwordCheckNumber") },
            ].map(({ ok, label }) => (
              <div key={label} className={`flex items-center gap-2 ${ok ? "text-green-400" : "text-zinc-500"}`}>
                {ok ? <Check size={14} /> : <X size={14} />}
                <span>{label}</span>
              </div>
            ))}
          </div>
        )}

        <div className="relative">
          <Input
            label={t("confirmPasswordLabel")}
            type={showPassword ? "text" : "password"}
            value={formData.confirmPassword}
            onChange={e => setFormData({ ...formData, confirmPassword: e.target.value })}
            placeholder={t("inviteConfirmPasswordPlaceholder")}
            autoComplete="new-password"
            required
          />
        </div>

        {formData.confirmPassword && formData.password !== formData.confirmPassword && (
          <p className="text-red-400 text-xs flex items-center gap-1">
            <X size={12} /> {t("passwordsDoNotMatch")}
          </p>
        )}

        {error && <p className="text-red-500 text-sm text-center">{error}</p>}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full"
          disabled={
            isLoading ||
            !passwordChecks.minLength ||
            !passwordChecks.hasUppercase ||
            !passwordChecks.hasNumber ||
            formData.password !== formData.confirmPassword
          }
        >
          {isLoading ? t("creatingAccount") : t("creatingAccountFree")}
        </Button>
      </form>

      <p className="mt-6 text-center text-zinc-400 text-sm">
        {t("hasAccount")}{" "}
        <Link href="/login" className="text-primary-500 hover:text-primary-400 font-medium">
          {t("doLogin")}
        </Link>
      </p>
    </Card>
  )
}
