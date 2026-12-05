"use client"

import { useEffect, useState } from "react"
import { Loader2, Mail } from "lucide-react"
import { toast } from "sonner"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import {
  fetchEmailPreferences,
  updateEmailPreferences,
  type EmailPreferenceKey,
  type EmailPreferences,
} from "@/lib/services/emailPreferencesService"

const OPTIONS: Record<"client" | "admin", { key: EmailPreferenceKey; label: string; description: string }[]> = {
  client: [
    { key: "purchases", label: "Compra confirmada", description: "Cuando una tienda confirma tu compra" },
    { key: "coupons", label: "Cupones recibidos", description: "Cuando una tienda te envía un cupón" },
    { key: "cancellations", label: "La tienda canceló mi compra", description: "Si una tienda cancela un pedido tuyo" },
    { key: "hires", label: "Aceptaron mi solicitud de trabajo", description: "Cuando un profesional acepta tu contratación" },
  ],
  admin: [
    { key: "hires", label: "Nueva solicitud de trabajo", description: "Cuando un cliente te contrata un servicio" },
  ],
}

/**
 * "Notificaciones por correo" (GET/PUT /api/email-preferences). Cada switch guarda al cambiar
 * (optimista: si falla, vuelve a como estaba).
 */
export function EmailPreferencesCard({ audience, className }: { audience: "client" | "admin"; className?: string }) {
  const [prefs, setPrefs] = useState<EmailPreferences | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<EmailPreferenceKey | null>(null)

  useEffect(() => {
    let alive = true
    fetchEmailPreferences()
      .then((data) => alive && setPrefs(data))
      .catch((err) => alive && setError(err instanceof Error ? err.message : "No se pudieron cargar tus preferencias"))
    return () => {
      alive = false
    }
  }, [])

  const toggle = async (key: EmailPreferenceKey, value: boolean) => {
    if (!prefs) return
    const previous = prefs
    setPrefs({ ...prefs, [key]: value })
    setSaving(key)
    try {
      const saved = await updateEmailPreferences({ [key]: value })
      setPrefs(saved)
    } catch (err) {
      setPrefs(previous)
      toast.error(err instanceof Error ? err.message : "No se pudo guardar la preferencia")
    } finally {
      setSaving(null)
    }
  }

  // El ADMIN recibe null en los tipos que no le aplican: se ocultan.
  const options = OPTIONS[audience].filter((option) => !prefs || prefs[option.key] !== null)

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Mail className="size-5 text-primary" aria-hidden />
          Notificaciones por correo
        </CardTitle>
        <CardDescription className="text-pretty">
          Apagar un correo no apaga la notificación en la app. Los correos de verificación y de cambio de
          contraseña siempre se envían.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-1">
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : !prefs ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Cargando…
          </div>
        ) : (
          options.map((option, index) => {
            const id = `email-pref-${option.key}`
            return (
              <div key={option.key}>
                <div className="flex items-center justify-between gap-4 rounded-xl p-3 transition-colors hover:bg-muted sm:p-4">
                  <div className="min-w-0">
                    <Label htmlFor={id} className="text-sm font-medium text-foreground">
                      {option.label}
                    </Label>
                    <p className="mt-0.5 text-xs text-muted-foreground">{option.description}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {saving === option.key && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden />}
                    <Switch
                      id={id}
                      checked={prefs[option.key] !== false}
                      onCheckedChange={(checked) => void toggle(option.key, checked)}
                      disabled={saving === option.key}
                    />
                  </div>
                </div>
                {index < options.length - 1 && <Separator />}
              </div>
            )
          })
        )}
      </CardContent>
    </Card>
  )
}
