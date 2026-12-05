"use client"

import { useId, type ReactNode } from "react"
import type { LucideIcon } from "lucide-react"
import { Card } from "@/components/ui/card"
import { monotonePath } from "@/components/dashboard/chart-helpers"

interface StatCardProps {
  title: string
  value: string
  /** Línea de contexto bajo el número (texto o un <Delta />). */
  caption?: ReactNode
  icon: LucideIcon
  loading?: boolean
  /** Serie para la mini curva del fondo (p. ej. ingresos por mes). Sin serie no se dibuja nada. */
  trend?: number[]
}

const SPARK_W = 100
const SPARK_H = 40

/** Mini curva a la derecha del número. Decorativa: el número y la gráfica grande ya dicen el dato. */
function Sparkline({ values }: { values: number[] }) {
  const id = `spark-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const max = Math.max(...values)
  if (values.length < 2 || max <= 0) return null
  const points = values.map((v, i) => ({
    x: (i / (values.length - 1)) * SPARK_W,
    y: 4 + (SPARK_H - 6) * (1 - v / max),
  }))
  const line = monotonePath(points)
  return (
    <svg
      viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none h-14 w-28 shrink-0 overflow-visible sm:w-32 [mask-image:linear-gradient(to_right,transparent,black_30%)]"
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.22" />
          <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${SPARK_W},${SPARK_H} L0,${SPARK_H} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke="var(--primary)" strokeWidth={1.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round" pathLength={1} className="pulse-line" />
    </svg>
  )
}

export function StatCard({ title, value, caption, icon: Icon, loading, trend }: StatCardProps) {
  return (
    <Card className="h-full min-h-[112px] justify-between gap-2 overflow-hidden border-border bg-card/60 px-4 py-4 sm:min-h-[148px] sm:gap-3 sm:px-5 sm:py-5">
      <p className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground sm:text-sm">
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{title}</span>
      </p>
      {loading ? (
        <div className="space-y-2">
          <div className="h-9 w-32 animate-pulse rounded-md bg-muted/60" />
          <div className="h-4 w-40 animate-pulse rounded-md bg-muted/40" />
        </div>
      ) : (
        <div>
          <div className="flex items-end justify-between gap-3">
            <p className="min-w-0 truncate text-2xl font-semibold tracking-tight tabular-nums text-foreground sm:text-[2rem]">{value}</p>
            {trend && <Sparkline values={trend} />}
          </div>
          {caption && <div className="mt-1 text-xs text-muted-foreground sm:text-sm">{caption}</div>}
        </div>
      )}
    </Card>
  )
}
