"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { registerUser } from "@/app/actions/auth"
import { Eye, EyeOff, Check, X } from "lucide-react"

export function RegisterForm() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  })
  const [errors, setErrors] = useState<Record<string, string[]>>({})

  const passwordChecks = {
    minLength: formData.password.length >= 8,
    hasUppercase: /[A-Z]/.test(formData.password),
    hasNumber: /[0-9]/.test(formData.password),
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setErrors({})

    const result = await registerUser(formData)

    if (result.success) {
      router.push("/login?registered=true")
    } else if (result.error) {
      setErrors(result.error as Record<string, string[]>)
    }

    setIsLoading(false)
  }

  return (
    <Card className="w-full max-w-md p-8 bg-zinc-900/80 border-zinc-800">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-white mb-2">Crie sua conta</h1>
        <p className="text-zinc-400">Comece sua jornada de evolução</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Nome"
          type="text"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          placeholder="Seu nome"
          error={errors.name?.[0]}
          required
        />

        <Input
          label="E-mail"
          type="email"
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          placeholder="seu@email.com"
          error={errors.email?.[0]}
          required
        />

        <div className="relative">
          <Input
            label="Senha"
            type={showPassword ? "text" : "password"}
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            placeholder="********"
            error={errors.password?.[0]}
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-9 text-zinc-400 hover:text-white"
          >
            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>

        {formData.password && (
          <div className="space-y-1 text-sm">
            <div className={passwordChecks.minLength ? "text-primary-500 flex items-center gap-2" : "text-zinc-500 flex items-center gap-2"}>
              {passwordChecks.minLength ? <Check size={14} /> : <X size={14} />}
              <span>Mínimo 8 caracteres</span>
            </div>
            <div className={passwordChecks.hasUppercase ? "text-primary-500 flex items-center gap-2" : "text-zinc-500 flex items-center gap-2"}>
              {passwordChecks.hasUppercase ? <Check size={14} /> : <X size={14} />}
              <span>Uma letra maiúscula</span>
            </div>
            <div className={passwordChecks.hasNumber ? "text-primary-500 flex items-center gap-2" : "text-zinc-500 flex items-center gap-2"}>
              {passwordChecks.hasNumber ? <Check size={14} /> : <X size={14} />}
              <span>Um número</span>
            </div>
          </div>
        )}

        <Input
          label="Confirmar Senha"
          type="password"
          value={formData.confirmPassword}
          onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
          placeholder="********"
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
          {isLoading ? "Criando conta..." : "Criar Conta"}
        </Button>
      </form>

      <p className="mt-6 text-center text-zinc-400">
        Já tem conta?{" "}
        <Link href="/login" className="text-primary-500 hover:text-primary-400 font-medium">
          Fazer login
        </Link>
      </p>
    </Card>
  )
}
