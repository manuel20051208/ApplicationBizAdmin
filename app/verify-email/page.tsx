"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { CheckCircle2, Loader2, Mail, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AuthShell } from "@/components/auth/auth-shell"
import { getNetworkErrorMessage, isNetworkOrApiDown } from "@/lib/api-errors"
import { resendVerification, verifyEmail } from "@/lib/services/authService"

// El token sirve una sola vez: Strict Mode monta el efecto dos veces en desarrollo, así que las
// dos pasadas comparten la misma petición.
const inflight = new globalThis.Map<string, Promise<void>>()

function verifyOnce(token: string) {
  let pending = inflight.get(token)
  if (!pending) {
    pending = verifyEmail(token)
    inflight.set(token, pending)
  }
  return pending
}

/** Formulario para pedir otro enlace (POST /api/auth/resend-verification). */
function ResendForm() {
  const [email, setEmail] = useState("")
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim()) return
    setSending(true)
    try {
      setMessage(await resendVerification(email))
    } catch (err) {
      setMessage(isNetworkOrApiDown(err) ? getNetworkErrorMessage() : err instanceof Error ? err.message : "No se pudo reenviar el enlace.")
    } finally {
      setSending(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 text-left">
      <div className="space-y-2">
        <Label htmlFor="resend-email" className="text-sm font-medium">Pedir otro enlace</Label>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="resend-email"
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
      <Button type="submit" variant="outline" className="w-full gap-2" disabled={sending}>
        {sending && <Loader2 className="size-4 animate-spin" />}
        Reenviar enlace
      </Button>
      {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
    </form>
  )
}

function VerifyEmailContent() {
  const token = useSearchParams().get("token")?.trim() ?? ""
  const [status, setStatus] = useState<"loading" | "ok" | "error">(token ? "loading" : "error")
  const [error, setError] = useState<string | null>(token ? null : "El enlace no es válido: le falta el código de verificación.")

  useEffect(() => {
    if (!token) return
    let active = true
    verifyOnce(token)
      .then(() => {
        if (active) setStatus("ok")
      })
      .catch((err) => {
        if (!active) return
        setStatus("error")
        setError(isNetworkOrApiDown(err) ? getNetworkErrorMessage() : err instanceof Error ? err.message : "No se pudo verificar el correo.")
      })
    return () => {
      active = false
    }
  }, [token])

  if (status === "loading") {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-6 text-center">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Verificando tu correo…</p>
      </div>
    )
  }

  if (status === "ok") {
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
    <div className="space-y-5 text-center">
      <div role="alert" className="space-y-2">
        <XCircle className="mx-auto size-10 text-destructive" />
        <p className="text-sm text-destructive">{error}</p>
      </div>
      <ResendForm />
    </div>
  )
}

export default function VerifyEmailPage() {
  return (
    <AuthShell title="Verificación de correo" description="Activamos tu cuenta con el enlace que te enviamos por correo.">
      <Suspense fallback={<div className="h-24 animate-pulse rounded-md bg-muted/50" />}>
        <VerifyEmailContent />
      </Suspense>
    </AuthShell>
  )
}
