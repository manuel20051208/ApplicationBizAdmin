"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Activity, BriefcaseBusiness, CircleCheck, Clock3, ReceiptText, ShieldCheck, Star } from "lucide-react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { StatCard } from "@/components/dashboard/stat-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatCurrency, toDate } from "@/lib/format"
import { fetchAllIncomingHires, hireTotal, type Hire, type HireStatus } from "@/lib/services/hireService"
import {
  fetchMyProfessionalProfile,
  fetchMyServicesDashboard,
  fetchProfessionalTrust,
  type ServicesDashboard as ServicesDashboardData,
  type ServicesDashboardPoint,
  type ServicesDashboardTopService,
} from "@/lib/services/professionalService"

const ranges = [7, 30, 90] as const
type Range = (typeof ranges)[number]

const statuses: { key: HireStatus; label: string }[] = [
  { key: "PENDING", label: "Pendientes" },
  { key: "ACCEPTED", label: "Aceptadas" },
  { key: "COMPLETED", label: "Completadas" },
  { key: "REJECTED", label: "Rechazadas" },
  { key: "CANCELLED", label: "Canceladas" },
]

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

function dateRange(days: Range) {
  const end = new Date()
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - days + 1)
  return { from: dayKey(start), to: dayKey(end), start, end }
}

function count(value: number | undefined) {
  return (value ?? 0).toLocaleString("es-CO")
}

function rate(value: number | null) {
  if (value == null || !Number.isFinite(value)) return "—"
  return `${new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(value * 100)} %`
}

function calculateDashboard(hires: Hire[], from: Date, to: Date, trust: Awaited<ReturnType<typeof fetchProfessionalTrust>>): ServicesDashboardData {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime()
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1).getTime()
  const inRange = hires.filter((hire) => {
    const time = toDate(hire.createdAt)?.getTime()
    return time != null && time >= start && time < end
  })
  const hiresByStatus: ServicesDashboardData["hiresByStatus"] = {}
  for (const { key } of statuses) hiresByStatus[key] = 0

  const seriesMap = new Map<string, ServicesDashboardPoint>()
  for (let day = new Date(start); day.getTime() < end; day.setDate(day.getDate() + 1)) {
    const date = dayKey(day)
    seriesMap.set(date, { date, hires: 0, completed: 0, revenue: 0 })
  }
  const topMap = new Map<string, ServicesDashboardTopService>()
  let revenue = 0
  let completedJobs = 0
  for (const hire of inRange) {
    hiresByStatus[hire.status] = (hiresByStatus[hire.status] ?? 0) + 1
    const date = toDate(hire.createdAt)
    const point = date ? seriesMap.get(dayKey(date)) : undefined
    if (point) point.hires++

    const title = hire.serviceTitle?.trim() || "Servicio general"
    const service = topMap.get(title) ?? { serviceId: hire.professionalServiceId, title, hires: 0, completed: 0, revenue: 0 }
    service.hires++
    if (hire.status === "COMPLETED") {
      const price = Number(hireTotal(hire)) || 0
      completedJobs++
      revenue += price
      service.completed++
      service.revenue += price
      if (point) {
        point.completed++
        point.revenue += price
      }
    }
    topMap.set(title, service)
  }

  const accepted = (hiresByStatus.ACCEPTED ?? 0) + completedJobs
  return {
    hiresByStatus,
    totalHires: inRange.length,
    completedJobs,
    revenue,
    averageTicket: completedJobs ? revenue / completedJobs : null,
    ratingAverage: trust.ratingAverage,
    ratingCount: trust.ratingCount,
    trustScore: trust.trustScore,
    acceptanceRate: inRange.length ? accepted / inRange.length : null,
    completionRate: accepted ? completedJobs / accepted : null,
    medianResponseMinutes: trust.medianResponseMinutes,
    series: [...seriesMap.values()],
    topServices: [...topMap.values()].sort((a, b) => b.hires - a.hires || b.revenue - a.revenue),
  }
}

function shortDate(value: string) {
  const date = toDate(value)
  return date ? date.toLocaleDateString("es-CO", { day: "numeric", month: "short" }) : value
}

function fullDate(value: unknown) {
  const date = toDate(value)
  return date ? date.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" }) : "Fecha no disponible"
}

export function ServicesDashboard() {
  const [range, setRange] = useState<Range>(30)
  const [retry, setRetry] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [noProfile, setNoProfile] = useState(false)
  const [dashboard, setDashboard] = useState<ServicesDashboardData | null>(null)
  const [pending, setPending] = useState<Hire[]>([])

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError(null)
      setNoProfile(false)
      const { from, to, start, end } = dateRange(range)
      try {
        const remote = await fetchMyServicesDashboard(from, to)
        let data = remote
        let hires: Hire[]
        if (remote === null) {
          const profile = await fetchMyProfessionalProfile()
          if (!profile) {
            if (active) { setNoProfile(true); setDashboard(null); setPending([]) }
            return
          }
          const [allHires, trust] = await Promise.all([fetchAllIncomingHires(), fetchProfessionalTrust(profile.id)])
          hires = allHires
          data = calculateDashboard(allHires, start, end, trust)
        } else {
          hires = await fetchAllIncomingHires()
        }
        if (!active) return
        setDashboard(data)
        setPending(hires.filter((hire) => hire.status === "PENDING").sort((a, b) => (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0)).slice(0, 5))
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "No se pudo cargar el dashboard de servicios.")
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [range, retry])

  const retryLoad = useCallback(() => setRetry((value) => value + 1), [])
  const hasHires = (dashboard?.totalHires ?? 0) > 0
  const maxStatus = dashboard ? Math.max(1, ...statuses.map(({ key }) => dashboard.hiresByStatus[key] ?? 0)) : 1

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard de servicios</h1>
          <p className="mt-1 text-sm text-muted-foreground">Así van tus solicitudes, trabajos e ingresos.</p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Rango de fechas">
          {ranges.map((days) => (
            <Button key={days} type="button" size="sm" variant={range === days ? "default" : "outline"} aria-pressed={range === days} onClick={() => setRange(days)}>
              Últimos {days} días
            </Button>
          ))}
        </div>
      </div>

      {error ? (
        <Card className="border-border bg-card/60"><CardContent className="space-y-3 text-sm">
          <p role="alert">{error}</p>
          <Button type="button" onClick={retryLoad}>Reintentar</Button>
        </CardContent></Card>
      ) : noProfile ? (
        <Card className="border-border bg-card/60"><CardContent className="space-y-3 text-sm">
          <p className="text-lg font-semibold">Aún no tienes perfil de servicios</p>
          <p className="text-muted-foreground">Crea tu perfil para empezar a recibir solicitudes.</p>
          <Button asChild><Link href="/perfil-profesional">Crear perfil profesional</Link></Button>
        </CardContent></Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard title="Ingresos" value={formatCurrency(dashboard?.revenue ?? 0)} icon={ReceiptText} loading={loading} trend={dashboard?.series.map((point) => point.revenue)} />
            <StatCard title="Trabajos completados" value={count(dashboard?.completedJobs)} icon={CircleCheck} loading={loading} />
            <StatCard title="Solicitudes" value={count(dashboard?.totalHires)} icon={BriefcaseBusiness} loading={loading} />
            <StatCard title="Ticket promedio" value={dashboard?.averageTicket == null ? "—" : formatCurrency(dashboard.averageTicket)} icon={Activity} loading={loading} />
            <StatCard title="Calificación" value={dashboard?.ratingAverage == null ? "—" : `★ ${dashboard.ratingAverage.toLocaleString("es-CO", { maximumFractionDigits: 1 })}`} caption={`${count(dashboard?.ratingCount)} reseñas`} icon={Star} loading={loading} />
            <StatCard title="Puntaje de confianza" value={dashboard?.trustScore == null ? "—" : `${Math.round(dashboard.trustScore)} / 100`} icon={ShieldCheck} loading={loading} />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card className="min-w-0 border-border bg-card/60">
              <CardHeader><CardTitle>Solicitudes y completadas por día</CardTitle></CardHeader>
              <CardContent>
                {loading ? <div className="h-64 animate-pulse rounded-xl bg-muted" /> : hasHires ? (
                  <div className="h-64 w-full" role="img" aria-label="Gráfica diaria de solicitudes y trabajos completados">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <LineChart data={dashboard?.series ?? []} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} minTickGap={24} />
                        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                        <Tooltip labelFormatter={(label) => fullDate(label)} contentStyle={{ borderRadius: 12, border: "1px solid var(--border)", background: "var(--card)", color: "var(--foreground)" }} />
                        <Line type="monotone" dataKey="hires" name="Solicitudes" stroke="var(--primary)" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
                        <Line type="monotone" dataKey="completed" name="Completadas" stroke="var(--muted-foreground)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : <p className="flex h-64 items-center justify-center text-center text-sm text-muted-foreground">Aún no hay solicitudes en este periodo.</p>}
              </CardContent>
            </Card>

            <Card className="min-w-0 border-border bg-card/60">
              <CardHeader><CardTitle>Estado de las solicitudes</CardTitle></CardHeader>
              <CardContent className="space-y-5">
                {loading ? <div className="h-44 animate-pulse rounded-xl bg-muted" /> : (
                  <>
                    <div className="space-y-3">
                      {statuses.map(({ key, label }) => {
                        const value = dashboard?.hiresByStatus[key] ?? 0
                        return <div key={key} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-3 text-sm sm:grid-cols-[8rem_1fr_2rem]">
                          <span>{label}</span><div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${value / maxStatus * 100}%` }} /></div><span className="text-right tabular-nums">{count(value)}</span>
                        </div>
                      })}
                    </div>
                    <div className="grid grid-cols-1 gap-3 border-t border-border pt-4 text-sm sm:grid-cols-2">
                      <div><p className="text-muted-foreground">Tasa de aceptación</p><p className="text-xl font-semibold tabular-nums">{rate(dashboard?.acceptanceRate ?? null)}</p></div>
                      <div><p className="text-muted-foreground">Tasa de finalización</p><p className="text-xl font-semibold tabular-nums">{rate(dashboard?.completionRate ?? null)}</p></div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card className="min-w-0 border-border bg-card/60">
              <CardHeader><CardTitle>Servicios más pedidos</CardTitle></CardHeader>
              <CardContent>
                {loading ? <div className="h-40 animate-pulse rounded-xl bg-muted" /> : dashboard?.topServices.length ? (
                  <div className="overflow-x-auto"><table className="w-full min-w-[440px] text-sm">
                    <thead><tr className="border-b border-border text-left text-muted-foreground"><th scope="col" className="pb-3 font-medium">Servicio</th><th scope="col" className="pb-3 text-right font-medium">Solicitudes</th><th scope="col" className="pb-3 text-right font-medium">Completadas</th><th scope="col" className="pb-3 text-right font-medium">Ingresos</th></tr></thead>
                    <tbody>{dashboard.topServices.map((service) => <tr key={`${service.serviceId ?? "general"}-${service.title}`} className="border-b border-border/50 last:border-0"><td className="py-3 pr-3 font-medium">{service.title}</td><td className="py-3 text-right tabular-nums">{count(service.hires)}</td><td className="py-3 text-right tabular-nums">{count(service.completed)}</td><td className="py-3 text-right tabular-nums">{formatCurrency(service.revenue)}</td></tr>)}</tbody>
                  </table></div>
                ) : <p className="text-sm text-muted-foreground">Aún no hay servicios solicitados en este periodo.</p>}
              </CardContent>
            </Card>

            <Card className="min-w-0 border-border bg-card/60">
              <CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle>Por atender</CardTitle><Button asChild variant="link" size="sm"><Link href="/contrataciones-recibidas">Ver todas</Link></Button></CardHeader>
              <CardContent>
                {loading ? <div className="h-40 animate-pulse rounded-xl bg-muted" /> : pending.length ? (
                  <ul className="divide-y divide-border/60">{pending.map((hire) => <li key={hire.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"><div className="min-w-0"><p className="truncate text-sm font-medium">{hire.serviceTitle?.trim() || "Servicio general"}</p><p className="text-xs text-muted-foreground">{hire.clientName || "Cliente"} · {fullDate(hire.createdAt)}</p></div><Clock3 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /></li>)}</ul>
                ) : <p className="text-sm text-muted-foreground">No tienes solicitudes pendientes.</p>}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
