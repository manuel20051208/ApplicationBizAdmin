"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Eye, EyeOff, Loader2, Lock } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AuthShell } from "@/components/auth/auth-shell"
import { getNetworkErrorMessage, isNetworkOrApiDown } from "@/lib/api-errors"
import { clearAuthSession } from "@/lib/auth/session"
import { resetPassword } from "@/lib/services/authService"

const MIN_LENGTH = 8
const MAX_BYTES = 72 // límite de bcrypt en el backend

function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < MIN_LENGTH) return `La contraseña debe tener al menos ${MIN_LENGTH} caracteres.`
  if (new TextEncoder().encode(password).length > MAX_BYTES) return "La contraseña es demasiado larga."
  if (password !== confirm) return "Las contraseñas no coinciden."
  return null
}

function ResetPasswordForm() {
  const router = useRouter()
  const token = useSearchParams().get("token")?.trim() ?? ""
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // 400 del backend: enlace inválido, usado o vencido (o contraseña que no cumple).
  const [linkRejected, setLinkRejected] = useState(false)

  if (!token) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-sm text-destructive">El enlace no es válido: le falta el código de restablecimiento.</p>
        <Button asChild className="w-full">
          <Link href="/forgot-password">Pedir otro enlace</Link>
        </Button>
      </div>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const problem = passwordProblem(password, confirm)
    if (problem) {
      setError(problem)
      return
    }
    setSaving(true)
    setError(null)
    setLinkRejected(false)
    try {
      await resetPassword(token, password)
      // El backend cierra todas las sesiones de la cuenta: se limpia también la de este navegador.
      clearAuthSession()
      toast.success("Contraseña actualizada. Inicia sesión con la nueva.")
      router.replace("/login")
    } catch (err) {
      if (isNetworkOrApiDown(err)) {
        setError(getNetworkErrorMessage())
      } else {
        setError(err instanceof Error ? err.message : "No se pudo cambiar la contraseña.")
        setLinkRejected(true)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="new-password" className="text-sm font-medium">Contraseña nueva</Label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="new-password"
            type={showPassword ? "text" : "password"}
            placeholder={`Mínimo ${MIN_LENGTH} caracteres`}
            className="pl-10 pr-10"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm-password" className="text-sm font-medium">Confirmar contraseña</Label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="confirm-password"
            type={showPassword ? "text" : "password"}
            placeholder="Repite la contraseña"
            className="pl-10"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
        </div>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Button type="submit" className="w-full gap-2" disabled={saving || !password || !confirm}>
        {saving && <Loader2 className="size-4 animate-spin" />}
        Guardar contraseña
      </Button>
      {linkRejected && (
        <Button asChild variant="outline" className="w-full">
          <Link href="/forgot-password">Pedir otro enlace</Link>
        </Button>
      )}
    </form>
  )
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Crea tu contraseña nueva"
      description="Al guardarla se cierran las sesiones abiertas de tu cuenta en otros dispositivos."
    >
      <Suspense fallback={<div className="h-40 animate-pulse rounded-md bg-muted/50" />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  )
}
