"use client"

import { useState, useEffect, useMemo } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { fetchClientsSummary } from "@/lib/services/clientService"
import { getStoredUser } from "@/lib/auth/session"
import { formatCurrency, formatDate, formatRelativeDate, toDate } from "@/lib/format"
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar"
import { TableEmptyState } from "@/components/dashboard/table-empty-state"
import { AppSidebar } from "@/components/dashboard/app-sidebar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Users, Search, Mail, ShoppingBag, AlertTriangle, Repeat, Receipt, Download, ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react"
import { CouponDialog } from "@/components/coupons/coupon-dialog"

import { useDebounce } from "@/hooks/use-debounce"
import { cachedFetch, CACHE_KEYS, CACHE_TTL } from "@/lib/api/apiCache"

/** Minúsculas y sin tildes, para que "jose" encuentre a "José" y "munoz" a "Muñoz". */
const foldText = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

type SortKey = "name" | "purchases" | "spent" | "discount" | "last"
type SortDir = "asc" | "desc"
type Segment = "all" | "active" | "risk" | "inactive"

/** Días sin comprar para pasar de "Activo" a "Por recuperar" y de ahí a "Inactivo". */
const ACTIVE_DAYS = 30
const RISK_DAYS = 90

const SEGMENTS: { value: Segment; label: string; hint: string }[] = [
  { value: "all", label: "Todos", hint: "" },
  { value: "active", label: "Activos", hint: `Compraron en los últimos ${ACTIVE_DAYS} días.` },
  { value: "risk", label: "Por recuperar", hint: `Llevan entre ${ACTIVE_DAYS + 1} y ${RISK_DAYS} días sin comprar: buen momento para mandarles un cupón.` },
  { value: "inactive", label: "Inactivos", hint: `Más de ${RISK_DAYS} días sin comprar. Un cupón puede hacerlos volver.` },
]

const SORT_LABELS: Record<SortKey, string> = {
  name: "Cliente",
  purchases: "Total ventas",
  spent: "Total gastado",
  discount: "Descuento",
  last: "Última compra",
}

/** Opciones del selector "Ordenar por" (la única forma de ordenar cuando la tabla se ve como tarjetas). */
const SORT_PRESETS: { value: string; label: string; key: SortKey; dir: SortDir }[] = [
  { value: "spent-desc", label: "Más gastado", key: "spent", dir: "desc" },
  { value: "purchases-desc", label: "Más compras", key: "purchases", dir: "desc" },
  { value: "last-desc", label: "Compra más reciente", key: "last", dir: "desc" },
  { value: "last-asc", label: "Más tiempo sin comprar", key: "last", dir: "asc" },
  { value: "name-asc", label: "Nombre (A–Z)", key: "name", dir: "asc" },
]

const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" })
const DAY_MS = 24 * 60 * 60 * 1000

function segmentOf(customer: Customer, now: number): Exclude<Segment, "all"> {
  if (customer.lastTime === null) return "inactive"
  const days = (now - customer.lastTime) / DAY_MS
  if (days <= ACTIVE_DAYS) return "active"
  if (days <= RISK_DAYS) return "risk"
  return "inactive"
}

/** CSV con ";" y BOM: así Excel en español (Colombia) lo abre en columnas y con tildes. */
function downloadCustomersCsv(rows: Customer[]) {
  const escape = (value: string | number) => {
    const text = String(value)
    return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  const header = ["Código", "Cliente", "Correo", "Total ventas", "Total gastado (COP)", "Descuento (COP)", "Última compra"]
  const lines = rows.map((c) => [
    `CLI-${String(c.id).padStart(3, "0")}`,
    c.name,
    c.email,
    c.totalPurchases,
    Math.round(c.totalSpent),
    Math.round(c.totalDiscount),
    c.lastPurchase ? formatDate(c.lastPurchase) : "",
  ].map(escape).join(";"))
  const blob = new Blob(["\uFEFF" + [header.join(";"), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `clientes-${formatDate(new Date().toISOString())}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

interface Customer {
  id: string
  name: string
  email: string
  totalPurchases: number
  totalSpent: number
  totalDiscount: number
  lastPurchase: string
  /** lastPurchase ya convertido a milisegundos (null si no hay fecha), para ordenar y segmentar. */
  lastTime: number | null
}

function ClientMetricSkeleton() {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4 sm:gap-4 sm:p-6">
        <Skeleton className="h-12 w-12 rounded-xl bg-muted/70" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-28 bg-muted/60" />
          <Skeleton className="h-7 w-20 bg-muted/60" />
        </div>
      </CardContent>
    </Card>
  )
}

export default function ClientesPage() {
  const [searchTerm, setSearchTerm] = useState("")
  const debouncedSearchTerm = useDebounce(searchTerm, 300)
  const [customers, setCustomers] = useState<Customer[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [couponRecipient, setCouponRecipient] = useState<string | undefined>(undefined)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [segment, setSegment] = useState<Segment>("all")
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir } | null>(null)
  const [sortMessage, setSortMessage] = useState("")

  useEffect(() => {
    async function loadCustomers() {
      try {
        setIsLoading(true)
        setLoadError(false)
        const user = getStoredUser()
        const adminId = user?.id

        if (!adminId) {
          throw new Error("No hay usuario logueado")
        }

        const data = await cachedFetch(
          CACHE_KEYS.CLIENTES(adminId),
          () => fetchClientsSummary(),
          CACHE_TTL.CLIENTES
        )

        let clientArray = []
        if (Array.isArray(data)) {
          clientArray = data
        } else if (data && typeof data === 'object') {
          const objData = data as any
          clientArray = objData.content || objData.data || objData.clients || []
        }

        const mappedData: Customer[] = clientArray.map((c: any) => ({
          id: String(c.clientId || c.id || "N/A"),
          name: c.fullName || c.clientName || c.name || "Sin nombre",
          email: c.email || "Sin correo",
          totalPurchases: Number(c.totalQuantity || c.totalPurchases || 0),
          totalSpent: Number(c.totalSpentDiscount || c.totalSpent || 0),
          totalDiscount: Number(c.totalDiscount || 0),
          lastPurchase: c.latestSale || null,
          lastTime: toDate(c.latestSale)?.getTime() ?? null,
        }))
        setCustomers(mappedData)
      } catch (err) {
        console.error("Error al cargar clientes:", err)
        setLoadError(true)
        import("@/lib/api-errors").then(({ triggerOfflineNotification }) => {
          triggerOfflineNotification(() => loadCustomers())
        })
      } finally {
        setIsLoading(false)
      }
    }
    loadCustomers()
  }, [reloadKey])

  // "Ahora" se fija al cargar los clientes, así los segmentos no cambian mientras se usa la página.
  const now = useMemo(() => Date.now(), [customers])
  const segmentCounts = useMemo(() => {
    const counts: Record<Segment, number> = { all: customers.length, active: 0, risk: 0, inactive: 0 }
    for (const c of customers) counts[segmentOf(c, now)]++
    return counts
  }, [customers, now])

  const filteredCustomers = useMemo(() => {
    const query = foldText(debouncedSearchTerm.trim())
    const rows = customers.filter(customer =>
      (segment === "all" || segmentOf(customer, now) === segment) &&
      (foldText(customer.name).includes(query) || foldText(customer.email).includes(query))
    )
    if (!sort) return rows
    const factor = sort.dir === "asc" ? 1 : -1
    // Sin fecha de compra siempre al final, sin importar la dirección.
    const lastValue = (c: Customer) => c.lastTime ?? (sort.dir === "asc" ? Infinity : -Infinity)
    return [...rows].sort((a, b) => {
      switch (sort.key) {
        case "name": return factor * collator.compare(a.name, b.name)
        case "purchases": return factor * (a.totalPurchases - b.totalPurchases)
        case "spent": return factor * (a.totalSpent - b.totalSpent)
        case "discount": return factor * (a.totalDiscount - b.totalDiscount)
        case "last": return factor * (lastValue(a) - lastValue(b) || 0)
      }
    })
  }, [customers, debouncedSearchTerm, segment, sort, now])

  function applySort(next: { key: SortKey; dir: SortDir }) {
    setSort(next)
    const dirLabel = next.key === "name"
      ? (next.dir === "asc" ? "de la A a la Z" : "de la Z a la A")
      : next.key === "last"
        ? (next.dir === "desc" ? "más reciente primero" : "más antigua primero")
        : (next.dir === "desc" ? "de mayor a menor" : "de menor a mayor")
    setSortMessage(`Ordenado por ${SORT_LABELS[next.key].toLowerCase()}, ${dirLabel}`)
  }

  /** Clic en un encabezado: números y fechas empiezan de mayor a menor (lo que más interesa), el nombre de la A a la Z. */
  function toggleSort(key: SortKey) {
    if (sort?.key === key) {
      applySort({ key, dir: sort.dir === "asc" ? "desc" : "asc" })
    } else {
      applySort({ key, dir: key === "name" ? "asc" : "desc" })
    }
  }

  const sortPresetValue = SORT_PRESETS.find((p) => p.key === sort?.key && p.dir === sort?.dir)?.value ?? ""
  const activeSegment = SEGMENTS.find((s) => s.value === segment)!

  /** Encabezado con botón para ordenar (guía sortable-table: botón dentro del th y aria-sort solo en la columna activa). */
  const sortableHead = (sortKey: SortKey, label: string, align: "left" | "center" | "right" = "left") => {
    const active = sort?.key === sortKey
    const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown
    return (
      <TableHead
        className={`px-0 text-muted-foreground ${align === "right" ? "text-right" : align === "center" ? "text-center" : ""}`}
        aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
      >
        <button
          type="button"
          onClick={() => toggleSort(sortKey)}
          aria-description="Ordenable"
          className={`inline-flex min-h-6 w-full items-center gap-1 rounded-sm px-2 py-1 font-medium hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${align === "right" ? "justify-end" : align === "center" ? "justify-center" : ""} ${active ? "text-foreground" : ""}`}
        >
          {label}
          <Icon aria-hidden="true" className={`size-3.5 shrink-0 ${active ? "" : "opacity-40"}`} />
        </button>
      </TableHead>
    )
  }

  const totalCustomers = customers.length
  const totalRevenue = useMemo(() => customers.reduce((sum, c) => sum + c.totalSpent, 0), [customers])
  const totalPurchases = useMemo(() => customers.reduce((sum, c) => sum + c.totalPurchases, 0), [customers])
  const avgPurchases = customers.length > 0 ? Math.round(totalPurchases / customers.length) : 0
  const avgTicket = totalPurchases > 0 ? totalRevenue / totalPurchases : 0



  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>

        <main className="flex-1 p-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6">
          <h1 className="mb-6 text-3xl font-bold tracking-tight">Clientes</h1>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            {isLoading && customers.length === 0 ? (
              <>
                <ClientMetricSkeleton />
                <ClientMetricSkeleton />
                <ClientMetricSkeleton />
                <ClientMetricSkeleton />
              </>
            ) : (
              <>
                <Card>
                  <CardContent className="flex items-center gap-3 p-4 sm:gap-4 sm:p-6">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl sm:size-12 bg-primary/20">
                      <Users className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Total Clientes</p>
                      <p className="text-2xl font-bold text-foreground">{totalCustomers}</p>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="flex items-center gap-3 p-4 sm:gap-4 sm:p-6">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl sm:size-12 bg-primary/20">
                      <ShoppingBag className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Ingresos Totales</p>
                      <p className="text-2xl font-bold text-foreground">{formatCurrency(totalRevenue)}</p>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="flex items-center gap-3 p-4 sm:gap-4 sm:p-6">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl sm:size-12 bg-primary/20">
                      <Repeat className="h-6 w-6 text-primary" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Promedio Compras</p>
                      <p className="text-2xl font-bold text-foreground">{avgPurchases} / cliente</p>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="flex items-center gap-3 p-4 sm:gap-4 sm:p-6">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl sm:size-12 bg-primary/20">
                      <Receipt className="h-6 w-6 text-primary" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Gasto promedio por compra</p>
                      <p className="text-2xl font-bold text-foreground">{formatCurrency(avgTicket)}</p>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </div>

          <Card>
            <CardHeader className="pb-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-primary" />
                  Lista de Clientes
                </CardTitle>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="search"
                    aria-label="Buscar clientes por nombre o correo"
                    placeholder="Buscar clientes..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                  <p className="sr-only" aria-live="polite">
                    {debouncedSearchTerm.trim() && !isLoading
                      ? `${filteredCustomers.length} ${filteredCustomers.length === 1 ? "cliente encontrado" : "clientes encontrados"}`
                      : ""}
                  </p>
                </div>
                <Select
                  value={sortPresetValue}
                  onValueChange={(value) => {
                    const preset = SORT_PRESETS.find((p) => p.value === value)
                    if (preset) applySort({ key: preset.key, dir: preset.dir })
                  }}
                >
                  <SelectTrigger className="w-full sm:w-52" aria-label="Ordenar clientes por">
                    <SelectValue placeholder="Ordenar por…" />
                  </SelectTrigger>
                  <SelectContent>
                    {SORT_PRESETS.map((p) => (
                      <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  className="gap-2"
                  disabled={filteredCustomers.length === 0}
                  onClick={() => downloadCustomersCsv(filteredCustomers)}
                >
                  <Download className="size-4" aria-hidden="true" />
                  Exportar
                </Button>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar clientes por actividad">
                {SEGMENTS.map((s) => (
                  <Button
                    key={s.value}
                    type="button"
                    size="sm"
                    variant={segment === s.value ? "default" : "outline"}
                    aria-pressed={segment === s.value}
                    onClick={() => setSegment(s.value)}
                    className="gap-1.5 rounded-full"
                  >
                    {s.label}
                    <span className="tabular-nums opacity-70">{isLoading && customers.length === 0 ? "…" : segmentCounts[s.value]}</span>
                  </Button>
                ))}
              </div>
              {activeSegment.hint && (
                <p className="mt-2 text-sm text-pretty text-muted-foreground">{activeSegment.hint}</p>
              )}
              <p className="sr-only" role="status">{sortMessage}</p>
            </CardHeader>
            <CardContent>
              <div className="table-stack overflow-x-auto" tabIndex={0} role="region" aria-label="Clientes">
                <Table aria-busy={isLoading}>
                  <TableHeader>
                    <TableRow className="border-border hover:bg-transparent">
                      {sortableHead("name", "Cliente")}
                      <TableHead className="text-muted-foreground">Gmail</TableHead>
                      {sortableHead("purchases", "Total Ventas", "center")}
                      {sortableHead("spent", "Total Gastado", "right")}
                      {sortableHead("discount", "Descuento", "right")}
                      {sortableHead("last", "Última Compra")}
                      <TableHead className="text-right text-muted-foreground">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading && customers.length === 0 ? (
                      Array.from({ length: 5 }).map((_, i) => (
                        <TableRow key={i} className="border-border">
                          <TableCell>
                            <div className="space-y-1">
                              <Skeleton className="h-4 w-32 bg-muted/60" />
                              <Skeleton className="h-4 w-16 rounded-full bg-muted/50" />
                            </div>
                          </TableCell>
                          <TableCell><Skeleton className="h-4 w-40 bg-muted/50" /></TableCell>
                          <TableCell><Skeleton className="mx-auto h-5 w-12 rounded-full bg-muted/50" /></TableCell>
                          <TableCell><Skeleton className="ml-auto h-4 w-20 bg-muted/50" /></TableCell>
                          <TableCell><Skeleton className="ml-auto h-4 w-16 bg-muted/40" /></TableCell>
                          <TableCell><Skeleton className="h-4 w-24 bg-muted/40" /></TableCell>
                          <TableCell><Skeleton className="ml-auto h-8 w-20 bg-muted/40" /></TableCell>
                        </TableRow>
                      ))
                    ) : loadError && customers.length === 0 ? (
                      <TableEmptyState
                        colSpan={7}
                        icon={AlertTriangle}
                        title="No se pudieron cargar los clientes"
                        description="Revisa tu conexión e inténtalo de nuevo."
                        action={(
                          <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
                            Reintentar
                          </Button>
                        )}
                      />
                    ) : filteredCustomers.length === 0 && !debouncedSearchTerm && segment !== "all" ? (
                      <TableEmptyState
                        colSpan={7}
                        icon={Users}
                        title={`Ningún cliente en "${activeSegment.label}"`}
                        description={activeSegment.hint}
                        action={(
                          <Button variant="outline" size="sm" onClick={() => setSegment("all")}>
                            Ver todos
                          </Button>
                        )}
                      />
                    ) : filteredCustomers.length === 0 ? (
                      <TableEmptyState
                        colSpan={7}
                        icon={debouncedSearchTerm ? Search : Users}
                        title={debouncedSearchTerm ? "No encontramos clientes" : "Sin clientes todavía"}
                        description={debouncedSearchTerm
                          ? `Ningún cliente coincide con "${debouncedSearchTerm}". Prueba con otro nombre o correo.`
                          : "Cuando alguien compre en tu tienda aparecerá aquí con sus compras y lo que ha gastado."}
                        action={debouncedSearchTerm ? (
                          <Button variant="outline" size="sm" onClick={() => setSearchTerm("")}>
                            Limpiar búsqueda
                          </Button>
                        ) : undefined}
                      />
                    ) : (
                      filteredCustomers.map((customer) => (
                        <TableRow key={customer.id} className="border-border">
                          <TableCell data-label="Cliente">
                            <div>
                              <p className="font-medium">{customer.name}</p>
                              <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold font-mono text-primary">
                                CLI-{String(customer.id).padStart(3, '0')}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell data-label="Gmail" className="text-muted-foreground">
                            {customer.email}
                          </TableCell>
                          <TableCell data-label="Total ventas" className="text-center">
                            <span className="inline-flex min-w-[3rem] justify-center rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold">
                              {customer.totalPurchases}
                            </span>
                          </TableCell>
                          <TableCell data-label="Total gastado" className="text-right font-semibold text-primary">
                            {formatCurrency(customer.totalSpent)}
                          </TableCell>
                          <TableCell data-label="Descuento" className="text-right text-muted-foreground">
                            {customer.totalDiscount > 0 ? `−${formatCurrency(customer.totalDiscount)}` : "—"}
                          </TableCell>
                          <TableCell data-label="Última compra" className="text-muted-foreground">
                            {customer.lastPurchase ? (
                              <time
                                dateTime={typeof customer.lastPurchase === "string" ? customer.lastPurchase : undefined}
                                title={formatDate(customer.lastPurchase)}
                              >
                                {formatRelativeDate(customer.lastPurchase)}
                              </time>
                            ) : "—"}
                          </TableCell>
                          <TableCell data-label="Acciones" className="text-right">
                            <div className="inline-flex flex-wrap justify-end gap-2">
                            <Button variant="ghost" size="sm" className="gap-1.5" asChild>
                              <Link
                                href={`/ventas?cliente=${encodeURIComponent(customer.name)}`}
                                aria-label={`Ver compras de ${customer.name}`}
                              >
                                <ShoppingBag className="size-3.5" aria-hidden="true" />
                                Compras
                              </Link>
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="gap-1.5"
                              onClick={() => setCouponRecipient(customer.email === "Sin correo" ? "" : customer.email)}
                              aria-label={`Enviar cupón a ${customer.name}`}
                            >
                              <Mail className="size-3.5 text-primary" />
                              Cupón
                            </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )))}
                  </TableBody>
            </Table>
              </div>
            </CardContent>
          </Card>
          <CouponDialog
            open={couponRecipient !== undefined}
            onOpenChange={(open) => { if (!open) setCouponRecipient(undefined) }}
            recipientEmail={couponRecipient}
          />
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
