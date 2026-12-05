"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { CheckCircle2, Loader2, TicketPercent } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatCurrency } from "@/lib/format"
import { createHire, validateServiceCoupon, type CreateHireRequest } from "@/lib/services/hireService"
import { PRICE_UNIT_LABEL, type Offering } from "@/lib/services/professionalService"

const GENERAL = "general"
const DESCRIPTION_MIN = 10
const DESCRIPTION_MAX = 1000

/** "2026-12-04T09:30" (valor de datetime-local) a partir de una fecha local. */
function toLocalInputValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/**
 * Diálogo para contratar a un profesional (`POST /api/professionals/{id}/hires`).
 * El servicio es opcional ("Servicio general"); la descripción es obligatoria.
 * Cupón opcional (V31): se puede validar antes con el adminId del profesional (`ownerId`); el
 * backend lo vuelve a validar al crear (409/403 con su mensaje).
 */
export function HireDialog({
  open,
  onOpenChange,
  profileId,
  professionalName,
  services,
  initialServiceId,
  ownerId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  profileId: number
  professionalName: string
  services: Offering[]
  initialServiceId?: number | null
  /** adminId del profesional, para validar el cupón antes de enviar. */
  ownerId?: number | null
}) {
  const router = useRouter()
  const [serviceId, setServiceId] = useState<string>(GENERAL)
  const [description, setDescription] = useState("")
  const [address, setAddress] = useState("")
  const [scheduledFor, setScheduledFor] = useState("")
  const [saving, setSaving] = useState(false)
  const [coupon, setCoupon] = useState("")
  const [couponCheck, setCouponCheck] = useState<{ code: string; serviceId: string; valid: boolean; discount: number | null; message: string | null } | null>(null)
  const [checkingCoupon, setCheckingCoupon] = useState(false)

  // Cada vez que se abre, empieza limpio (con el servicio elegido, si vino de una tarjeta).
  useEffect(() => {
    if (!open) return
    const preselected = initialServiceId != null && services.some((service) => service.id === initialServiceId)
    setServiceId(preselected ? String(initialServiceId) : GENERAL)
    setDescription("")
    setAddress("")
    setScheduledFor("")
    setCoupon("")
    setCouponCheck(null)
  }, [open, initialServiceId, services])

  const couponCode = coupon.trim().toUpperCase()
  // El resultado vale solo para ese código y ese servicio (el cupón puede no aplicar a otro servicio).
  const checked = couponCheck && couponCheck.code === couponCode && couponCheck.serviceId === serviceId ? couponCheck : null
  const selectedService = services.find((service) => String(service.id) === serviceId)

  const checkCoupon = async () => {
    if (!couponCode || !ownerId || checkingCoupon) return
    setCheckingCoupon(true)
    try {
      const result = await validateServiceCoupon(ownerId, couponCode, serviceId !== GENERAL ? Number(serviceId) : undefined)
      setCouponCheck({ code: couponCode, serviceId, ...result })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo validar el cupón")
    } finally {
      setCheckingCoupon(false)
    }
  }

  const trimmedDescription = description.trim()
  const descriptionValid =
    trimmedDescription.length >= DESCRIPTION_MIN && trimmedDescription.length <= DESCRIPTION_MAX
  const minDateTime = toLocalInputValue(new Date())

  const close = () => {
    if (!saving) onOpenChange(false)
  }

  const submit = async () => {
    if (saving) return
    if (!descriptionValid) {
      toast.error(`Cuéntale qué necesitas (entre ${DESCRIPTION_MIN} y ${DESCRIPTION_MAX} caracteres)`)
      return
    }
    if (scheduledFor) {
      const when = new Date(scheduledFor)
      if (Number.isNaN(when.getTime())) {
        toast.error("Revisa la fecha y la hora")
        return
      }
      if (when.getTime() < Date.now()) {
        toast.error("La fecha y hora no puede ser en el pasado")
        return
      }
    }

    const body: CreateHireRequest = { description: trimmedDescription }
    if (serviceId !== GENERAL) body.professionalServiceId = Number(serviceId)
    if (address.trim()) body.address = address.trim()
    // datetime-local trae "YYYY-MM-DDTHH:mm"; el backend espera los segundos.
    if (scheduledFor) body.scheduledFor = `${scheduledFor.slice(0, 16)}:00`
    if (couponCode) {
      if (checked && !checked.valid) {
        toast.error(checked.message || "Ese cupón no es válido")
        return
      }
      body.cuponCode = couponCode
    }

    setSaving(true)
    try {
      await createHire(profileId, body)
      toast.success("Solicitud enviada")
      onOpenChange(false)
      router.push("/portal/contrataciones")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo enviar la solicitud")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) close() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Contratar a {professionalName}</DialogTitle>
          <DialogDescription>
            Cuéntale qué necesitas. Él podrá aceptar, rechazar o proponerte un precio.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="hire-service">Servicio</Label>
            <Select value={serviceId} onValueChange={setServiceId} disabled={saving}>
              <SelectTrigger id="hire-service" className="w-full">
                <SelectValue placeholder="Elige un servicio" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={GENERAL}>Servicio general</SelectItem>
                {services.map((service) => (
                  <SelectItem key={service.id} value={String(service.id)}>
                    {service.title}
                    {service.priceFrom != null
                      ? ` · desde ${formatCurrency(service.priceFrom)}${
                          service.priceUnit ? ` ${PRICE_UNIT_LABEL[service.priceUnit]}` : ""
                        }`
                      : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              Opcional: si no eliges uno, la solicitud queda como servicio general.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hire-description">¿Qué necesitas?</Label>
            <Textarea
              id="hire-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={4}
              maxLength={DESCRIPTION_MAX}
              disabled={saving}
              className="text-sm"
              placeholder="Ej. Necesito revisar un aire acondicionado que no enfría."
              aria-describedby="hire-description-help"
            />
            <p
              id="hire-description-help"
              className={`text-right text-[10px] ${
                trimmedDescription.length > 0 && !descriptionValid
                  ? "text-destructive"
                  : "text-muted-foreground"
              }`}
            >
              {trimmedDescription.length}/{DESCRIPTION_MAX} · mínimo {DESCRIPTION_MIN}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hire-address">Dirección (opcional)</Label>
            <Input
              id="hire-address"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Ej. Carrera 10 #20-30, Bogotá"
              maxLength={300}
              disabled={saving}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hire-scheduled">Fecha y hora (opcional)</Label>
            <Input
              id="hire-scheduled"
              type="datetime-local"
              value={scheduledFor}
              min={minDateTime}
              onChange={(event) => setScheduledFor(event.target.value)}
              disabled={saving}
            />
            <p className="text-[11px] text-muted-foreground">
              Si no la eliges, el profesional te propondrá una.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hire-coupon">Cupón de descuento (opcional)</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <TicketPercent className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  id="hire-coupon"
                  value={coupon}
                  onChange={(event) => setCoupon(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault()
                      void checkCoupon()
                    }
                  }}
                  placeholder="Ej. PLOMO10"
                  maxLength={50}
                  autoComplete="off"
                  disabled={saving}
                  className="pl-9 uppercase placeholder:normal-case"
                  aria-describedby="hire-coupon-help"
                />
              </div>
              {ownerId ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void checkCoupon()}
                  disabled={!couponCode || checkingCoupon || saving}
                  className="shrink-0 gap-1.5"
                >
                  {checkingCoupon && <Loader2 className="size-4 animate-spin" />}
                  Aplicar
                </Button>
              ) : null}
            </div>
            <p id="hire-coupon-help" className="text-[11px]" aria-live="polite">
              {checked?.valid ? (
                <span className="inline-flex items-center gap-1 font-medium text-primary">
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  {checked.discount != null ? `−${Number(checked.discount)}% sobre el precio que acuerden` : "Cupón válido"}
                  {checked.discount != null && selectedService?.priceFrom != null
                    ? ` (desde ${formatCurrency((Number(selectedService.priceFrom) * (100 - Number(checked.discount))) / 100)})`
                    : ""}
                </span>
              ) : checked ? (
                <span className="text-destructive">{checked.message || "Ese cupón no es válido"}</span>
              ) : (
                <span className="text-muted-foreground">El descuento se aplica cuando el profesional fije el precio.</span>
              )}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={() => void submit()} disabled={saving || !descriptionValid} className="gap-2">
            {saving && <Loader2 className="size-4 animate-spin" />}
            Enviar solicitud
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
