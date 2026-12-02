"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { CheckCircle2, Loader2, Mail } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AuthShell } from "@/components/auth/auth-shell"
import { getNetworkErrorMessage, isNetworkOrApiDown } from "@/lib/api-errors"
import { requestPasswordReset } from "@/lib/services/authService"

function ForgotPasswordForm() {
  const searchParams = useSearchParams()
  const [email, setEmail] = useState(searchParams.get("email") ?? "")
  const [sending, setSending] = useState(false)
  const [sentMessage, setSentMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim()) {
      setError("Escribe tu correo.")
      return
    }
    setSending(true)
    setError(null)
    try {
      // El backend responde lo mismo exista o no la cuenta: se muestra tal cual.
      setSentMessage(await requestPasswordReset(email))
    } catch (err) {
      setError(isNetworkOrApiDown(err) ? getNetworkErrorMessage() : err instanceof Error ? err.message : "No se pudo enviar el enlace.")
    } finally {
      setSending(false)
    }
  }

  if (sentMessage) {
    return (
      <div className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto size-10 text-primary" />
        <p className="text-sm text-foreground">{sentMessage}</p>
        <p className="text-xs text-muted-foreground">
          El enlace vence en 30 minutos. Si tienes cuenta de administrador y de cliente con este correo, te llega uno por cada cuenta.
        </p>
        <div className="flex flex-col gap-2">
          <Button asChild>
            <Link href="/login">Volver al inicio de sesión</Link>
          </Button>
          <Button variant="ghost" onClick={() => setSentMessage(null)}>
            Enviar de nuevo
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email" className="text-sm font-medium">Correo electrónico</Label>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="email"
            type="email"
            placeholder="tu@correo.com"
            className="pl-10"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full gap-2" disabled={sending}>
        {sending && <Loader2 className="size-4 animate-spin" />}
        Enviar enlace
      </Button>
    </form>
  )
}

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="¿Olvidaste tu contraseña?"
      description="Escribe el correo de tu cuenta y te enviamos un enlace para crear una nueva."
    >
      <Suspense fallback={<div className="h-24 animate-pulse rounded-md bg-muted/50" />}>
        <ForgotPasswordForm />
      </Suspense>
    </AuthShell>
  )
}
