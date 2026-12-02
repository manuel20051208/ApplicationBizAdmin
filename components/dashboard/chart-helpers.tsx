"use client"

import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react"

/** Piezas compartidas por las gráficas del dashboard (revenue-chart, stat-card). */

const SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
const FULL = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]

export const compactCop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", notation: "compact", maximumFractionDigits: 1 })
export const percent = new Intl.NumberFormat("es-CO", { style: "percent", maximumFractionDigits: 0 })

/** "Ene" → "Enero", "Ene 25" → "Enero 2025". */
export function fullMonth(label: string) {
  const [name, year] = label.split(" ")
  const index = SHORT.indexOf(name.slice(0, 3).toLowerCase())
  const month = index >= 0 ? FULL[index] : label
  return year ? `${month} 20${year}` : month
}

/** Curva monótona (Fritsch–Carlson): suave pero nunca inventa picos o valles entre dos meses. */
export function monotonePath(points: { x: number; y: number }[]) {
  const n = points.length
  if (n === 0) return ""
  if (n === 1) return `M${points[0].x},${points[0].y}`
  const dx: number[] = []
  const slope: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1].x - points[i].x)
    slope.push((points[i + 1].y - points[i].y) / dx[i])
  }
  const tangent: number[] = [slope[0]]
  for (let i = 1; i < n - 1; i++) {
    tangent.push(slope[i - 1] * slope[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / slope[i - 1] + (dx[i] + 2 * dx[i - 1]) / slope[i]))
  }
  tangent.push(slope[n - 2])
  let d = `M${points[0].x},${points[0].y}`
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3
    d += ` C${points[i].x + h},${points[i].y + tangent[i] * h} ${points[i + 1].x - h},${points[i + 1].y - tangent[i + 1] * h} ${points[i + 1].x},${points[i + 1].y}`
  }
  return d
}

export function Delta({ current, previous, previousLabel }: { current: number; previous: number | null; previousLabel: string | null }) {
  if (previous === null || previousLabel === null) {
    return <span className="text-sm text-muted-foreground">Primer mes del periodo</span>
  }
  if (previous === 0) {
    return (
      <span className="text-sm text-muted-foreground">
        {current > 0 ? `${previousLabel} no tuvo ventas` : `Sin ventas, igual que ${previousLabel.toLowerCase()}`}
      </span>
    )
  }
  const change = (current - previous) / previous
  const flat = Math.abs(change) < 0.005
  const up = change > 0
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
      <span
        className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums ${
          flat
            ? "bg-muted text-muted-foreground"
            : up
              ? "bg-primary/15 text-primary"
              : "bg-muted text-foreground"
        }`}
      >
        <Icon className="size-3.5" aria-hidden="true" />
        {flat ? "Igual" : `${up ? "Subió" : "Bajó"} ${percent.format(Math.abs(change))}`}
      </span>
      <span className="text-muted-foreground">vs {previousLabel.toLowerCase()}</span>
    </span>
  )
}

