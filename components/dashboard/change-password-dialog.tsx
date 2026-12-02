"use client"

import { useState, type FormEvent } from "react"
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { logout } from "@/lib/services/authService"
import { changeAdminPassword } from "@/lib/services/adminService"

const MIN_LENGTH = 8

/**
 * Botón "Cambiar contraseña" + diálogo del admin (`PATCH /api/user/change-password`).
 * Sin campo "Confirmar" (Modern Web Guidance): el botón Mostrar y el gestor de contraseñas
 * cubren los errores de tipeo. Tras el 204 el backend revoca las sesiones: se cierra la local.
 */
export function ChangePasswordDialog({ email }: { email: string }) {
  const [open, setOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [showPasswords, setShowPasswords] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const inputType = showPasswords ? "text" : "password"
  // Mientras haya error, los campos lo enlazan para que el lector de pantalla lo lea.
  const errorProps = error ? { "aria-invalid": true, "aria-describedby": "admin-password-error" } : {}

  const reset = () => {
    setCurrentPassword("")
    setNewPassword("")
    setShowPasswords(false)
    setError(null)
  }

  const handleOpenChange = (next: boolean) => {
    if (saving) return
    setOpen(next)
    if (!next) reset()
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (newPassword.length < MIN_LENGTH) {
      setError(`La nueva contraseña debe tener al menos ${MIN_LENGTH} caracteres`)
      return
    }
    setError(null)
    setSaving(true)
    try {
      await changeAdminPassword({ currentPassword, newPassword })
      toast.success("Contraseña actualizada. Inicia sesión con tu nueva contraseña.")
      logout("admin")
      window.location.replace("/login")
    } catch (err) {
      // 400 con el motivo (contraseña actual incorrecta, cuenta de Google, etc.).
      setError(err instanceof Error ? err.message : "No se pudo cambiar la contraseña")
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <KeyRound className="size-4" aria-hidden />
          Cambiar contraseña
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cambiar contraseña</DialogTitle>
          <DialogDescription>
            Escribe tu contraseña actual y la nueva. Después tendrás que iniciar sesión otra vez.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4 py-2">
          {/* Usuario oculto: le dice al gestor de contraseñas de qué cuenta es la clave nueva. */}
          <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
          <div className="space-y-2">
            <Label htmlFor="admin-current-password">Contraseña actual</Label>
            <Input id="admin-current-password" name="current-password" type={inputType}
              autoComplete="current-password" required enterKeyHint="next" {...errorProps}
              value={currentPassword}
              onChange={(e) => { setCurrentPassword(e.target.value); setError(null) }} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-new-password">Nueva contraseña</Label>
            <Input id="admin-new-password" name="new-password" type={inputType}
              autoComplete="new-password" required minLength={MIN_LENGTH} enterKeyHint="done"
              aria-describedby={error ? "admin-password-hint admin-password-error" : "admin-password-hint"}
              aria-invalid={error ? true : undefined}
              value={newPassword}
              onChange={(e) => { setNewPassword(e.target.value); setError(null) }} />
            <p id="admin-password-hint" className="text-xs text-muted-foreground">Mínimo {MIN_LENGTH} caracteres.</p>
          </div>
          <Button type="button" variant="ghost" size="sm" className="w-fit gap-2 px-2"
            aria-pressed={showPasswords} onClick={() => setShowPasswords((v) => !v)}>
            {showPasswords ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            {showPasswords ? "Ocultar contraseñas" : "Mostrar contraseñas"}
          </Button>
          {error && <p id="admin-password-error" role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={!currentPassword || !newPassword || saving}>
            {saving && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />}
            {saving ? "Cambiando..." : "Cambiar contraseña"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
