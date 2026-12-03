"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { CheckCircle2, Loader2, Mail } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AuthShell } from "@/components/auth/auth-shell"
import { CodeInput, isCompleteCode } from "@/components/auth/code-input"
import { getNetworkErrorMessage, isNetworkOrApiDown } from "@/lib/api-errors"
import { clearPendingEmail, readPendingEmail, rememberPendingEmail } from "@/lib/auth/pending-email"
import { resendVerification, verifyEmail } from "@/lib/services/authService"

/**
 * Verificar correo con el código de 6 dígitos (POST /api/auth/verify-email { email, code }).
 * El botón del correo abre esta página sin parámetros: el correo se prellena si quedó guardado
 * tras el registro o el login de una cuenta sin verificar.
 */
function VerifyEmailForm() {
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [verifying, setVerifying] = useState(false)
  const [verified, setVerified] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const [resendMessage, setResendMessage] = useState<string | null>(null)

  useEffect(() => {
    setEmail((current) => current || readPendingEmail())
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !isCompleteCode(code)) return
    setVerifying(true)
    setError(null)
    try {
      await verifyEmail(email, code)
      clearPendingEmail()
      setVerified(true)
    } catch (err) {
      setError(isNetworkOrApiDown(err) ? getNetworkErrorMessage() : err instanceof Error ? err.message : "No se pudo verificar el correo.")
    } finally {
      setVerifying(false)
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
      setResendMessage(await resendVerification(email))
      setCode("")
      setError(null)
    } catch (err) {
      setResendMessage(isNetworkOrApiDown(err) ? getNetworkErrorMessage() : err instanceof Error ? err.message : "No se pudo reenviar el código.")
    } finally {
      setResending(false)
    }
  }

  if (verified) {
    return (
      <div role="status" className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto size-10 text-primary" />
        <div>
          <p className="font-medium text-foreground">Correo verificado</p>
          <p className="mt-1 text-sm text-muted-foreground">Ya puedes iniciar sesión con tu correo y contraseña.</p>
        </div>
        <Button asChild className="w-full">
          <Link href="/login">Iniciar sesión</Link>
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="verify-email" className="text-sm font-medium">Correo electrónico</Label>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="verify-email"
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

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <Button type="submit" className="w-full gap-2" disabled={verifying || !email.trim() || !isCompleteCode(code)}>
        {verifying && <Loader2 className="size-4 animate-spin" />}
        Verificar correo
      </Button>

      <div className="space-y-2 text-center">
        <Button type="button" variant="ghost" size="sm" onClick={handleResend} disabled={resending}>
          {resending && <Loader2 className="size-4 animate-spin" />}
          Pedir otro código
        </Button>
        {resendMessage && <p role="status" className="text-xs text-muted-foreground">{resendMessage}</p>}
        <p className="text-xs text-muted-foreground">Solo vale el último código que te enviamos.</p>
      </div>
    </form>
  )
}

export default function VerifyEmailPage() {
  return (
    <AuthShell title="Verifica tu correo" description="Escribe el código de 6 dígitos que te enviamos por correo para activar tu cuenta.">
      <VerifyEmailForm />
    </AuthShell>
  )
}
