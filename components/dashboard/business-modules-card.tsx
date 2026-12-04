"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { BriefcaseBusiness, Loader2, Store } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  businessModulesOf,
  fetchAdminProfile,
  updateBusinessModules,
  type BusinessModules,
} from "@/lib/services/adminService"

/**
 * Módulos del negocio (decisión 2026-12-04): cada admin elige si maneja una TIENDA, SERVICIOS
 * como profesional o las dos, con al menos una activa. Reusa la misma cuenta del admin (foto,
 * teléfono, ubicación), así no se duplican datos en la base. PATCH /api/user/business-modules.
 */
export function BusinessModulesCard() {
  const [saved, setSaved] = useState<BusinessModules | null>(null)
  const [draft, setDraft] = useState<BusinessModules>({ storeEnabled: true, servicesEnabled: false })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchAdminProfile()
      .then((profile) => {
        const modules = businessModulesOf(profile)
        setSaved(modules)
        setDraft(modules)
      })
      .catch(() => {
        setSaved({ storeEnabled: true, servicesEnabled: false })
      })
  }, [])

  const toggle = (key: keyof BusinessModules, value: boolean) => {
    const next = { ...draft, [key]: value }
    if (!next.storeEnabled && !next.servicesEnabled) {
      toast.error("Debes dejar al menos uno activo: tienda o servicios.")
      return
    }
    setDraft(next)
  }

  const changed = saved != null && (saved.storeEnabled !== draft.storeEnabled || saved.servicesEnabled !== draft.servicesEnabled)

  const save = async () => {
    setSaving(true)
    try {
      const profile = await updateBusinessModules(draft)
      const modules = businessModulesOf(profile)
      setSaved(modules)
      setDraft(modules)
      toast.success("Módulos guardados. El menú ya se actualizó.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudieron guardar los módulos")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Qué maneja tu negocio</CardTitle>
        <CardDescription>
          Activa la tienda, los servicios o los dos. El menú solo muestra lo que actives; al menos uno debe quedar encendido.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-lg border border-border p-4">
            <Store className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <Label htmlFor="module-store" className="text-sm font-semibold">
                Tienda
              </Label>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Vende productos nuevos y de segunda mano: inventario, ventas, clientes y cupones.
              </p>
            </div>
            <Switch
              id="module-store"
              checked={draft.storeEnabled}
              onCheckedChange={(value) => toggle("storeEnabled", value)}
              disabled={saving || saved == null}
            />
          </div>
          <div className="flex items-start gap-3 rounded-lg border border-border p-4">
            <BriefcaseBusiness className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <Label htmlFor="module-services" className="text-sm font-semibold">
                Servicios
              </Label>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Ofrece tus servicios (plomería, clases, reparaciones…) y recibe contrataciones de clientes cercanos.
              </p>
            </div>
            <Switch
              id="module-services"
              checked={draft.servicesEnabled}
              onCheckedChange={(value) => toggle("servicesEnabled", value)}
              disabled={saving || saved == null}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void save()} disabled={!changed || saving} className="gap-2">
            {saving && <Loader2 className="size-4 animate-spin" />}
            Guardar
          </Button>
          {saved?.servicesEnabled && (
            <Button asChild variant="link" className="px-0">
              <Link href="/perfil-profesional">Editar mi perfil de servicios</Link>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
