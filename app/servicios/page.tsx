"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import {
  BadgePercent,
  CalendarClock,
  Pencil,
  Plus,
  Send,
  Trash2,
  Users,
  Wrench,
} from "lucide-react"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { AppSidebar } from "@/components/dashboard/app-sidebar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { formatCurrency } from "@/lib/format"
import { fetchClientsSummary, type ClientsSummaryView } from "@/lib/services/clientService"
import {
  assignServiceCoupon,
  createService,
  createServiceCoupon,
  deleteAllServiceCouponAssignments,
  deleteService,
  deleteServiceCoupon,
  deleteServiceCouponAssignment,
  fetchMyServiceCoupons,
  fetchMyServices,
  fetchServiceCouponUsage,
  sendServiceCoupon,
  updateService,
  updateServiceCoupon,
  type ServiceCoupon,
  type ServiceCouponUsageRow,
  type ServiceOffered,
} from "@/lib/services/serviceOfferedService"
import { createBasicCoupon, isScheduled, nowLocalInput, toLocalDateTime, updateBasicCoupon } from "@/lib/services/couponService"

const EMPTY_SERVICE = { name: "", value: "", description: "" }
// mode: "basic" = toda la tienda, sin límite de usos, público (POST/PUT /basic); "advanced" = con usos y clientes.
const EMPTY_COUPON = { mode: "basic" as "basic" | "advanced", code: "", discount: "", quantity: "1", startsAt: "", expiresAt: "", converting: false }

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" })
}

function clientName(client: ClientsSummaryView) {
  return client.fullName || client.clientName || client.client_name || client.name || "Cliente"
}

type DeleteTarget =
  | { kind: "service"; item: ServiceOffered }
  | { kind: "coupon"; item: ServiceCoupon }

export default function ServiciosPage() {
  const [services, setServices] = useState<ServiceOffered[]>([])
  const [coupons, setCoupons] = useState<ServiceCoupon[]>([])
  const [clients, setClients] = useState<ClientsSummaryView[]>([])
  const [loading, setLoading] = useState(true)

  // Servicio
  const [serviceDialogOpen, setServiceDialogOpen] = useState(false)
  const [editingService, setEditingService] = useState<ServiceOffered | null>(null)
  const [serviceForm, setServiceForm] = useState(EMPTY_SERVICE)
  const [savingService, setSavingService] = useState(false)

  // Cupón
  const [couponDialogOpen, setCouponDialogOpen] = useState(false)
  const [editingCoupon, setEditingCoupon] = useState<ServiceCoupon | null>(null)
  const [couponForm, setCouponForm] = useState(EMPTY_COUPON)
  const [savingCoupon, setSavingCoupon] = useState(false)

  // Enviar / asignar
  const [sendCoupon, setSendCoupon] = useState<ServiceCoupon | null>(null)
  const [sendToAll, setSendToAll] = useState(false)
  const [sendClientId, setSendClientId] = useState("")
  const [sendUsageLimit, setSendUsageLimit] = useState("1")
  const [sending, setSending] = useState(false)

  // Clientes de un cupón
  const [usageCoupon, setUsageCoupon] = useState<ServiceCoupon | null>(null)
  const [usageRows, setUsageRows] = useState<ServiceCouponUsageRow[]>([])
  const [loadingUsage, setLoadingUsage] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const [servicesResult, couponsResult] = await Promise.allSettled([fetchMyServices(), fetchMyServiceCoupons()])
    if (servicesResult.status === "fulfilled") setServices(servicesResult.value)
    else toast.error(servicesResult.reason instanceof Error ? servicesResult.reason.message : "No se pudieron cargar los servicios")
    if (couponsResult.status === "fulfilled") setCoupons(couponsResult.value)
    else toast.error(couponsResult.reason instanceof Error ? couponsResult.reason.message : "No se pudieron cargar los cupones")
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
    fetchClientsSummary().then(setClients).catch(() => setClients([]))
  }, [load])

  // ---------- Servicios ----------
  const openCreateService = () => {
    setEditingService(null)
    setServiceForm(EMPTY_SERVICE)
    setServiceDialogOpen(true)
  }

  const openEditService = (service: ServiceOffered) => {
    setEditingService(service)
    setServiceForm({
      name: service.nameOfService,
      value: String(service.valueOfService),
      description: service.descriptionOfService ?? "",
    })
    setServiceDialogOpen(true)
  }

  const serviceValid = serviceForm.name.trim().length > 0
    && serviceForm.name.trim().length <= 40
    && Number(serviceForm.value) > 0
    && serviceForm.description.trim().length > 0
    && serviceForm.description.trim().length <= 255

  const saveService = async () => {
    if (!serviceValid) return
    setSavingService(true)
    const payload = {
      nameOfService: serviceForm.name.trim(),
      valueOfService: Number(serviceForm.value),
      descriptionOfService: serviceForm.description.trim(),
    }
    try {
      if (editingService) {
        const updated = await updateService(editingService.id, payload)
        setServices((list) => list.map((s) => (s.id === updated.id ? updated : s)))
        toast.success("Servicio actualizado")
      } else {
        const created = await createService(payload)
        setServices((list) => [created, ...list])
        toast.success("Servicio creado")
      }
      setServiceDialogOpen(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el servicio")
    } finally {
      setSavingService(false)
    }
  }

  // ---------- Cupones ----------
  const openCreateCoupon = () => {
    if (services.length === 0) {
      toast.info("Primero crea al menos un servicio: el cupón aplica a tus servicios.")
      return
    }
    setEditingCoupon(null)
    setCouponForm({ ...EMPTY_COUPON, startsAt: nowLocalInput() })
    setCouponDialogOpen(true)
  }

  const openEditCoupon = (coupon: ServiceCoupon) => {
    setEditingCoupon(coupon)
    setCouponForm({
      mode: coupon.appliesToAll ? "basic" : "advanced",
      code: coupon.serviceCuponCode,
      discount: String(coupon.discount),
      quantity: String(coupon.quantity ?? 1),
      startsAt: coupon.startDate ? coupon.startDate.slice(0, 16) : "",
      expiresAt: coupon.cuponDateLimit ? coupon.cuponDateLimit.slice(0, 16) : "",
      converting: false,
    })
    setCouponDialogOpen(true)
  }

  const isBasicForm = couponForm.mode === "basic"
  const couponDatesOk = couponForm.expiresAt.length > 0
    && new Date(couponForm.expiresAt).getTime() > Date.now()
    && (isBasicForm ? couponForm.startsAt.length > 0 : true)
    && (!couponForm.startsAt || new Date(couponForm.expiresAt).getTime() > new Date(couponForm.startsAt).getTime())
  const couponValid = /^[A-Za-z0-9]{1,15}$/.test(couponForm.code.trim())
    && Number(couponForm.discount) > 0
    && Number(couponForm.discount) <= 100
    && (isBasicForm || Number(couponForm.quantity) >= 1)
    && couponDatesOk

  const saveCoupon = async () => {
    if (!couponValid) return
    setSavingCoupon(true)
    const payload = {
      serviceCuponCode: couponForm.code.trim().toUpperCase(),
      discount: Number(couponForm.discount),
      quantity: Math.floor(Number(couponForm.quantity)),
      cuponDateLimit: toLocalDateTime(couponForm.expiresAt),
      startDate: couponForm.startsAt ? toLocalDateTime(couponForm.startsAt) : null,
    }
    try {
      if (isBasicForm) {
        const basic = {
          cuponCode: payload.serviceCuponCode,
          startDate: toLocalDateTime(couponForm.startsAt),
          endDate: payload.cuponDateLimit,
          discount: payload.discount,
        }
        const saved = editingCoupon
          ? await updateBasicCoupon<ServiceCoupon>("service", editingCoupon.id, basic)
          : await createBasicCoupon<ServiceCoupon>("service", basic)
        setCoupons((list) => (editingCoupon ? list.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...list]))
        toast.success(editingCoupon ? "Cupón actualizado" : "Cupón básico creado: aplica a todos tus servicios")
      } else if (editingCoupon) {
        const updated = await updateServiceCoupon(editingCoupon.id, payload)
        setCoupons((list) => list.map((c) => (c.id === updated.id ? updated : c)))
        toast.success(couponForm.converting ? "Cupón convertido en avanzado: ya puedes enviarlo" : "Cupón actualizado")
      } else {
        const created = await createServiceCoupon(payload)
        setCoupons((list) => [created, ...list])
        toast.success("Cupón creado. Ahora envíalo a tus clientes.")
      }
      setCouponDialogOpen(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el cupón")
    } finally {
      setSavingCoupon(false)
    }
  }

  const openSend = (coupon: ServiceCoupon) => {
    setSendCoupon(coupon)
    setSendToAll(false)
    setSendClientId("")
    setSendUsageLimit("1")
  }

  const sendValid = Number(sendUsageLimit) >= 1 && (sendToAll ? clients.length > 0 : sendClientId !== "")

  const doSend = async () => {
    if (!sendCoupon || !sendValid) return
    setSending(true)
    const usageLimit = Math.floor(Number(sendUsageLimit))
    try {
      if (sendToAll) {
        await assignServiceCoupon({ cuponId: sendCoupon.id, clientIds: [], assignToAll: true, usageLimit })
        toast.success(`Cupón ${sendCoupon.serviceCuponCode} enviado a todos tus clientes`)
      } else {
        await sendServiceCoupon(sendCoupon.id, Number(sendClientId), usageLimit)
        toast.success(`Cupón ${sendCoupon.serviceCuponCode} enviado`)
      }
      setSendCoupon(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo enviar el cupón")
    } finally {
      setSending(false)
    }
  }

  const openUsage = async (coupon: ServiceCoupon) => {
    setUsageCoupon(coupon)
    setUsageRows([])
    setLoadingUsage(true)
    try {
      setUsageRows(await fetchServiceCouponUsage(coupon.id))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron cargar los clientes")
    } finally {
      setLoadingUsage(false)
    }
  }

  // Un cliente puede tener varias filas (una por servicio): se quitan todas.
  const removeClientAssignments = async (rows: ServiceCouponUsageRow[]) => {
    const ids = new Set(rows.map((r) => r.id))
    try {
      await Promise.all(rows.map((row) => deleteServiceCouponAssignment(row.id)))
      setUsageRows((current) => current.filter((r) => !ids.has(r.id)))
      toast.success("Cupón quitado al cliente")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo quitar el cupón")
    }
  }

  const removeAllAssignments = async () => {
    if (!usageCoupon) return
    try {
      await deleteAllServiceCouponAssignments(usageCoupon.id)
      setUsageRows([])
      toast.success("Cupón quitado a todos los clientes")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo quitar el cupón")
    }
  }

  // Agrupa filas por cliente (el backend devuelve una por servicio).
  const usageByClient = useMemo(() => {
    const map = new Map<string, { rows: ServiceCouponUsageRow[]; name: string; email?: string }>()
    for (const row of usageRows) {
      const key = row.clientEmail || row.clientName || String(row.id)
      const entry = map.get(key) ?? { rows: [], name: row.clientName || "Cliente", email: row.clientEmail }
      entry.rows.push(row)
      map.set(key, entry)
    }
    return Array.from(map.values())
  }, [usageRows])

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      if (deleteTarget.kind === "service") {
        await deleteService(deleteTarget.item.id)
        setServices((list) => list.filter((s) => s.id !== deleteTarget.item.id))
        toast.success("Servicio eliminado")
      } else {
        await deleteServiceCoupon(deleteTarget.item.id)
        setCoupons((list) => list.filter((c) => c.id !== deleteTarget.item.id))
        toast.success("Cupón eliminado")
      }
      setDeleteTarget(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo eliminar")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <main className="flex-1 space-y-6 p-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Servicios</h1>
              <p className="mt-1 text-sm text-muted-foreground">Lo que ofreces además de productos y sus cupones.</p>
            </div>
            <Button className="gap-2" onClick={openCreateService}>
              <Plus className="size-4" aria-hidden="true" />
              Nuevo servicio
            </Button>
          </div>

          {/* Servicios */}
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((i) => <div key={i} className="h-40 animate-pulse rounded-xl bg-muted" />)}
            </div>
          ) : services.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border py-14 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-muted">
                <Wrench className="size-6 text-muted-foreground" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <p className="font-semibold">Sin servicios todavía</p>
                <p className="max-w-sm text-sm text-muted-foreground">Agrega servicios como instalación, reparación o asesoría para que tus clientes los vean en tu tienda.</p>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {services.map((service) => (
                <Card key={service.id}>
                  <CardContent className="flex h-full flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="line-clamp-2 font-semibold">{service.nameOfService}</h2>
                      <p className="shrink-0 text-lg font-bold">{formatCurrency(service.valueOfService)}</p>
                    </div>
                    <p className="line-clamp-3 flex-1 text-sm text-muted-foreground">{service.descriptionOfService || "Sin descripción."}</p>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" className="flex-1 gap-1.5" onClick={() => openEditService(service)}>
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Editar
                      </Button>
                      <Button variant="ghost" size="icon" className="text-destructive" aria-label={`Eliminar ${service.nameOfService}`} onClick={() => setDeleteTarget({ kind: "service", item: service })}>
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Cupones de servicios */}
          <Card>
            <CardHeader className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
              <CardTitle className="flex items-center gap-2">
                <BadgePercent className="size-5 text-primary" aria-hidden="true" />
                Cupones de servicios ({coupons.length})
              </CardTitle>
              <Button variant="outline" size="sm" className="gap-2" onClick={openCreateCoupon}>
                <Plus className="size-4" aria-hidden="true" />
                Nuevo cupón
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">Cada cupón aplica a todos tus servicios. Créalo y luego envíalo a un cliente o a todos.</p>
              {loading ? (
                <div className="h-20 animate-pulse rounded-xl bg-muted" />
              ) : coupons.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground">Aún no tienes cupones de servicios.</p>
              ) : (
                coupons.map((coupon) => (
                  <div key={coupon.id} className="flex flex-col gap-3 rounded-xl border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold">{coupon.serviceCuponCode}</span>
                        <Badge variant="secondary">−{coupon.discount}%</Badge>
                        <Badge variant="outline" className="font-normal">{coupon.appliesToAll ? "Básico" : "Avanzado"}</Badge>
                        {isScheduled(coupon.startDate) ? (
                          <Badge variant="outline" className="border-amber-500/40 text-amber-600 dark:text-amber-400">Programado (desde {new Date(coupon.startDate as string).toLocaleDateString("es-CO", { day: "2-digit", month: "2-digit" })})</Badge>
                        ) : coupon.active ? <Badge className="bg-primary/15 text-primary hover:bg-primary/15">Activo</Badge> : <Badge variant="outline">Vencido o agotado</Badge>}
                      </div>
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1"><CalendarClock className="size-3.5" aria-hidden="true" />Vence {formatDate(coupon.cuponDateLimit)}</span>
                        <span>{coupon.appliesToAll ? "Sin límite · 1 por cliente" : `Usos restantes: ${coupon.quantity ?? "ilimitados"}`}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {coupon.appliesToAll ? (
                        // Un básico no se asigna ni se envía (409): primero se convierte en avanzado.
                        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => { openEditCoupon(coupon); setCouponForm((f) => ({ ...f, mode: "advanced", converting: true, quantity: "1" })) }}>
                          Convertir en avanzado
                        </Button>
                      ) : (<>
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => openSend(coupon)}>
                        <Send className="size-3.5" aria-hidden="true" />
                        Enviar
                      </Button>
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => void openUsage(coupon)}>
                        <Users className="size-3.5" aria-hidden="true" />
                        Clientes
                      </Button>
                      </>)}
                      <Button size="icon" variant="ghost" className="size-8" aria-label={`Editar ${coupon.serviceCuponCode}`} onClick={() => openEditCoupon(coupon)}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button size="icon" variant="ghost" className="size-8 text-destructive" aria-label={`Eliminar ${coupon.serviceCuponCode}`} onClick={() => setDeleteTarget({ kind: "coupon", item: coupon })}>
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </main>
      </SidebarInset>

      {/* Crear / editar servicio */}
      <Dialog open={serviceDialogOpen} onOpenChange={setServiceDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingService ? "Editar servicio" : "Nuevo servicio"}</DialogTitle>
            <DialogDescription>Tus clientes lo verán en el catálogo de tu tienda.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="service-name">Nombre</Label>
              <Input id="service-name" maxLength={40} value={serviceForm.name} onChange={(e) => setServiceForm((f) => ({ ...f, name: e.target.value }))} placeholder="Instalación a domicilio" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="service-value">Precio (COP)</Label>
              <Input id="service-value" type="number" min="1" step="any" value={serviceForm.value} onChange={(e) => setServiceForm((f) => ({ ...f, value: e.target.value }))} placeholder="50000" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="service-description">Descripción</Label>
              <Textarea id="service-description" maxLength={255} rows={4} value={serviceForm.description} onChange={(e) => setServiceForm((f) => ({ ...f, description: e.target.value }))} placeholder="Qué incluye, cuánto tarda, dónde se presta..." />
              <p className="text-right text-xs text-muted-foreground">{serviceForm.description.length}/255</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setServiceDialogOpen(false)}>Cancelar</Button>
            <Button disabled={!serviceValid || savingService} onClick={() => void saveService()}>
              {savingService ? "Guardando..." : "Guardar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Crear / editar cupón */}
      <Dialog open={couponDialogOpen} onOpenChange={setCouponDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingCoupon ? "Editar cupón de servicios" : "Nuevo cupón de servicios"}</DialogTitle>
            <DialogDescription>Aplica a todos tus servicios.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <div role="radiogroup" aria-label="Tipo de cupón" className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted/40 p-1">
                {(["basic", "advanced"] as const).map((option) => {
                  const isActive = couponForm.mode === option
                  return (
                    <button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      disabled={!!editingCoupon && !isActive}
                      onClick={() => setCouponForm((f) => ({ ...f, mode: option, startsAt: option === "basic" && !f.startsAt ? nowLocalInput() : f.startsAt }))}
                      className={`rounded-lg px-3 py-1.5 text-sm transition-all disabled:cursor-not-allowed disabled:opacity-40 ${isActive ? "bg-background font-medium text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      {option === "basic" ? "Básico" : "Avanzado"}
                    </button>
                  )
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {isBasicForm
                  ? "Sin límite de usos; cada cliente lo usa 1 vez. No se envía: cualquiera con el código lo puede usar."
                  : couponForm.converting
                    ? "Define los usos totales. Al guardar queda avanzado y ya se puede enviar."
                    : "Con usos totales y lo envías a los clientes que elijas."}
              </p>
              {isBasicForm && editingCoupon && (
                <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setCouponForm((f) => ({ ...f, mode: "advanced", converting: true, quantity: "1" }))}>
                  Convertir en avanzado
                </Button>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="service-coupon-code">Código</Label>
              <Input id="service-coupon-code" maxLength={15} className="font-mono uppercase" value={couponForm.code} onChange={(e) => setCouponForm((f) => ({ ...f, code: e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase() }))} placeholder="SERVICIO10" />
              <p className="text-xs text-muted-foreground">Solo letras y números, máximo 15.</p>
            </div>
            <div className={`grid gap-3 ${isBasicForm ? "" : "grid-cols-2"}`}>
              <div className="space-y-2">
                <Label htmlFor="service-coupon-discount">Descuento (%)</Label>
                <Input id="service-coupon-discount" type="number" min="1" max="100" value={couponForm.discount} onChange={(e) => setCouponForm((f) => ({ ...f, discount: e.target.value }))} placeholder="10" />
              </div>
              {!isBasicForm && (
                <div className="space-y-2">
                  <Label htmlFor="service-coupon-quantity">Usos totales</Label>
                  <Input id="service-coupon-quantity" type="number" min="1" value={couponForm.quantity} onChange={(e) => setCouponForm((f) => ({ ...f, quantity: e.target.value }))} />
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="service-coupon-starts">Empieza{!isBasicForm && <span className="font-normal text-muted-foreground"> (opcional)</span>}</Label>
                <Input id="service-coupon-starts" type="datetime-local" value={couponForm.startsAt} onChange={(e) => setCouponForm((f) => ({ ...f, startsAt: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="service-coupon-expires">Vence</Label>
                <Input id="service-coupon-expires" type="datetime-local" value={couponForm.expiresAt} onChange={(e) => setCouponForm((f) => ({ ...f, expiresAt: e.target.value }))} />
              </div>
            </div>
            {couponForm.startsAt && couponForm.expiresAt && new Date(couponForm.expiresAt).getTime() <= new Date(couponForm.startsAt).getTime() && (
              <p className="text-xs text-destructive">La fecha de fin debe ser posterior a la de inicio.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCouponDialogOpen(false)}>Cancelar</Button>
            <Button disabled={!couponValid || savingCoupon} onClick={() => void saveCoupon()}>
              {savingCoupon ? "Guardando..." : "Guardar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Enviar cupón */}
      <Dialog open={!!sendCoupon} onOpenChange={(open) => !open && setSendCoupon(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Send className="size-5" aria-hidden="true" />Enviar cupón</DialogTitle>
            <DialogDescription>
              Envía <span className="font-mono font-semibold text-foreground">{sendCoupon?.serviceCuponCode}</span> a un cliente o a todos. Si ya lo tienen, no se duplica.
            </DialogDescription>
          </DialogHeader>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2">
            <input type="checkbox" checked={sendToAll} onChange={(e) => setSendToAll(e.target.checked)} className="size-4 accent-[var(--primary)]" />
            <span className="text-sm font-medium">Enviar a todos mis clientes ({clients.length})</span>
          </label>
          {!sendToAll && (
            <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
              {clients.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hay clientes disponibles.</p>
              ) : clients.map((client) => {
                const id = String(client.id)
                return (
                  <label key={id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/50">
                    <input type="radio" name="send-service-coupon-client" checked={sendClientId === id} onChange={() => setSendClientId(id)} className="size-4 accent-[var(--primary)]" />
                    <span className="min-w-0 flex-1 truncate text-sm">{clientName(client)}</span>
                    <span className="max-w-[10rem] truncate text-xs text-muted-foreground">{client.email || ""}</span>
                  </label>
                )
              })}
            </div>
          )}
          <div className="flex items-center gap-2">
            <Label htmlFor="service-coupon-usage">Usos por cliente</Label>
            <Input id="service-coupon-usage" type="number" min="1" value={sendUsageLimit} onChange={(e) => setSendUsageLimit(e.target.value)} className="h-9 w-24" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSendCoupon(null)}>Cancelar</Button>
            <Button disabled={!sendValid || sending} onClick={() => void doSend()}>
              {sending ? "Enviando..." : "Enviar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Clientes con el cupón */}
      <Dialog open={!!usageCoupon} onOpenChange={(open) => !open && setUsageCoupon(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Users className="size-5" aria-hidden="true" />Clientes con {usageCoupon?.serviceCuponCode}</DialogTitle>
            <DialogDescription>Quién tiene el cupón y cuántos usos le quedan.</DialogDescription>
          </DialogHeader>
          {loadingUsage ? (
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
          ) : usageByClient.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Ningún cliente tiene este cupón todavía.</p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {usageByClient.map((entry) => {
                const first = entry.rows[0]
                return (
                  <div key={entry.email || entry.name} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{entry.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {entry.email ? `${entry.email} · ` : ""}
                        Usados {first.usedCount ?? 0}{first.usageLimit != null ? ` de ${first.usageLimit}` : ""}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => void removeClientAssignments(entry.rows)}
                    >
                      Quitar
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
          {usageByClient.length > 0 && (
            <DialogFooter>
              <Button variant="outline" className="text-destructive" onClick={() => void removeAllAssignments()}>Quitar a todos</Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirmar eliminación */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleteTarget?.kind === "service" ? `¿Eliminar "${deleteTarget.item.nameOfService}"?` : `¿Eliminar el cupón ${deleteTarget?.kind === "coupon" ? deleteTarget.item.serviceCuponCode : ""}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={deleting} onClick={(e) => { e.preventDefault(); void confirmDelete() }}>
              {deleting ? "Eliminando..." : "Eliminar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SidebarProvider>
  )
}
