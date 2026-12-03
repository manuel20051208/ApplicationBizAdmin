"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AuthShell } from "@/components/auth/auth-shell"
import { CodeInput, isCompleteCode } from "@/components/auth/code-input"
import { getNetworkErrorMessage, isNetworkOrApiDown } from "@/lib/api-errors"
import { clearAuthSession } from "@/lib/auth/session"
import { clearPendingEmail, readPendingEmail, rememberPendingEmail } from "@/lib/auth/pending-email"
import { requestPasswordReset, resetPassword } from "@/lib/services/authService"

const MIN_LENGTH = 8
const MAX_BYTES = 72 // límite de bcrypt en el backend

function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < MIN_LENGTH) return `La contraseña debe tener al menos ${MIN_LENGTH} caracteres.`
  if (new TextEncoder().encode(password).length > MAX_BYTES) return "La contraseña es demasiado larga."
  if (password !== confirm) return "Las contraseñas no coinciden."
  return null
}

/**
 * Restablecer contraseña con el código de 6 dígitos
 * (POST /api/auth/reset-password { email, code, newPassword }). La página se abre sin parámetros;
 * el correo se prellena si se pidió el código desde /forgot-password en este navegador.
 */
function ResetPasswordForm() {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const [resendMessage, setResendMessage] = useState<string | null>(null)

  useEffect(() => {
    setEmail((current) => current || readPendingEmail())
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isCompleteCode(code)) {
      setError("Escribe el código de 6 dígitos que te llegó al correo.")
      return
    }
    const problem = passwordProblem(password, confirm)
    if (problem) {
      setError(problem)
      return
    }
    setSaving(true)
    setError(null)
    try {
      await resetPassword(email, code, password)
      clearPendingEmail()
      // El backend cierra todas las sesiones de la cuenta: se limpia también la de este navegador.
      clearAuthSession()
      toast.success("Contraseña actualizada. Inicia sesión con la nueva.")
      router.replace("/login")
    } catch (err) {
      setError(isNetworkOrApiDown(err) ? getNetworkErrorMessage() : err instanceof Error ? err.message : "No se pudo cambiar la contraseña.")
    } finally {
      setSaving(false)
    }
  }

  const handleResend = async () => {
    if (!email.trim()) {
      setResendMessage("Escribe tu correo para enviarte otro código.")
      return
    }
    setResending(true)
    try {
      rememberPendingEmail(email)
      setResendMessage(await requestPasswordReset(email))
      setCode("")
      setError(null)
    } catch (err) {
      setResendMessage(isNetworkOrApiDown(err) ? getNetworkErrorMessage() : err instanceof Error ? err.message : "No se pudo enviar el código.")
    } finally {
      setResending(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="reset-email" className="text-sm font-medium">Correo electrónico</Label>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="reset-email"
            type="email"
            placeholder="tu@correo.com"
            autoComplete="email"
            className="pl-10"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
      </div>
      <CodeInput value={code} onChange={setCode} />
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

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <Button type="submit" className="w-full gap-2" disabled={saving || !email.trim() || !code || !password || !confirm}>
        {saving && <Loader2 className="size-4 animate-spin" />}
        Guardar contraseña
      </Button>

      <div className="space-y-2 text-center">
        <Button type="button" variant="ghost" size="sm" onClick={handleResend} disabled={resending}>
          {resending && <Loader2 className="size-4 animate-spin" />}
          Pedir otro código
        </Button>
        {resendMessage && <p role="status" className="text-xs text-muted-foreground">{resendMessage}</p>}
        <p className="text-xs text-muted-foreground">
          Solo vale el último código que te enviamos. <Link href="/login" className="underline underline-offset-2 hover:text-foreground">Volver al inicio de sesión</Link>
        </p>
      </div>
    </form>
  )
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Crea tu contraseña nueva"
      description="Escribe el código que te enviamos por correo. Al guardar se cierran las sesiones abiertas de tu cuenta en otros dispositivos."
    >
      <ResetPasswordForm />
    </AuthShell>
  )
}
