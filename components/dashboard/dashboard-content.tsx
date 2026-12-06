"use client"

import { useEffect, useState, useCallback } from "react"
import dynamic from "next/dynamic"
import { Download, DollarSign, FileText, Package, Users } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DateRangePicker, formatIsoRange, type IsoDateRange } from "./date-range-picker"
import { StatCard } from "./stat-card"
import { Delta, fullMonth } from "./chart-helpers"
import { RecentSalesTable } from "./recent-sales-table"
import { formatCurrency } from "@/lib/format"
import {
  fetchDashboardData,
  fetchDashboardExcel,
  fetchDashboardPdf,
  fetchBestClients,
  fetchBestProducts,
  type DateRange,
  type RevenueDataPoint,
} from "@/lib/services/adminService"
import { type SaleItemView } from "@/lib/services/saleService"
import { cachedFetch, CACHE_KEYS, CACHE_TTL } from "@/lib/api/apiCache"

const RevenueChart = dynamic(
  () => import("./revenue-chart").then((m) => m.RevenueChart),
  {
    ssr: false,
    loading: () => <RevenueChartSkeleton />,
  }
)

function RevenueChartSkeleton() {
  return (
    <Card className="h-full min-h-[160px] border-border bg-card/60 py-4 backdrop-blur-md">
      <CardHeader>
        <CardTitle className="text-lg font-semibold text-foreground">
          Ingresos por mes
        </CardTitle>
        <CardDescription>
          Ingresos mensuales por mes
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-[300px] w-full animate-pulse rounded-md bg-muted/50" />
      </CardContent>
    </Card>
  )
}

const SPANISH_MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
const MONTH_LABELS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
// El back arma monthName con TO_CHAR('TMMonth'): sale en el idioma de Postgres (español local, inglés en la VM).
const ENGLISH_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

function normalizeText(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
}

/** "yyyy-MM-dd" → { year, month (0-11) }; null si no es válido. */
function parseYearMonth(value?: string | null) {
  const match = /^(\d{4})-(\d{2})/.exec(value ?? "")
  if (!match) return null
  return { year: Number(match[1]), month: Number(match[2]) - 1 }
}

// Prefijos de 3 letras en español e inglés ("ene"/"jan", "dic"/"dec"…); no chocan entre idiomas.
const MONTH_PREFIXES = SPANISH_MONTHS.map((es, i) => [normalizeText(es).slice(0, 3), normalizeText(ENGLISH_MONTHS[i]).slice(0, 3)])

/**
 * Mes (0-11) de una fila de monthlyData. Usa monthNumber si el back lo manda; si no, el nombre
 * en español o en inglés, completo o abreviado ("Diciembre", "December", "Dic", "Dec.").
 */
function monthIndexOf(row: any): number | null {
  const number = Number(row?.monthNumber ?? row?.month)
  if (Number.isInteger(number) && number >= 1 && number <= 12) return number - 1
  const name = normalizeText(typeof row?.monthName === "string" ? row.monthName.trim() : "")
  if (name.length < 3) return null
  const index = MONTH_PREFIXES.findIndex((prefixes) => prefixes.includes(name.slice(0, 3)))
  return index >= 0 ? index : null
}

/**
 * Un punto por mes entre from y to (el rango que aplicó el backend). Cada mes se busca en
 * monthlyData por mes + year, porque un rango puede cruzar años.
 */
function buildMonthlyPoints(monthlyData: any[], from?: string, to?: string): RevenueDataPoint[] {
  const today = new Date()
  const start = parseYearMonth(from) ?? { year: today.getFullYear(), month: 0 }
  const end = parseYearMonth(to) ?? { year: today.getFullYear(), month: today.getMonth() }
  const crossesYears = start.year !== end.year
  const points: RevenueDataPoint[] = []
  const rows = monthlyData.map((m: any) => ({ row: m, month: monthIndexOf(m) }))

  let { year, month } = start
  while (year < end.year || (year === end.year && month <= end.month)) {
    const found = rows.find((r) => r.month === month && (r.row?.year == null || Number(r.row.year) === year))?.row
    points.push({
      month: crossesYears ? `${MONTH_LABELS[month]} ${String(year).slice(-2)}` : MONTH_LABELS[month],
      ingresos: Number(found?.monthlyTotal) || 0,
    })
    month += 1
    if (month > 11) {
      month = 0
      year += 1
    }
  }
  return points
}

interface RankingEntry {
  id: string
  name: string
  quantity: number
  amount: number
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?"
}

/**
 * Ranking en barras: cada fila es el nombre + una barra proporcional a sus compras (la más alta = 100%).
 * Se lee de un vistazo quién va primero y por cuánto, cosa que el podio no decía.
 */
function RankingCard({ title, description, icon: Icon, entries, loading, emptyMessage, showAvatar }: {
  title: string
  description: string
  icon: typeof Users
  entries: RankingEntry[]
  loading: boolean
  emptyMessage: string
  showAvatar?: boolean
}) {
  const rows = entries.slice(0, 5)
  const max = Math.max(1, ...rows.map((e) => e.quantity))
  const total = rows.reduce((sum, e) => sum + e.quantity, 0)

  return (
    <Card className="h-full gap-4 border-border bg-card/60">
      <CardHeader className="pb-0">
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
          <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-5">
            {[1, 2, 3].map((rank) => (
              <div key={rank} className="space-y-2">
                <div className="flex justify-between">
                  <div className="h-3 w-32 animate-pulse rounded bg-muted/60" />
                  <div className="h-3 w-10 animate-pulse rounded bg-muted/50" />
                </div>
                <div className="h-2 animate-pulse rounded-full bg-muted/40" />
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="flex min-h-32 flex-col items-center justify-center text-center">
            <Icon className="mb-2 size-8 text-muted-foreground/40" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">Sin datos disponibles</p>
            <p className="mt-1 max-w-52 text-xs text-muted-foreground">{emptyMessage}</p>
          </div>
        ) : (
          <ol className="space-y-4">
            {rows.map((entry, index) => {
              const first = index === 0
              const share = total > 0 ? Math.round((entry.quantity / total) * 100) : 0
              return (
                <li key={entry.id} className="flex items-center gap-3">
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${first ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground"}`}
                  >
                    <span className="sr-only">Puesto </span>
                    {index + 1}
                  </span>
                  {showAvatar && (
                    <span className="hidden size-8 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground sm:flex" aria-hidden="true">
                      {getInitials(entry.name)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className={`truncate text-sm text-foreground ${first ? "font-semibold" : "font-medium"}`} title={entry.name}>
                        {entry.name}
                      </p>
                      <p className="shrink-0 text-sm tabular-nums text-foreground">
                        {entry.quantity.toLocaleString("es-CO")}
                        <span className="ml-1 text-xs text-muted-foreground">{entry.quantity === 1 ? "compra" : "compras"}</span>
                      </p>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                        <div
                          className={`ranking-bar h-full rounded-full bg-primary ${first ? "" : "opacity-55"}`}
                          style={{ width: `${(entry.quantity / max) * 100}%`, animationDelay: `${index * 80}ms` }}
                        />
                      </div>
                      <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground" title="Parte de las compras de este top">
                        {share}%
                      </span>
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}

export function DashboardContent() {
  const [totalRevenue, setTotalRevenue] = useState<number | null>(null)
  const [totalStock, setTotalStock] = useState<number | null>(null)
  const [totalClients, setTotalClients] = useState<number | null>(null)
  const [graphicData, setGraphicData] = useState<RevenueDataPoint[]>([])
  const [latestSales, setLatestSales] = useState<SaleItemView[]>([])
  const [latestSalesTotal, setLatestSalesTotal] = useState(0)
  const [topClients, setTopClients] = useState<RankingEntry[]>([])
  const [topProducts, setTopProducts] = useState<RankingEntry[]>([])
  const [exporting, setExporting] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [loading, setLoading] = useState(true)
  // Periodo elegido en el calendario (yyyy-MM-dd, siempre completo y ordenado). null = valores del backend.
  const [selectedRange, setSelectedRange] = useState<IsoDateRange | null>(null)
  const [appliedRange, setAppliedRange] = useState<IsoDateRange | null>(null)
  const range: DateRange | undefined = selectedRange ?? undefined
  const rangeKey = range ? `${range.from}:${range.to}` : ""

  const processDashboardData = useCallback((dashboardData: any) => {
    setTotalRevenue(dashboardData?.totalSales ?? 0);
    setTotalStock(dashboardData?.totalProducts ?? 0);
    setTotalClients(dashboardData?.totalClients ?? 0);

    const monthlyData = Array.isArray(dashboardData?.monthlyData) ? dashboardData.monthlyData : [];
    const graphicPoints = buildMonthlyPoints(monthlyData, dashboardData?.from, dashboardData?.to);
    setGraphicData(graphicPoints);

    const salesArr = dashboardData?.showLatestSales?.content || [];
    const mappedSales = salesArr.map((item: any) => {
      let dateStr = "—";
      if (item.latestSale) {
        const d = new Date(item.latestSale);
        if (!isNaN(d.getTime())) {
          dateStr = d.toLocaleDateString("es-CO", { year: "numeric", month: "short", day: "numeric" });
        }
      }

      return {
        id: item.id,
        full_name: item.fullName || "Cliente Desconocido",
        quantity: item.totalQuantity || 0,
        totalPrice: item.totalSpent || 0,
        status: "completado",
        date: dateStr,
        productName: `${item.totalQuantity || 1} producto(s)`
      };
    });
    setLatestSales(mappedSales);
    setLatestSalesTotal(dashboardData?.showLatestSales?.totalElements ?? 0);

    const mapRanking = (ranking: any[], type: "client" | "product") => Array.isArray(ranking)
      ? ranking.map((entry: any, index: number) => ({
          id: String(entry.id ?? entry.clientId ?? entry.productId ?? entry.userId ?? index),
          name: type === "client"
            ? entry.name || entry.fullName || entry.full_name || entry.clientName || entry.client_name || "Cliente sin nombre"
            : entry.name || entry.productName || entry.product_name || entry.productsName || entry.products_name || "Producto sin nombre",
          quantity: Number(entry.amountOfBuys ?? entry.quantity ?? entry.totalQuantity ?? entry.salesCount ?? entry.count ?? entry.unitsSold ?? 0),
          amount: Number(entry.amount ?? entry.totalAmount ?? entry.totalSpent ?? entry.revenue ?? 0),
        }))
      : [];

    setTopClients(mapRanking(
      dashboardData?.topClients ?? dashboardData?.bestClients ?? dashboardData?.topCustomers ?? [],
      "client"
    ));
    setTopProducts(mapRanking(
      dashboardData?.topProducts ?? dashboardData?.bestProducts ?? dashboardData?.topSellingProducts ?? [],
      "product"
    ));
  }, []);

  const loadDashboard = useCallback(async () => {
    const [from, to] = rangeKey ? rangeKey.split(":") : []
    const activeRange: DateRange | undefined = rangeKey ? { from, to } : undefined
    // Cada periodo tiene su propia entrada de caché; sin periodo se reutiliza la precargada.
    const suffix = rangeKey ? `:${rangeKey}` : ""
    try {
      setLoading(true)

      const [dashboardData, bestClients, bestProducts] = await Promise.all([
        cachedFetch(CACHE_KEYS.DASHBOARD + suffix, () => fetchDashboardData(activeRange), CACHE_TTL.DASHBOARD),
        cachedFetch(CACHE_KEYS.MEJORES_CLIENTES + suffix, () => fetchBestClients(activeRange), CACHE_TTL.MEJORES_CLIENTES),
        cachedFetch(CACHE_KEYS.MEJORES_PRODUCTOS + suffix, () => fetchBestProducts(activeRange), CACHE_TTL.MEJORES_PRODUCTOS),
      ])
      setAppliedRange(activeRange ? { from, to } : null)

      processDashboardData({
        ...dashboardData,
        bestClients,
        bestProducts,
      });

    } catch (err) {
      console.error("Error al cargar dashboard:", err)
      import("@/lib/api-errors").then(({ triggerOfflineNotification }) => {
        triggerOfflineNotification(() => loadDashboard())
      })
    } finally {
      setLoading(false)
    }
  }, [processDashboardData, rangeKey])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const rangeLabel = appliedRange ? formatIsoRange(appliedRange) : null
  const lastMonth = graphicData.length > 0 ? graphicData[graphicData.length - 1] : null
  const prevMonth = graphicData.length > 1 ? graphicData[graphicData.length - 2] : null
  const fileSuffix = range ? `${range.from}_a_${range.to}` : new Date().toISOString().slice(0, 10)

  const handleExportExcel = useCallback(async () => {
    const toastId = toast.loading("Generando reporte Excel...")
    try {
      setExporting(true)
      const blob = await fetchDashboardExcel(range)
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `reporte-dashboard-${fileSuffix}.xlsx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success("Reporte Excel descargado correctamente", { id: toastId })
    } catch (err) {
      console.error("Error al exportar Excel:", err)
      toast.error("No se pudo descargar el reporte Excel", { id: toastId })
    } finally {
      setExporting(false)
    }
  }, [range?.from, range?.to, fileSuffix])

  const handleExportPdf = useCallback(async () => {
    const toastId = toast.loading("Generando reporte PDF...")
    try {
      setExportingPdf(true)
      const blob = await fetchDashboardPdf(range)
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `reporte-dashboard-${fileSuffix}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success("Reporte PDF descargado correctamente", { id: toastId })
    } catch (err) {
      console.error("Error al exportar PDF:", err)
      toast.error("No se pudo descargar el reporte PDF", { id: toastId })
    } finally {
      setExportingPdf(false)
    }
  }, [range?.from, range?.to, fileSuffix])

  return (
    <div className="relative isolate flex flex-1 flex-col gap-5 overflow-hidden p-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:gap-6 sm:p-6 sm:pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6">
      <div className="relative z-10 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Bienvenido de nuevo. Aquí está el resumen de tu negocio.
          </p>
        </div>
        {/* En el celular: los tres controles en una sola fila (antes quedaban en dos). */}
        <div className="grid w-full grid-cols-[1fr_auto_auto] items-center gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <DateRangePicker value={selectedRange} onChange={setSelectedRange} />
          <Button
            onClick={handleExportPdf}
            disabled={exportingPdf}
            variant="outline"
            className="dashboard-export-button h-9 flex-1 gap-2 px-3 text-xs backdrop-blur-md sm:flex-none"
          >
            <FileText className="h-4 w-4" />
            {exportingPdf ? "..." : <><span className="sm:hidden">PDF</span><span className="hidden sm:inline">Exportar PDF</span></>}
          </Button>
          <Button
            onClick={handleExportExcel}
            disabled={exporting}
            variant="outline"
            className="dashboard-export-button h-9 flex-1 gap-2 px-3 text-xs backdrop-blur-md sm:flex-none"
          >
            <Download className="h-4 w-4" />
            {exporting ? "..." : <><span className="sm:hidden">Excel</span><span className="hidden sm:inline">Exportar Excel</span></>}
          </Button>
        </div>
      </div>

      {/* Celular: el primero a lo ancho y los otros dos lado a lado (antes, tres tarjetas enormes en columna). */}
      <div className="relative z-10 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3 [&>*:first-child]:col-span-2 xl:[&>*:first-child]:col-span-1">
        <StatCard
          title={rangeLabel ? "Ingresos del periodo" : "Ingresos del año"}
          value={formatCurrency(totalRevenue ?? 0)}
          caption={lastMonth ? (
            <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>{fullMonth(lastMonth.month)}:</span>
              <Delta current={lastMonth.ingresos} previous={prevMonth?.ingresos ?? null} previousLabel={prevMonth ? fullMonth(prevMonth.month) : null} />
            </span>
          ) : (rangeLabel ?? "Ventas del año en curso")}
          trend={graphicData.map((p) => p.ingresos)}
          icon={DollarSign}
          loading={loading && totalRevenue === null}
        />
        <StatCard
          title="Productos en stock"
          value={(totalStock ?? 0).toLocaleString("es-CO")}
          caption="Productos activos en tu catálogo"
          icon={Package}
          loading={loading && totalStock === null}
        />
        <StatCard
          title="Clientes registrados"
          value={(totalClients ?? 0).toLocaleString("es-CO")}
          caption="Total de clientes de tu tienda"
          icon={Users}
          loading={loading && totalClients === null}
        />
      </div>

      <div className="relative z-10 grid w-full min-w-0 grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        {loading && graphicData.length === 0 ? (
          <RevenueChartSkeleton />
        ) : (
          <RevenueChart data={graphicData} loading={false} />
        )}
        <div className="min-w-0">
          <RecentSalesTable sales={latestSales} loading={loading && latestSales.length === 0} totalElements={latestSalesTotal} />
        </div>
      </div>

      <div className="relative z-10 grid w-full min-w-0 grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        <RankingCard
          title="3 mejores clientes"
          description={rangeLabel ? `Clientes con mayor gasto · ${rangeLabel}` : "Clientes con mayor actividad y gasto (histórico)"}
          icon={Users}
          entries={topClients}
          loading={loading}
          showAvatar
          emptyMessage="El ranking aparecerá cuando el backend entregue los mejores clientes."
        />
        <RankingCard
          title="3 mejores productos"
          description={rangeLabel ? `Productos con mayor rendimiento · ${rangeLabel}` : "Productos con mayor rendimiento (histórico)"}
          icon={Package}
          entries={topProducts}
          loading={loading}
          emptyMessage="El ranking aparecerá cuando el backend entregue los mejores productos."
        />
      </div>
    </div>
  )
}

