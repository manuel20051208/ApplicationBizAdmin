"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  CalendarClock,
  CheckCircle2,
  Copy,
  Layers,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Send,
  Tag,
  Trash2,
  Users,
  XCircle,
} from "lucide-react"
import { toast } from "sonner"

import { AppSidebar } from "@/components/dashboard/app-sidebar"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { CouponCountdown } from "@/components/portal/coupon-countdown"
import { fetchAllProducts, type Product } from "@/lib/services/productService"
import { fetchShProducts, type ShProduct } from "@/lib/services/shProductService"
import { fetchClientsSummary, type ClientsSummaryView } from "@/lib/services/clientService"
import {
  assignProductCoupon,
  createProductCoupon,
  deleteCouponAssignment,
  deleteProductCoupon,
  fetchCouponAssignments,
  fetchMyCoupons,
  sendCouponToClient,
  updateCouponAssignment,
  updateCouponAssignments,
  updateProductCoupon,
  assignShProductCoupon,
  createShProductCoupon,
  deleteShProductCoupon,
  fetchMyShCoupons,
  sendShCouponToClient,
  updateShProductCoupon,
  createBasicCoupon,
  updateBasicCoupon,
  toLocalDateTime,
  nowLocalInput,
  isScheduled,
  type CouponAssignment,
  type ProductCoupon,
  type ShProductCoupon,
} from "@/lib/services/couponService"

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" })
}

function formatShortDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("es-CO", { day: "2-digit", month: "2-digit" })
}

function isExpired(value: string) {
  const date = new Date(value)
  return !Number.isNaN(date.getTime()) && date.getTime() < Date.now()
}

export default function CuponesPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [shProducts, setShProducts] = useState<ShProduct[]>([])
  const [clients, setClients] = useState<ClientsSummaryView[]>([])
  const [coupons, setCoupons] = useState<ProductCoupon[]>([])
  const [shCoupons, setShCoupons] = useState<ShProductCoupon[]>([])
  const [couponType, setCouponType] = useState<"product" | "secondhand">("product")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [selectedProducts, setSelectedProducts] = useState<number[]>([])
  const [allProducts, setAllProducts] = useState(true)
  const [productLimit, setProductLimit] = useState("")
  const [code, setCode] = useState("")
  const [discount, setDiscount] = useState("")
  const [quantity, setQuantity] = useState("1")
  const [unlimitedQuantity, setUnlimitedQuantity] = useState(false)
  const [expiresAt, setExpiresAt] = useState("")
  // Básico = toda la tienda, sin límite de usos, público (POST/PUT {base}/basic).
  // Avanzado = productos, usos y clientes elegidos (el formulario de siempre).
  const [mode, setMode] = useState<"basic" | "advanced">("basic")
  const [startsAt, setStartsAt] = useState(() => nowLocalInput())
  // Editando un básico: true cuando el admin pidió "Convertir en avanzado".
  const [converting, setConverting] = useState(false)
  const [allClients, setAllClients] = useState(true)
  // Público = sin asignaciones: cualquiera con el código, 1 uso por cliente.
  // Con clientes = exclusivo: solo los asignados, hasta su usageLimit.
  const [isPublic, setIsPublic] = useState(false)
  const [selectedClients, setSelectedClients] = useState<number[]>([])
  const [usageLimit, setUsageLimit] = useState("")
  const [usageLimitMode, setUsageLimitMode] = useState<"global" | "custom">("global")
  const [clientLimits, setClientLimits] = useState<Record<string, string>>({})
  const [couponToSend, setCouponToSend] = useState<{ coupon: ProductCoupon | ShProductCoupon; isSh: boolean } | null>(null)
  const [sendClientId, setSendClientId] = useState("")
  const [sendUsageLimit, setSendUsageLimit] = useState("")
  const [sending, setSending] = useState(false)
  const [editingCoupon, setEditingCoupon] = useState<ProductCoupon | null>(null)
  const [editingShCoupon, setEditingShCoupon] = useState<ShProductCoupon | null>(null)
  const [assignmentsCoupon, setAssignmentsCoupon] = useState<{ couponCode: string; couponId: number; kind: "product" | "secondhand"; rows: CouponAssignment[] } | null>(null)
  const [loadingAssignments, setLoadingAssignments] = useState(false)
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null)
  const [assignmentToDelete, setAssignmentToDelete] = useState<{ ids: number[]; name: string; product?: string } | null>(null)
  const [deletingAssignment, setDeletingAssignment] = useState(false)
  const [editingAssignmentId, setEditingAssignmentId] = useState<number | null>(null)
  const [editingUsageLimit, setEditingUsageLimit] = useState("")
  const [savingAssignment, setSavingAssignment] = useState(false)
  const [bulkLimitOpen, setBulkLimitOpen] = useState(false)
  const [bulkUsageLimit, setBulkUsageLimit] = useState("")
  const [savingBulkLimit, setSavingBulkLimit] = useState(false)

  const parseUsageLimit = (value: string): number | null => {
    const n = Number(value)
    return value.trim() !== "" && Number.isFinite(n) && n > 0 ? n : null
  }

  const setClientLimit = (clientId: number, value: string) => {
    setClientLimits((current) => {
      const next = { ...current }
      if (value.trim() === "") delete next[String(clientId)]
      else next[String(clientId)] = value.trim()
      return next
    })
  }

  const loadData = useCallback(async () => {
    setLoading(true)
    const [productsResult, shProductsResult, couponsResult, shCouponsResult, clientsResult] = await Promise.allSettled([
      fetchAllProducts(100),
      fetchShProducts(),
      fetchMyCoupons(),
      fetchMyShCoupons(),
      fetchClientsSummary(),
    ])

    if (productsResult.status === "fulfilled") {
      setProducts(productsResult.value.filter((product) => product.active !== false))
    } else {
      console.error("Error al cargar productos para cupones:", productsResult.reason)
      toast.error("No se pudieron cargar los productos aplicables")
    }

    if (shProductsResult.status === "fulfilled") {
      setShProducts(shProductsResult.value.filter((product) => product.active !== false))
    } else {
      console.error("Error al cargar productos SH para cupones:", shProductsResult.reason)
    }

    if (couponsResult.status === "fulfilled") {
      setCoupons(couponsResult.value)
    } else {
      console.error("Error al cargar cupones:", couponsResult.reason)
      toast.error(couponsResult.reason instanceof Error ? couponsResult.reason.message : "No se pudieron cargar los cupones")
    }

    if (shCouponsResult.status === "fulfilled") {
      setShCoupons(shCouponsResult.value)
    } else {
      console.error("Error al cargar cupones SH:", shCouponsResult.reason)
    }

    if (clientsResult.status === "fulfilled") {
      setClients(clientsResult.value)
    } else {
      console.error("Error al cargar clientes para asignar cupones:", clientsResult.reason)
      toast.error("No se pudieron cargar los clientes para asignar el cupón")
    }

    setLoading(false)
  }, [])

  const availableProducts = couponType === "secondhand" ? shProducts : products

  useEffect(() => {
    void loadData()
  }, [loadData])

  const baseProducts = useMemo(() => {
    if (allProducts) return availableProducts
    const selectedIds = new Set(selectedProducts)
    return availableProducts.filter((product) => selectedIds.has(product.id))
  }, [allProducts, availableProducts, selectedProducts])

  // Límite "a cuántos productos se aplica": 0/vacío = todos los elegibles.
  const limit = Number(productLimit)
  const effectiveCount = useMemo(() => {
    const cap = Number.isFinite(limit) && limit > 0 ? limit : baseProducts.length
    return Math.min(cap, baseProducts.length)
  }, [limit, baseProducts.length])
  const effectiveProductIds = useMemo(
    () => baseProducts.slice(0, Number.isFinite(limit) && limit > 0 ? limit : baseProducts.length).map((product) => product.id),
    [baseProducts, limit],
  )

  const canSubmit = useMemo(() => {
    const value = Number(discount)
    const uses = Number(quantity)
    const globalLimitOk = parseUsageLimit(usageLimit) != null
    const overridesOk = usageLimitMode === "custom"
      ? Object.values(clientLimits).every((raw) => raw.trim() === "" || parseUsageLimit(raw) != null)
      : true
    const isEditing = editingCoupon != null || editingShCoupon != null
    if (mode === "basic") {
      const start = new Date(startsAt).getTime()
      const end = new Date(expiresAt).getTime()
      return Boolean(code.trim() && value > 0 && value <= 100 && startsAt && expiresAt && end > start && end > Date.now())
    }
    const startOk = !startsAt || !expiresAt || new Date(startsAt).getTime() < new Date(expiresAt).getTime()
    const audienceOk = isEditing || isPublic || ((allClients || selectedClients.length > 0) && globalLimitOk && overridesOk)
    return Boolean(code.trim() && expiresAt && startOk && value > 0 && value <= 100 && (unlimitedQuantity || uses > 0) && effectiveCount > 0 && audienceOk)
  }, [code, discount, quantity, unlimitedQuantity, expiresAt, startsAt, mode, effectiveCount, allClients, selectedClients.length, editingCoupon, editingShCoupon, usageLimit, usageLimitMode, clientLimits, isPublic])

  const resetForm = () => {
    setCode("")
    setDiscount("")
    setQuantity("1")
    setUnlimitedQuantity(false)
    setExpiresAt("")
    setSelectedProducts([])
    setAllProducts(true)
    setProductLimit("")
    setAllClients(true)
    setIsPublic(false)
    setSelectedClients([])
    setUsageLimit("")
    setUsageLimitMode("global")
    setClientLimits({})
    setEditingCoupon(null)
    setEditingShCoupon(null)
    setMode("basic")
    setStartsAt(nowLocalInput())
    setConverting(false)
  }

  // Cambiar de modo solo al crear; al editar lo fija el tipo del cupón (o "Convertir en avanzado").
  const handleModeChange = (next: "basic" | "advanced") => {
    setMode(next)
    if (next === "basic" && !startsAt) setStartsAt(nowLocalInput())
  }

  const handleStartEdit = (coupon: ProductCoupon) => {
    setCouponType("product")
    setEditingCoupon(coupon)
    setEditingShCoupon(null)
    setMode(coupon.appliesToAll ? "basic" : "advanced")
    setConverting(false)
    setStartsAt(coupon.startDate ? coupon.startDate.slice(0, 16) : "")
    setCode(coupon.cuponCode)
    setDiscount(String(coupon.discount))
    setQuantity(coupon.quantity != null ? String(coupon.quantity) : "1")
    setExpiresAt(coupon.cuponDateLimit ? coupon.cuponDateLimit.slice(0, 16) : "")
    setProductLimit("")
    setUsageLimit("")
    const ids = coupon.productIds ?? []
    setSelectedProducts(ids)
    setAllProducts(ids.length === 0 || ids.length === products.length)
  }

  const handleStartEditSh = (coupon: ShProductCoupon) => {
    setCouponType("secondhand")
    setEditingCoupon(null)
    setEditingShCoupon(coupon)
    setMode(coupon.appliesToAll ? "basic" : "advanced")
    setConverting(false)
    setStartsAt(coupon.startDate ? coupon.startDate.slice(0, 16) : "")
    setCode(coupon.shCuponCode)
    setDiscount(String(coupon.discount))
    setQuantity(coupon.quantity != null ? String(coupon.quantity) : "1")
    setUnlimitedQuantity(coupon.quantity == null)
    setExpiresAt(coupon.cuponDateLimit ? coupon.cuponDateLimit.slice(0, 16) : "")
    setProductLimit("")
    setUsageLimit("")
    const ids = coupon.shProductIds ?? []
    setSelectedProducts(ids)
    setAllProducts(ids.length === 0 || ids.length === shProducts.length)
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = Number(discount)
    const uses = Number(quantity)
    if (!canSubmit) {
      toast.error(mode === "basic"
        ? "Completa el código, el descuento y las fechas (el fin debe ser posterior al inicio)"
        : "Completa el código, descuento, vigencia, usos y productos aplicables")
      return
    }
    const startDate = startsAt ? toLocalDateTime(startsAt) : null

    setSaving(true)
    try {
      if (mode === "basic") {
        const payload = { cuponCode: code.trim().toUpperCase(), startDate: toLocalDateTime(startsAt), endDate: toLocalDateTime(expiresAt), discount: value }
        const editingId = editingCoupon?.id ?? editingShCoupon?.id
        if (editingId != null) {
          await updateBasicCoupon(couponType, editingId, payload)
          toast.success("Cupón actualizado correctamente")
        } else {
          await createBasicCoupon(couponType, payload)
          toast.success("Cupón básico creado: aplica a toda la tienda")
        }
      } else if (editingCoupon) {
        await updateProductCoupon(editingCoupon.id, {
          cuponCode: code.trim().toUpperCase(),
          cuponDateLimit: expiresAt,
          discount: value,
          quantity: uses,
          productIds: effectiveProductIds,
          startDate,
        })
        toast.success(converting ? "Cupón convertido en avanzado: ya puedes asignarlo o enviarlo" : "Cupón actualizado correctamente")
      } else if (editingShCoupon) {
        await updateShProductCoupon(editingShCoupon.id, {
          shCuponCode: code.trim().toUpperCase(),
          cuponDateLimit: expiresAt,
          discount: value,
          quantity: unlimitedQuantity ? null : uses,
          shProductIds: effectiveProductIds,
          startDate,
        })
        toast.success(converting ? "Cupón convertido en avanzado: ya puedes asignarlo o enviarlo" : "Cupón SH actualizado correctamente")
      } else {
        const createdCoupon = couponType === "secondhand"
          ? await createShProductCoupon({
            shCuponCode: code.trim().toUpperCase(),
            cuponDateLimit: expiresAt,
            discount: value,
            quantity: unlimitedQuantity ? null : uses,
            shProductIds: effectiveProductIds,
            startDate,
          })
          : await createProductCoupon({
            cuponCode: code.trim().toUpperCase(),
            // LocalDateTime de Spring espera la fecha sin zona horaria ni sufijo Z.
            cuponDateLimit: expiresAt,
            discount: value,
            quantity: uses,
            productIds: effectiveProductIds,
            startDate,
          })
        const globalLimit = parseUsageLimit(usageLimit)
        const assignRequests = isPublic ? [] : usageLimitMode === "custom"
          ? (() => {
              const targets = allClients ? clients.map((c) => Number(c.id)) : selectedClients
              const byLimit = new Map<number, number[]>()
              for (const id of targets) {
                const raw = clientLimits[String(id)]
                const limit = parseUsageLimit(raw ?? "") ?? globalLimit
                if (limit == null) continue
                const group = byLimit.get(limit) ?? []
                group.push(id)
                byLimit.set(limit, group)
              }
              return Array.from(byLimit.entries()).map(([limit, clientIds]) => ({
                cuponId: createdCoupon.id,
                clientIds,
                assignToAll: false,
                usageLimit: limit,
              }))
            })()
          : [{
              cuponId: createdCoupon.id,
              clientIds: allClients ? [] : selectedClients,
              assignToAll: allClients,
              usageLimit: globalLimit,
            }]
        for (const assignment of assignRequests) {
          if (couponType === "secondhand") await assignShProductCoupon(assignment)
          else await assignProductCoupon(assignment)
        }
        toast.success("Cupón creado correctamente")
      }
      resetForm()
      await loadData()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el cupón")
    } finally {
      setSaving(false)
    }
  }

  const toggleProduct = (id: number) => {
    setAllProducts(false)
    setSelectedProducts((current) => current.includes(id)
      ? current.filter((productId) => productId !== id)
      : [...current, id])
  }

  const visibleCoupons = couponType === "secondhand" ? shCoupons : coupons

  const toggleClient = (id: number) => {
    setAllClients(false)
    setSelectedClients((current) => current.includes(id)
      ? current.filter((clientId) => clientId !== id)
      : [...current, id])
  }

  const handleDelete = async (coupon: ProductCoupon) => {
    try {
      await deleteProductCoupon(coupon.id)
      setCoupons((current) => current.filter((item) => item.id !== coupon.id))
      toast.success("Cupón eliminado")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo eliminar el cupón")
    }
  }

  const handleDeleteSh = async (coupon: ShProductCoupon) => {
    try {
      await deleteShProductCoupon(coupon.id)
      setShCoupons((current) => current.filter((item) => item.id !== coupon.id))
      toast.success("Cupón SH eliminado")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo eliminar el cupón SH")
    }
  }

  const handleSendCoupon = async () => {
    if (!couponToSend) return
    const clientId = Number(sendClientId)
    if (!Number.isFinite(clientId) || clientId <= 0) {
      toast.error("Selecciona un cliente")
      return
    }
    setSending(true)
    try {
      const assignments = couponToSend.isSh
        ? await sendShCouponToClient(couponToSend.coupon.id, clientId, parseUsageLimit(sendUsageLimit))
        : await sendCouponToClient(couponToSend.coupon.id, clientId, parseUsageLimit(sendUsageLimit))
      const clientName = assignments[0]?.clientName || "cliente"
      toast.success(`Cupón enviado a ${clientName}`)
      setCouponToSend(null)
      setSendClientId("")
      setSendUsageLimit("")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo enviar el cupón")
    } finally {
      setSending(false)
    }
  }

  const handleOpenAssignments = async (coupon: ProductCoupon | ShProductCoupon, isSh: boolean) => {
    const couponCode = isSh ? (coupon as ShProductCoupon).shCuponCode : (coupon as ProductCoupon).cuponCode
    setAssignmentsError(null)
    setAssignmentsCoupon({ couponCode, couponId: coupon.id, kind: isSh ? "secondhand" : "product", rows: [] })
    setLoadingAssignments(true)
    try {
      const rows = await fetchCouponAssignments(coupon.id, isSh ? "secondhand" : "product")
      setAssignmentsCoupon((current) => current ? { ...current, rows } : current)
    } catch (error) {
      setAssignmentsError(error instanceof Error ? error.message : "No se pudieron cargar los clientes del cupón")
    } finally {
      setLoadingAssignments(false)
    }
  }

  const handleDeleteAssignment = async () => {
    if (!assignmentToDelete) return
    setDeletingAssignment(true)
    try {
      for (const id of assignmentToDelete.ids) {
        await deleteCouponAssignment(id, assignmentsCoupon?.kind ?? "product")
      }
      const count = assignmentToDelete.ids.length
      setAssignmentsCoupon((current) => current
        ? { ...current, rows: current.rows.filter((row) => !assignmentToDelete.ids.includes(row.id)) }
        : current)
      setAssignmentToDelete(null)
      setAssignmentsError(null)
      toast.success(count > 1 ? `Se retiró el cupón a ${assignmentToDelete.name}` : `Asignación de ${assignmentToDelete.name} eliminada`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo eliminar la asignación")
    } finally {
      setDeletingAssignment(false)
    }
  }

  const handleSaveAssignmentLimit = async (assignmentId: number, kind: "product" | "secondhand") => {
    const value = parseUsageLimit(editingUsageLimit)
    if (value == null) {
      toast.error("Ingresa un límite válido mayor a 0")
      return
    }
    setSavingAssignment(true)
    try {
      const updated = await updateCouponAssignment(assignmentId, value, kind)
      setAssignmentsCoupon((current) => current
        ? {
            ...current,
            rows: current.rows.map((row) => row.id === assignmentId
              ? { ...row, usageLimit: updated.usageLimit ?? value, usedCount: updated.usedCount ?? row.usedCount, usedQuantity: updated.usedQuantity ?? row.usedQuantity, clientName: updated.clientName ?? row.clientName, clientEmail: updated.clientEmail ?? row.clientEmail }
              : row),
          }
        : current)
      setEditingAssignmentId(null)
      setEditingUsageLimit("")
      toast.success("Límite actualizado")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo actualizar el límite")
    } finally {
      setSavingAssignment(false)
    }
  }

  const handleSaveBulkLimit = async () => {
    if (!assignmentsCoupon) return
    const value = parseUsageLimit(bulkUsageLimit)
    if (value == null) {
      toast.error("Ingresa un límite válido mayor a 0")
      return
    }
    setSavingBulkLimit(true)
    try {
      const rows = await updateCouponAssignments(assignmentsCoupon.couponId, value, assignmentsCoupon.kind)
      setAssignmentsCoupon({ ...assignmentsCoupon, rows })
      setBulkLimitOpen(false)
      setBulkUsageLimit("")
      toast.success("Límite aplicado a todos los asignados")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo actualizar el límite del cupón")
    } finally {
      setSavingBulkLimit(false)
    }
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>

        <main className="flex-1 space-y-6 p-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Cupones</h1>
              <p className="mt-1 text-sm text-muted-foreground">Descuentos para tus productos.</p>
            </div>
            <div className="inline-flex w-fit rounded-xl border border-border bg-muted/40 p-1">
              <Button type="button" size="sm" variant={couponType === "product" ? "default" : "ghost"} onClick={() => { setCouponType("product"); setSelectedProducts([]); setAllProducts(true); setProductLimit(""); setUsageLimit(""); setUsageLimitMode("global"); setClientLimits({}); setEditingCoupon(null) }}>
                Productos nuevos
              </Button>
              <Button type="button" size="sm" variant={couponType === "secondhand" ? "default" : "ghost"} onClick={() => { setCouponType("secondhand"); setSelectedProducts([]); setAllProducts(true); setProductLimit(""); setUsageLimit(""); setUsageLimitMode("global"); setClientLimits({}); setEditingCoupon(null) }}>
                Segunda mano
              </Button>
            </div>
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">{(editingCoupon != null || editingShCoupon != null ? <><Pencil className="size-5 text-primary" /> Editar cupón</> : <><Plus className="size-5 text-primary" /> Nuevo cupón {couponType === "secondhand" ? "SH" : ""}</>)}</CardTitle>
              </CardHeader>
              <CardContent>
                <form className="space-y-4" onSubmit={handleSubmit}>
                  {/* Modo: Básico (toda la tienda) o Avanzado (productos, usos y clientes). */}
                  <div className="space-y-2">
                    <div role="radiogroup" aria-label="Tipo de cupón" className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted/40 p-1">
                      {([
                        { id: "basic", label: "Básico", icon: Tag },
                        { id: "advanced", label: "Avanzado", icon: Layers },
                      ] as const).map((option) => {
                        const isActive = mode === option.id
                        const isEditing = editingCoupon != null || editingShCoupon != null
                        const locked = isEditing && !isActive
                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="radio"
                            aria-checked={isActive}
                            disabled={locked}
                            onClick={() => handleModeChange(option.id)}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition-all disabled:cursor-not-allowed disabled:opacity-40 ${isActive ? "bg-background font-medium text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground"}`}
                          >
                            <option.icon className="size-3.5" aria-hidden="true" />
                            {option.label}
                          </button>
                        )
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {mode === "basic"
                        ? "Aplica a toda la tienda (también a lo que agregues después), sin límite de usos. Cada cliente lo usa 1 vez."
                        : converting
                          ? "Elige productos y usos. Al guardar, el cupón queda avanzado y ya se puede asignar o enviar."
                          : "Elige productos, número de usos y qué clientes pueden usarlo."}
                    </p>
                    {mode === "basic" && (editingCoupon != null || editingShCoupon != null) && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full gap-1.5"
                        onClick={() => { setConverting(true); setMode("advanced"); setAllProducts(true); setSelectedProducts([]); setQuantity("1"); setUnlimitedQuantity(couponType === "secondhand") }}
                      >
                        <Layers className="size-4" /> Convertir en avanzado
                      </Button>
                    )}
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="coupon-code">Código</Label>
                    <Input
                      id="coupon-code"
                      value={code}
                      // Máx. 15; en cupones de productos nuevos solo letras y números.
                      onChange={(event) => setCode((couponType === "product" ? event.target.value.replace(/[^a-zA-Z0-9]/g, "") : event.target.value).toUpperCase())}
                      placeholder="VERANO10"
                      maxLength={15}
                    />
                  </div>
                  <div className={`grid gap-4 ${mode === "advanced" ? "sm:grid-cols-2" : ""}`}>
                    <div className="grid gap-2">
                      <Label htmlFor="coupon-discount">Descuento (%)</Label>
                      <Input id="coupon-discount" type="number" min="1" max="100" value={discount} onChange={(event) => setDiscount(event.target.value)} placeholder="20" />
                    </div>
                    {mode === "advanced" && <div className="grid gap-2">
                      <Label htmlFor="coupon-quantity">Nº de usos</Label>
                      <Input id="coupon-quantity" type="number" min="1" value={quantity} disabled={couponType === "secondhand" && unlimitedQuantity} onChange={(event) => setQuantity(event.target.value)} />
                      {couponType === "secondhand" && <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={unlimitedQuantity} onChange={(event) => setUnlimitedQuantity(event.target.checked)} className="size-3.5 accent-[var(--primary)]" /> Uso ilimitado</label>}
                    </div>}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <Label htmlFor="coupon-starts">Empieza{mode === "advanced" && <span className="font-normal text-muted-foreground"> (opcional)</span>}</Label>
                      <Input
                        id="coupon-starts"
                        type="datetime-local"
                        value={startsAt}
                        onChange={(event) => setStartsAt(event.target.value)}
                        className="[color-scheme:light] dark:[color-scheme:dark]"
                      />
                      {mode === "advanced" && !startsAt && <span className="text-xs text-muted-foreground">Vacío = vale desde ya.</span>}
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="coupon-expires">Vence</Label>
                      <Input
                        id="coupon-expires"
                        type="datetime-local"
                        value={expiresAt}
                        min={startsAt || nowLocalInput()}
                        onChange={(event) => setExpiresAt(event.target.value)}
                        className="[color-scheme:light] dark:[color-scheme:dark]"
                      />
                    </div>
                  </div>
                  {startsAt && expiresAt && new Date(expiresAt).getTime() <= new Date(startsAt).getTime() && (
                    <p className="text-xs text-destructive">La fecha de fin debe ser posterior a la de inicio.</p>
                  )}

                  {mode === "advanced" && <>

                  <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Label>Productos</Label>
                        <span className="truncate text-xs text-muted-foreground">{allProducts ? `${availableProducts.length} en total` : `${selectedProducts.length} seleccionados`}</span>
                      </div>
                      <Button type="button" size="sm" variant={allProducts ? "default" : "outline"} onClick={() => { setAllProducts(true); setSelectedProducts([]) }}>Todos</Button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Label htmlFor="coupon-product-limit" className="text-xs font-normal text-muted-foreground">Aplicar a</Label>
                      <Input id="coupon-product-limit" type="number" min="0" value={productLimit} onChange={(event) => setProductLimit(event.target.value)} placeholder={allProducts ? String(availableProducts.length || 0) : String(selectedProducts.length || 0)} className="h-8 w-16" />
                      <span>de {baseProducts.length} productos</span>
                    </div>
                    <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
                      {availableProducts.length === 0 ? <p className="text-sm text-muted-foreground">No hay productos disponibles.</p> : availableProducts.map((product) => (
                        <label key={product.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-muted/50">
                          <input
                            type="checkbox"
                            checked={allProducts || selectedProducts.includes(product.id)}
                            onChange={() => toggleProduct(product.id)}
                            className="size-4 accent-[var(--primary)]"
                          />
                          <span className="min-w-0 flex-1 truncate text-sm">{product.name}</span>
                          <span title="Unidades disponibles" className="text-xs text-muted-foreground">{product.stock}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <Label>Quién puede usarlo</Label>
                      <div className="inline-flex rounded-lg border border-border bg-muted/20 p-0.5">
                        <button
                          type="button"
                          aria-pressed={isPublic}
                          onClick={() => setIsPublic(true)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${isPublic ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                        >
                          Público
                        </button>
                        <button
                          type="button"
                          aria-pressed={!isPublic}
                          onClick={() => setIsPublic(false)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${!isPublic ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                        >
                          Clientes
                        </button>
                      </div>
                    </div>
                    {isPublic ? (
                      <p className="text-xs text-muted-foreground">Cualquiera con el código, 1 vez por cliente.</p>
                    ) : (<>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-muted-foreground">Exclusivo · {allClients ? "todos los clientes" : `${selectedClients.length} seleccionados`}</span>
                      <Button type="button" size="sm" variant={allClients ? "default" : "outline"} onClick={() => { setAllClients(true); setSelectedClients([]) }}>Todos</Button>
                    </div>
                    <div className="grid gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label className="text-xs font-normal text-muted-foreground">Usos por cliente</Label>
                        <div className="inline-flex rounded-lg border border-border bg-muted/20 p-0.5">
                          <button
                            type="button"
                            onClick={() => { setUsageLimitMode("global"); setClientLimits({}) }}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${usageLimitMode === "global" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                          >
                            Mismo límite
                          </button>
                          <button
                            type="button"
                            onClick={() => setUsageLimitMode("custom")}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${usageLimitMode === "custom" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                          >
                            Por cliente
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input id="coupon-usage-limit" type="number" min="1" value={usageLimit} onChange={(event) => setUsageLimit(event.target.value)} placeholder="3" className="h-8 w-20" />
                        <span className="text-xs text-muted-foreground">{usageLimitMode === "custom" ? "límite general" : "usos permitidos"}</span>
                      </div>
                    </div>
                    <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                      {clients.length === 0 ? <p className="text-sm text-muted-foreground">No hay clientes disponibles.</p> : clients.map((client) => {
                        const id = Number(client.id)
                        const checked = allClients || selectedClients.includes(id)
                        return <label key={id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-muted/50">
                          <input type="checkbox" checked={checked} onChange={() => toggleClient(id)} className="size-4 accent-[var(--primary)]" />
                          <span className="min-w-0 flex-1 truncate text-sm">{client.fullName || client.clientName || client.name || "Cliente"}</span>
                          {usageLimitMode === "custom" && (
                            <input
                              type="number"
                              min="1"
                              aria-label={`Límite para ${client.fullName || client.clientName || client.name || "cliente"}`}
                              value={clientLimits[String(id)] ?? ""}
                              onChange={(event) => setClientLimit(id, event.target.value)}
                              placeholder={usageLimit || "Mismo"}
                              disabled={!checked}
                              className="h-8 w-20 shrink-0 rounded-md border border-border bg-background px-2 text-xs [color-scheme:light] dark:[color-scheme:dark]"
                            />
                          )}
                          <span className="max-w-[9rem] truncate text-xs text-muted-foreground">{client.email || ""}</span>
                        </label>
                      })}
                    </div>
                    </>)}
                  </div>
                  </>}

                  <Button type="submit" className="w-full gap-2" disabled={saving || loading || !canSubmit}>
                    {saving ? <Loader2 className="size-4 animate-spin" /> : editingCoupon != null || editingShCoupon != null ? <Pencil className="size-4" /> : <Tag className="size-4" />}
                    {saving ? (editingCoupon != null || editingShCoupon != null ? "Guardando..." : "Creando...") : converting ? "Convertir y guardar" : editingCoupon != null || editingShCoupon != null ? "Guardar cambios" : mode === "basic" ? "Crear cupón básico" : "Crear cupón"}
                  </Button>
                  {(editingCoupon != null || editingShCoupon != null) && <Button type="button" variant="outline" className="w-full" onClick={resetForm}>Cancelar edición</Button>}
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <TicketIcon /> Mis cupones {couponType === "secondhand" ? "SH" : ""}
                  {!loading && visibleCoupons.length > 0 && <Badge variant="secondary" className="font-normal">{visibleCoupons.length}</Badge>}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loading ? <div className="flex items-center justify-center py-14 text-muted-foreground"><Loader2 className="mr-2 size-5 animate-spin" /> Cargando...</div> : visibleCoupons.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border px-4 py-12 text-center"><Tag className="mx-auto mb-3 size-8 text-muted-foreground" /><p className="font-medium">Aún no tienes cupones</p><p className="mt-1 text-sm text-muted-foreground">Crea el primero desde este panel.</p></div>
                ) : <div className="space-y-3">{visibleCoupons.map((coupon) => {
                  const expired = isExpired(coupon.cuponDateLimit)
                  const active = coupon.active !== false && !expired
                  const isSh = "shCuponCode" in coupon
                  const couponCode = isSh ? coupon.shCuponCode : coupon.cuponCode
                  const productIds = isSh ? coupon.shProductIds : coupon.productIds
                  const isBasic = coupon.appliesToAll === true
                  const scheduled = isScheduled(coupon.startDate)
                  const startEdit = () => { if (isSh) handleStartEditSh(coupon as ShProductCoupon); else handleStartEdit(coupon as ProductCoupon) }
                  return <div key={coupon.id} className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-lg font-bold tracking-wide">{couponCode}</span>
                        <Badge variant="secondary" className="font-semibold text-primary">{coupon.discount}%</Badge>
                        <Badge variant="outline" className="font-normal">{isBasic ? "Básico" : "Avanzado"}</Badge>
                        {scheduled && !expired ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                            <CalendarClock className="size-3.5" /> Programado (desde {formatShortDate(coupon.startDate as string)})
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-1 text-xs font-medium ${active ? "text-primary" : "text-muted-foreground"}`}>
                            {active ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
                            {active ? "Activo" : expired ? "Expirado" : "Inactivo"}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted-foreground">
                        <span>Vence {formatDate(coupon.cuponDateLimit)}</span>
                        <span aria-hidden>·</span>
                        <span>{isBasic ? "Toda la tienda" : `${productIds?.length || 0} productos`}</span>
                        <span aria-hidden>·</span>
                        <span>{isBasic ? "Sin límite · 1 por cliente" : `${coupon.quantity ?? "Ilimitados"} usos`}</span>
                        <CouponCountdown dateLimit={coupon.cuponDateLimit} />
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {/* Un básico no se asigna ni se envía (409): primero hay que convertirlo en avanzado. */}
                      {isBasic ? (
                        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => { startEdit(); setConverting(true); setMode("advanced"); setAllProducts(true); setSelectedProducts([]); setQuantity("1"); setUnlimitedQuantity(isSh) }}>
                          <Layers className="size-4" /> Convertir en avanzado
                        </Button>
                      ) : (
                        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => { setSendClientId(""); setSendUsageLimit(""); setCouponToSend({ coupon, isSh }) }}>
                          <Send className="size-4" /> Enviar
                        </Button>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button type="button" variant="outline" size="icon" title="Más acciones" aria-label="Más acciones">
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuItem onClick={startEdit}>
                            <Pencil /> Editar
                          </DropdownMenuItem>
                          {!isBasic && (
                            <DropdownMenuItem onClick={() => void handleOpenAssignments(coupon, isSh)}>
                              <Users /> Clientes
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => { void navigator.clipboard?.writeText(couponCode); toast.success("Código copiado") }}>
                            <Copy /> Copiar código
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onClick={() => { if (isSh) void handleDeleteSh(coupon as ShProductCoupon); else void handleDelete(coupon as ProductCoupon) }}>
                            <Trash2 /> Eliminar
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                })}</div>}
              </CardContent>
            </Card>
          </div>
        </main>
      </SidebarInset>

      <Dialog open={!!couponToSend} onOpenChange={(open) => { if (!open) { setCouponToSend(null); setSendClientId(""); setSendUsageLimit("") } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Send className="size-5" /> Enviar cupón</DialogTitle>
            <DialogDescription>
              Envía <span className="font-mono font-semibold text-foreground">{couponToSend ? (couponToSend.isSh ? (couponToSend.coupon as ShProductCoupon).shCuponCode : (couponToSend.coupon as ProductCoupon).cuponCode) : ""}</span> a un cliente. Si ya lo tiene, no se duplica. Si era público, pasa a ser exclusivo.
            </DialogDescription>
          </DialogHeader>
          <Label>Cliente</Label>
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {clients.length === 0 ? <p className="text-sm text-muted-foreground">No hay clientes disponibles.</p> : clients.map((client) => {
              const id = Number(client.id)
              return (
                <label key={id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/50">
                  <input
                    type="radio"
                    name="send-coupon-client"
                    checked={sendClientId === String(id)}
                    onChange={() => setSendClientId(String(id))}
                    className="size-4 accent-[var(--primary)]"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm">{client.fullName || client.clientName || client.name || "Cliente"}</span>
                  <span className="max-w-[10rem] truncate text-xs text-muted-foreground">{client.email || ""}</span>
                </label>
              )
            })}
          </div>
          <div className="grid gap-2">
            <div className="flex items-center gap-2">
              <Label htmlFor="send-coupon-usage-limit">Límite de usos</Label>
              <Input id="send-coupon-usage-limit" type="number" min="1" value={sendUsageLimit} onChange={(event) => setSendUsageLimit(event.target.value)} placeholder="3" className="h-9 w-28" />
              <span className="text-xs text-muted-foreground">obligatorio</span>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setCouponToSend(null); setSendClientId(""); setSendUsageLimit("") }}>Cancelar</Button>
            <Button className="gap-2" onClick={handleSendCoupon} disabled={sending || !sendClientId || parseUsageLimit(sendUsageLimit) == null}>
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              {sending ? "Enviando..." : "Enviar cupón"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={assignmentsCoupon != null} onOpenChange={(open) => { if (!open) { setAssignmentsCoupon(null); setAssignmentsError(null); setEditingAssignmentId(null); setEditingUsageLimit(""); setBulkLimitOpen(false); setBulkUsageLimit("") } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Users className="size-5" /> Clientes con el cupón {assignmentsCoupon ? <span className="font-mono font-semibold text-foreground">{assignmentsCoupon.couponCode}</span> : ""}</DialogTitle>
            <DialogDescription>
              {assignmentsCoupon && !loadingAssignments && !assignmentsError
                ? assignmentsCoupon.rows.length > 0
                  ? "Exclusivo: solo estos clientes, hasta su límite de usos."
                  : "Público: cualquiera con el código, 1 vez por cliente."
                : "Usos por cliente."}
            </DialogDescription>
          </DialogHeader>
          {assignmentsCoupon && !loadingAssignments && assignmentsCoupon.rows.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => { setBulkLimitOpen((open) => !open); setBulkUsageLimit("") }}>
                <Pencil className="size-3.5" /> {bulkLimitOpen ? "Ocultar" : "Límite para todos"}
              </Button>
              {bulkLimitOpen && (
                <>
                  <input
                    type="number"
                    min="1"
                    value={bulkUsageLimit}
                    onChange={(event) => setBulkUsageLimit(event.target.value)}
                    placeholder="Nuevo límite"
                    className="h-8 w-28 rounded-md border border-border bg-background px-2 text-xs [color-scheme:light] dark:[color-scheme:dark]"
                  />
                  <Button type="button" size="sm" disabled={savingBulkLimit} onClick={() => void handleSaveBulkLimit()}>
                    {savingBulkLimit ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : null} Aplicar
                  </Button>
                </>
              )}
            </div>
          )}
          {assignmentsError ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{assignmentsError}</p>
          ) : loadingAssignments ? (
            <div className="flex items-center justify-center py-10 text-muted-foreground"><Loader2 className="mr-2 size-5 animate-spin" /> Cargando...</div>
          ) : assignmentsCoupon && assignmentsCoupon.rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center">
              <Users className="mx-auto mb-3 size-8 text-muted-foreground" />
              <p className="font-medium">Sin clientes asignados</p>
              <p className="mt-1 text-sm text-muted-foreground">Al enviarlo a un cliente se vuelve exclusivo.</p>
            </div>
          ) : assignmentsCoupon ? (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {(() => {
                const grouped = new Map<number, { key: number; name: string; email: string; rows: CouponAssignment[] }>()
                for (const row of assignmentsCoupon.rows) {
                  const key = Number(row.clientId ?? row.id)
                  const entry = grouped.get(key)
                  if (entry) entry.rows.push(row)
                  else grouped.set(key, { key, name: row.clientName || "Cliente", email: row.clientEmail || "", rows: [row] })
                }
                const list = Array.from(grouped.values())
                if (list.length === 0) {
                  return <p className="text-sm text-muted-foreground">Sin datos de clientes para este cupón.</p>
                }
                return list.map((client) => (
                  <div key={client.key} className="rounded-xl border border-border bg-muted/20 px-3 py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{client.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{client.email || (client.rows.length > 1 ? `${client.rows.length} productos` : "1 producto")}</p>
                      </div>
                    </div>
                    <div className="mt-2 space-y-1.5">
                      {client.rows.map((row) => {
                        const used = Number(row.usedCount ?? row.usedQuantity ?? 0)
                        const limit = row.usageLimit ?? null
                        const remainingUsage = row.remainingUsage != null ? Math.max(0, Number(row.remainingUsage)) : limit != null ? Math.max(0, limit - used) : null
                        const outOfLimit = remainingUsage != null && remainingUsage <= 0
                        const productLabel = row.productName || (row.productId != null ? `Producto #${row.productId}` : "")
                        const editing = editingAssignmentId === row.id
                        return (
                          <div key={row.id} className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/60 px-2.5 py-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-foreground">{productLabel || "Producto"}</p>
                              {editing ? (
                                <div className="mt-0.5 flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min="1"
                                    value={editingUsageLimit}
                                    onChange={(event) => setEditingUsageLimit(event.target.value)}
                                    autoFocus
                                    placeholder="Nuevo límite"
                                    className="h-7 w-24 rounded-md border border-border bg-background px-2 text-xs [color-scheme:light] dark:[color-scheme:dark]"
                                  />
                                  <Button type="button" size="sm" variant="default" className="h-7 px-2 text-xs" disabled={savingAssignment} onClick={() => void handleSaveAssignmentLimit(row.id, assignmentsCoupon.kind)}>
                                    {savingAssignment ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : null} Guardar
                                  </Button>
                                  <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={savingAssignment} onClick={() => { setEditingAssignmentId(null); setEditingUsageLimit("") }}>
                                    Cancelar
                                  </Button>
                                </div>
                              ) : (
                                <p className={`text-xs ${outOfLimit ? "text-destructive" : "text-muted-foreground"}`}>
                                  {used}/{limit ?? "∞"} usos
                                  {outOfLimit ? " · agotado" : remainingUsage != null ? ` · quedan ${remainingUsage}` : ""}
                                </p>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-8 text-muted-foreground hover:text-foreground"
                                title="Editar límite"
                                onClick={() => { setEditingAssignmentId(editing ? null : row.id); setEditingUsageLimit(limit != null ? String(limit) : "") }}
                              >
                                <Pencil className="size-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-8 text-muted-foreground hover:text-destructive"
                                title="Eliminar asignación"
                                onClick={() => setAssignmentToDelete({ ids: [row.id], name: client.name, product: productLabel || undefined })}
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))
              })()}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog open={assignmentToDelete != null} onOpenChange={(open) => { if (!open && !deletingAssignment) setAssignmentToDelete(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive"><Trash2 className="size-5" /> ¿Retirar el cupón?</AlertDialogTitle>
            <AlertDialogDescription>
              {assignmentToDelete
                ? assignmentToDelete.ids.length > 1
                  ? `Se eliminarán las ${assignmentToDelete.ids.length} asignaciones de ${assignmentToDelete.name}. Ya no podrá usar este cupón.`
                  : assignmentToDelete.product
                    ? `Se eliminará la asignación de ${assignmentToDelete.name} para ${assignmentToDelete.product}. Ya no podrá usar este cupón en ese producto.`
                    : `Se eliminará la asignación de ${assignmentToDelete.name}. Ya no podrá usar este cupón.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingAssignment}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => { event.preventDefault(); void handleDeleteAssignment() }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {deletingAssignment ? <><Loader2 className="mr-2 size-4 animate-spin" /> Eliminando...</> : "Retirar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SidebarProvider>
  )
}

function TicketIcon() {
  return <Tag className="size-5 text-primary" />
}
