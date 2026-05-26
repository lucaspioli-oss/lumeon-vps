"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { registerUser } from "@/app/actions/auth"
import { Eye, EyeOff, Check, X } from "lucide-react"
import { DotSpinner } from "@/components/ui/dot-spinner";
import { fbq } from "@/components/analytics/facebook-pixel";
import { getUtmCookie } from "@/lib/utm";

export function RegisterForm() {
  const t = useTranslations("auth")
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [formData, setFormData] = useState({
    name: "",
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
  })
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [usernameStatus, setUsernameStatus] = useState<"idle" | "checking" | "available" | "taken" | "invalid">("idle")
  const usernameTimerRef = useRef<NodeJS.Timeout | null>(null)

  const passwordChecks = {
    minLength: formData.password.length >= 8,
    hasUppercase: /[A-Z]/.test(formData.password),
    hasNumber: /[0-9]/.test(formData.password),
  }

  const usernameFormatValid = /^[a-z0-9_]{3,20}$/.test(formData.username)

  // Debounced username availability check
  useEffect(() => {
    if (usernameTimerRef.current) {
      clearTimeout(usernameTimerRef.current)
    }

    if (!formData.username || formData.username.length < 3) {
      setUsernameStatus("idle")
      return
    }

    if (!usernameFormatValid) {
      setUsernameStatus("invalid")
      return
    }

    setUsernameStatus("checking")
    usernameTimerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/username/check?username=${encodeURIComponent(formData.username)}`)
        const data = await res.json()
        setUsernameStatus(data.available ? "available" : "taken")
      } catch {
        setUsernameStatus("idle")
      }
    }, 500)

    return () => {
      if (usernameTimerRef.current) clearTimeout(usernameTimerRef.current)
    }
  }, [formData.username, usernameFormatValid])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setErrors({})

    const utm = getUtmCookie();
    const leadEventId = `lead_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const regEventId = `reg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const result = await registerUser({ ...formData, utm: utm ?? undefined, leadEventId, regEventId })

    if (result.success) {
      fbq("track", "Lead", { content_name: "Cadastro Orgânico" }, { eventID: leadEventId });
      fbq("track", "CompleteRegistration", { status: "organic" }, { eventID: regEventId });
      router.push("/login?registered=true")
    } else if (result.error) {
      setErrors(result.error as Record<string, string[]>)
    }

    setIsLoading(false)
  }

  return (
    <Card className="w-full max-w-md p-8 bg-surface-card/80 border-slate-700/60">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-white mb-2">{t("registerTitle")}</h1>
        <p className="text-zinc-400">{t("registerSubtitle")}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label={t("nameLabel")}
          type="text"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          placeholder={t("namePlaceholder")}
          error={errors.name?.[0]}
          required
        />

        <div>
          <div className="relative">
            <Input
              label={t("usernameLabel")}
              type="text"
              value={formData.username}
              onChange={(e) => setFormData({ ...formData, username: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "") })}
              placeholder={t("usernamePlaceholder")}
              autoComplete="username"
              error={errors.username?.[0]}
              required
            />
            {formData.username.length >= 3 && (
              <div className="absolute right-3 top-9">
                {usernameStatus === "checking" && <DotSpinner size="sm" className="text-zinc-400" />}
                {usernameStatus === "available" && <Check size={16} className="text-green-400" />}
                {usernameStatus === "taken" && <X size={16} className="text-red-400" />}
                {usernameStatus === "invalid" && <X size={16} className="text-red-400" />}
              </div>
            )}
          </div>
          {formData.username && !errors.username?.[0] && (
            <p className={`text-xs mt-1 ${usernameStatus === "available" ? "text-green-400" : usernameStatus === "taken" ? "text-red-400" : "text-zinc-500"}`}>
              {usernameStatus === "available" && t("usernameAvailable")}
              {usernameStatus === "taken" && t("usernameTaken")}
              {usernameStatus === "invalid" && t("usernameInvalid")}
              {usernameStatus === "checking" && t("usernameChecking")}
              {usernameStatus === "idle" && formData.username.length < 3 && t("usernameMinLength")}
            </p>
          )}
        </div>

        <Input
          label={t("emailLabel")}
          type="email"
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          placeholder={t("emailPlaceholder")}
          autoComplete="email"
          error={errors.email?.[0]}
          required
        />

        <div className="relative">
          <Input
            label={t("passwordLabel")}
            type={showPassword ? "text" : "password"}
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            placeholder={t("passwordPlaceholder")}
            autoComplete="new-password"
            error={errors.password?.[0]}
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

        {formData.password && (
          <div className="space-y-1 text-sm">
            <div className={passwordChecks.minLength ? "text-green-400 flex items-center gap-2" : "text-zinc-500 flex items-center gap-2"}>
              {passwordChecks.minLength ? <Check size={14} /> : <X size={14} />}
              <span>{t("passwordCheckMinLength")}</span>
            </div>
            <div className={passwordChecks.hasUppercase ? "text-green-400 flex items-center gap-2" : "text-zinc-500 flex items-center gap-2"}>
              {passwordChecks.hasUppercase ? <Check size={14} /> : <X size={14} />}
              <span>{t("passwordCheckUppercase")}</span>
            </div>
            <div className={passwordChecks.hasNumber ? "text-green-400 flex items-center gap-2" : "text-zinc-500 flex items-center gap-2"}>
              {passwordChecks.hasNumber ? <Check size={14} /> : <X size={14} />}
              <span>{t("passwordCheckNumber")}</span>
            </div>
          </div>
        )}

        <Input
          label={t("confirmPasswordLabel")}
          type="password"
          value={formData.confirmPassword}
          onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
          placeholder={t("passwordPlaceholder")}
          error={errors.confirmPassword?.[0]}
          required
        />

        {errors._form && (
          <p className="text-red-500 text-sm">{errors._form[0]}</p>
        )}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full"
          disabled={isLoading}
        >
          {isLoading ? t("creatingAccount") : t("createAccountSubmit")}
        </Button>
      </form>

      <p className="mt-6 text-center text-zinc-400">
        {t("hasAccount")}{" "}
        <Link href="/login" className="text-primary-500 hover:text-primary-400 font-medium">
          {t("doLogin")}
        </Link>
      </p>
    </Card>
  )
}
