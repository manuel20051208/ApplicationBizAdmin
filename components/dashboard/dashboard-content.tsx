"use client"

import { useEffect, useState, useCallback } from "react"
import dynamic from "next/dynamic"
import { Download, DollarSign, FileText, Package, Users } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DateRangePicker, formatIsoRange, type IsoDateRange } from "./date-range-picker"
import { StatCard } from "./stat-card"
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
          Resumen de Ingresos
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

function normalizeText(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
}

/** "yyyy-MM-dd" → { year, month (0-11) }; null si no es válido. */
function parseYearMonth(value?: string | null) {
  const match = /^(\d{4})-(\d{2})/.exec(value ?? "")
  if (!match) return null
  return { year: Number(match[1]), month: Number(match[2]) - 1 }
}

/**
 * Un punto por mes entre from y to (el rango que aplicó el backend). Cada mes se busca en
 * monthlyData por monthName + year, porque un rango puede cruzar años.
 */
function buildMonthlyPoints(monthlyData: any[], from?: string, to?: string): RevenueDataPoint[] {
  const today = new Date()
  const start = parseYearMonth(from) ?? { year: today.getFullYear(), month: 0 }
  const end = parseYearMonth(to) ?? { year: today.getFullYear(), month: today.getMonth() }
  const crossesYears = start.year !== end.year
  const points: RevenueDataPoint[] = []

  let { year, month } = start
  while (year < end.year || (year === end.year && month <= end.month)) {
    const fullName = normalizeText(SPANISH_MONTHS[month])
    const shortName = normalizeText(MONTH_LABELS[month])
    const found = monthlyData.find((m: any) => {
      const name = normalizeText(typeof m?.monthName === "string" ? m.monthName : "")
      const sameMonth = name === fullName || name.startsWith(shortName)
      const sameYear = m?.year == null || Number(m.year) === year
      return sameMonth && sameYear
    })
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

function RankingCard({ title, description, icon: Icon, entries, loading, emptyMessage }: {
  title: string
  description: string
  icon: typeof Users
  entries: RankingEntry[]
  loading: boolean
  emptyMessage: string
}) {
  const podium = entries.slice(0, 3)
  const podiumOrder = podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium
  const rankStyles = [
    "order-2 min-h-36",
    "order-1 min-h-28",
    "order-3 min-h-24",
  ]

  return (
    <Card className="h-full border-border bg-card/60 backdrop-blur-md">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg font-semibold text-foreground">
          <Icon className="size-5 text-primary" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((rank) => (
              <div key={rank} className="flex items-center gap-3">
                <div className="size-8 animate-pulse rounded-full bg-muted/60" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-28 animate-pulse rounded bg-muted/60" />
                  <div className="h-2 w-20 animate-pulse rounded bg-muted/40" />
                </div>
                <div className="h-3 w-12 animate-pulse rounded bg-muted/50" />
              </div>
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="flex min-h-32 flex-col items-center justify-center text-center">
            <Icon className="mb-2 size-8 text-muted-foreground/40" />
            <p className="text-sm font-medium text-foreground">Sin datos disponibles</p>
            <p className="mt-1 max-w-52 text-xs text-muted-foreground">
              {emptyMessage}
            </p>
          </div>
        ) : (
          <div className="relative grid min-h-56 grid-cols-3 items-end gap-2 overflow-hidden rounded-2xl border border-border/70 bg-card/30 px-2 pb-0 pt-8 shadow-inner sm:px-6">
            <div className="pointer-events-none absolute inset-x-8 top-5 h-20 rounded-full bg-primary/10 blur-3xl" />
            {podiumOrder.map((entry, position) => {
              const rank = podium.length === 3 ? [2, 1, 3][position] : position + 1
              const pedestalHeight = rank === 1 ? "h-28" : rank === 2 ? "h-20" : "h-16"
              const pedestalStyle = rank === 1
                ? "from-primary/40 to-primary/20"
                : rank === 2
                  ? "from-primary/25 to-primary/10"
                  : "from-primary/20 to-primary/5"
              return (
                <div key={entry.id} className={`relative z-10 flex flex-col items-center justify-end text-center ${rankStyles[rank - 1] || ""}`}>
                  <div className="mb-2 flex min-h-16 flex-col items-center justify-end">
                    <div className="relative flex size-12 items-center justify-center rounded-full border-2 border-primary/30 bg-primary/10 text-sm font-black text-primary shadow-lg shadow-primary/10">
                      {getInitials(entry.name)}
                    </div>
                  </div>
                  <p className="mb-1 w-full max-w-32 truncate text-xs font-bold text-foreground">{entry.name}</p>
                  <p className="mb-2 text-[11px] font-medium text-muted-foreground">{entry.quantity} compras</p>
                  <div className={`relative flex w-full max-w-36 items-end justify-center rounded-t-xl bg-gradient-to-b ${pedestalStyle} ${pedestalHeight}`}>
                    <span className="mb-3 flex size-9 items-center justify-center rounded-full bg-primary text-lg font-black text-primary-foreground shadow-md shadow-primary/20">{rank}</span>
                  </div>
                </div>
              )
            })}
          </div>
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
    <div className="relative isolate flex flex-1 flex-col gap-5 overflow-hidden p-3 pb-24 sm:gap-6 sm:p-6 sm:pb-6">
      <div className="relative z-10 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">
            Bienvenido de nuevo. Aquí está el resumen de tu negocio.
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <DateRangePicker value={selectedRange} onChange={setSelectedRange} />
          <Button
            onClick={handleExportPdf}
            disabled={exportingPdf}
            variant="outline"
            className="dashboard-export-button h-9 flex-1 gap-2 px-3 text-xs backdrop-blur-md sm:flex-none"
          >
            <FileText className="h-4 w-4" />
            {exportingPdf ? "Exportando..." : "Exportar PDF"}
          </Button>
          <Button
            onClick={handleExportExcel}
            disabled={exporting}
            variant="outline"
            className="dashboard-export-button h-9 flex-1 gap-2 px-3 text-xs backdrop-blur-md sm:flex-none"
          >
            <Download className="h-4 w-4" />
            {exporting ? "Exportando..." : "Exportar Excel"}
          </Button>
        </div>
      </div>

      <div className="relative z-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <StatCard
          title="Ingresos Totales"
          value={totalRevenue !== null ? formatCurrency(totalRevenue) : "$0.00"}
          change={rangeLabel ? "Ventas del periodo" : "Ventas del año en curso"}
          changeType="positive"
          icon={DollarSign}
          loading={loading && totalRevenue === null}
        />
        <StatCard
          title="Productos en Stock"
          value={totalStock !== null ? totalStock.toLocaleString() : "0"}
          change="Productos activos"
          changeType="neutral"
          icon={Package}
          loading={loading && totalStock === null}
        />
        <StatCard
          title="Clientes Registrados"
          value={totalClients !== null ? totalClients.toLocaleString() : "0"}
          change="Total de clientes"
          changeType="positive"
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

