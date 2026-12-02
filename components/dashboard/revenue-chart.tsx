"use client"

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { compactCop, Delta, fullMonth, monotonePath } from "@/components/dashboard/chart-helpers"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatCurrency } from "@/lib/format"
import type { RevenueDataPoint } from "@/lib/services/adminService"

/**
 * "Pulso de ingresos": en vez de un tooltip flotante, el número grande de arriba ES la lectura.
 * Pasas el mouse (o el dedo, o las flechas del teclado) por la curva y el encabezado cambia al mes
 * que tocas, con su diferencia contra el mes anterior. Una sola serie, color de la tienda (--primary).
 */

const CHART_HEIGHT = 190
const PAD_TOP = 22
const PAD_BOTTOM = 6
const PAD_X = 14

export function RevenueChart({ data, loading }: { data: RevenueDataPoint[]; loading?: boolean }) {
  const gradientId = `pulse-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const plotRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [active, setActive] = useState<number | null>(null)
  const [announcement, setAnnouncement] = useState("")

  useEffect(() => {
    const element = plotRef.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [data.length])

  const stats = useMemo(() => {
    const values = data.map((d) => d.ingresos)
    const total = values.reduce((sum, v) => sum + v, 0)
    const max = Math.max(0, ...values)
    const bestIndex = max > 0 ? values.indexOf(max) : -1
    return { total, max, bestIndex, average: data.length ? total / data.length : 0 }
  }, [data])

  // Sin interacción, el encabezado muestra el último mes (el que está corriendo).
  const lastIndex = data.length - 1
  const shown = active ?? lastIndex

  const geometry = useMemo(() => {
    if (width === 0 || data.length === 0) return null
    const top = stats.max > 0 ? stats.max * 1.08 : 1
    const innerH = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM
    const step = data.length > 1 ? (width - PAD_X * 2) / (data.length - 1) : 0
    const points = data.map((d, i) => ({
      x: data.length > 1 ? PAD_X + i * step : width / 2,
      y: PAD_TOP + innerH - (d.ingresos / top) * innerH,
    }))
    const line = monotonePath(points)
    const baseY = CHART_HEIGHT - PAD_BOTTOM
    const area = points.length > 1 ? `${line} L${points[points.length - 1].x},${baseY} L${points[0].x},${baseY} Z` : ""
    const averageY = PAD_TOP + innerH - (stats.average / top) * innerH
    return { points, line, area, baseY, averageY }
  }, [width, data, stats])

  function pick(clientX: number) {
    if (!geometry || !plotRef.current) return
    const x = clientX - plotRef.current.getBoundingClientRect().left
    let nearest = 0
    for (let i = 1; i < geometry.points.length; i++) {
      if (Math.abs(geometry.points[i].x - x) < Math.abs(geometry.points[nearest].x - x)) nearest = i
    }
    setActive(nearest)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (data.length === 0) return
    let next = shown
    if (event.key === "ArrowRight") next = Math.min(lastIndex, shown + 1)
    else if (event.key === "ArrowLeft") next = Math.max(0, shown - 1)
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = lastIndex
    else return
    event.preventDefault()
    setActive(next)
    setAnnouncement(`${fullMonth(data[next].month)}: ${formatCurrency(data[next].ingresos)}`)
  }

  const header = (
    <CardHeader className="px-4 pb-0 sm:px-6">
      <CardTitle className="text-sm font-medium text-muted-foreground">Ingresos por mes</CardTitle>
    </CardHeader>
  )

  // Todo en cero: una línea plana no dice nada, mejor decirlo con palabras.
  if (loading || data.length === 0 || stats.total === 0) {
    return (
      <Card className="h-full min-w-0 overflow-hidden border-border bg-card/60">
        {header}
        <CardContent className="px-4 sm:px-6">
          {loading ? (
            <div className="h-[290px] animate-pulse rounded-2xl bg-muted/40" />
          ) : (
            <div className="flex h-[290px] items-center justify-center text-sm text-muted-foreground">
              <span className="max-w-60 text-center text-pretty">Todavía no hay ingresos en este periodo. Cuando vendas, aquí verás cómo se mueve mes a mes.</span>
            </div>
          )}
        </CardContent>
      </Card>
    )
  }

  const current = data[shown]
  const previous = shown > 0 ? data[shown - 1] : null
  const activePoint = geometry?.points[shown]
  const isBest = shown === stats.bestIndex
  // Etiquetas del eje: con muchos meses en poco espacio, una sí y una no (el activo siempre).
  const labelEvery = width > 0 && data.length > 1 && width / data.length < 34 ? 2 : 1

  return (
    <Card className="h-full min-w-0 gap-4 overflow-hidden border-border bg-card/60">
      {header}
      <CardContent className="flex min-w-0 flex-col gap-4 px-4 sm:px-6">
        {/* La lectura: cambia con el mes que se toca. */}
        <div className="min-h-[4.5rem]">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            {fullMonth(current.month)}
            {active === null && shown === lastIndex && <span className="text-xs">· mes actual</span>}
            {isBest && (
              <span className="rounded-full border border-border px-1.5 py-px text-[11px] font-medium text-foreground">
                Mejor mes
              </span>
            )}
          </p>
          <p className="text-3xl font-semibold tracking-tight tabular-nums text-foreground sm:text-4xl">
            {formatCurrency(current.ingresos)}
          </p>
          <div className="mt-1">
            <Delta current={current.ingresos} previous={previous?.ingresos ?? null} previousLabel={previous ? fullMonth(previous.month) : null} />
          </div>
        </div>

        <div
          ref={plotRef}
          role="group"
          tabIndex={0}
          aria-roledescription="gráfica"
          aria-label={`Ingresos por mes. Usa las flechas para recorrer los ${data.length} meses.`}
          className="relative touch-pan-y rounded-xl outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          style={{ height: CHART_HEIGHT }}
          onPointerMove={(e: PointerEvent<HTMLDivElement>) => pick(e.clientX)}
          onPointerDown={(e: PointerEvent<HTMLDivElement>) => pick(e.clientX)}
          onPointerLeave={(e: PointerEvent<HTMLDivElement>) => { if (e.pointerType === "mouse") setActive(null) }}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
        >
          {geometry && (
            <svg width={width} height={CHART_HEIGHT} className="block overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.32" />
                  <stop offset="70%" stopColor="var(--primary)" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
                </linearGradient>
                <filter id={`${gradientId}-glow`} x="-10%" y="-50%" width="120%" height="200%">
                  <feGaussianBlur stdDeviation="4" />
                </filter>
              </defs>

              {/* Línea base y promedio: lo único "de ejes" que queda, bien suave. */}
              <line x1={0} x2={width} y1={geometry.baseY} y2={geometry.baseY} stroke="var(--border)" />
              {stats.average > 0 && (
                <g>
                  <line x1={0} x2={width} y1={geometry.averageY} y2={geometry.averageY} stroke="var(--muted-foreground)" strokeOpacity={0.45} strokeDasharray="2 5" strokeLinecap="round" />
                  <text
                    x={width}
                    y={geometry.averageY - 6}
                    textAnchor="end"
                    stroke="var(--card)"
                    strokeWidth={4}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    className="fill-muted-foreground text-[10px]"
                  >
                    Promedio {compactCop.format(stats.average)}
                  </text>
                </g>
              )}

              {geometry.area && <path d={geometry.area} fill={`url(#${gradientId})`} className="motion-safe:animate-[pulse-fade_700ms_ease-out_both]" />}
              {/* Brillo suave debajo de la línea (el "pulso"). */}
              <path d={geometry.line} fill="none" stroke="var(--primary)" strokeWidth={8} strokeOpacity={0.18} strokeLinecap="round" strokeLinejoin="round" filter={`url(#${gradientId}-glow)`} className="motion-safe:animate-[pulse-fade_900ms_ease-out_both]" />
              <path
                d={geometry.line}
                fill="none"
                stroke="var(--primary)"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                className="pulse-line"
              />

              {/* Mes activo: guía vertical + punto con aro del color de la tarjeta. */}
              {activePoint && (
                <g className="transition-transform duration-150 ease-out motion-reduce:transition-none" style={{ transform: `translateX(${activePoint.x}px)` }}>
                  <line x1={0} x2={0} y1={activePoint.y} y2={geometry.baseY} stroke="var(--primary)" strokeOpacity={0.35} strokeDasharray="3 3" />
                </g>
              )}
              {activePoint && (
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r={5}
                  fill="var(--primary)"
                  stroke="var(--card)"
                  strokeWidth={2.5}
                  className="transition-[cx,cy] duration-150 ease-out motion-reduce:transition-none"
                />
              )}
              {/* Mejor mes marcado aunque no esté activo. */}
              {stats.bestIndex >= 0 && stats.bestIndex !== shown && (
                <circle cx={geometry.points[stats.bestIndex].x} cy={geometry.points[stats.bestIndex].y} r={3.5} fill="var(--card)" stroke="var(--primary)" strokeWidth={2} />
              )}
            </svg>
          )}
          <p className="sr-only" role="status">{announcement}</p>
        </div>

        {/* Eje de meses: también se puede tocar cada mes. */}
        <div className="relative -mt-2 h-5" aria-hidden="true">
          {geometry?.points.map((point, i) => {
            const isActive = i === shown
            if (!isActive && i % labelEvery !== 0 && i !== lastIndex) return null
            return (
              <button
                key={data[i].month}
                type="button"
                tabIndex={-1}
                onClick={() => setActive(i)}
                className={`absolute top-0 -translate-x-1/2 px-1 text-[11px] capitalize transition-colors ${isActive ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                style={{ left: point.x }}
              >
                {data[i].month}
              </button>
            )
          })}
        </div>

        {/* Resumen del periodo en una línea. */}
        <dl className="grid grid-cols-3 gap-2 border-t border-border/60 pt-3 text-xs">
          <div>
            <dt className="text-muted-foreground">Total del periodo</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-foreground">{compactCop.format(stats.total)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Promedio mensual</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-foreground">{compactCop.format(stats.average)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Mejor mes</dt>
            <dd className="mt-0.5 font-semibold text-foreground">
              {stats.bestIndex >= 0 ? `${fullMonth(data[stats.bestIndex].month)}` : "—"}
            </dd>
          </div>
        </dl>

        <details className="text-xs text-muted-foreground">
          <summary className="w-fit cursor-pointer rounded-sm hover:text-foreground">Ver como tabla</summary>
          <table className="mt-2 w-full tabular-nums">
            <caption className="sr-only">Ingresos por mes</caption>
            <thead>
              <tr className="text-left">
                <th scope="col" className="py-1 font-medium">Mes</th>
                <th scope="col" className="py-1 text-right font-medium">Ingresos</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.month} className="border-t border-border/50">
                  <td className="py-1">{fullMonth(d.month)}</td>
                  <td className="py-1 text-right text-foreground">{formatCurrency(d.ingresos)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </CardContent>
    </Card>
  )
}
