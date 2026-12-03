"use client"

import { KeyRound } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/** Deja solo los 6 dígitos (el backend acepta espacios o guion, pero así se ve limpio). */
export function normalizeCode(value: string) {
  return value.replace(/\D/g, "").slice(0, 6)
}

export function isCompleteCode(value: string) {
  return /^\d{6}$/.test(value)
}

/** Campo del código de 6 dígitos que llega por correo. Pegar "123 456" o "123-456" funciona. */
export function CodeInput({ id = "code", value, onChange }: { id?: string; value: string; onChange: (code: string) => void }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-sm font-medium">Código de 6 dígitos</Label>
      <div className="relative">
        <KeyRound className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          className="pl-10 font-mono text-lg tracking-[0.4em]"
          value={value}
          onChange={(e) => onChange(normalizeCode(e.target.value))}
          required
        />
      </div>
    </div>
  )
}
