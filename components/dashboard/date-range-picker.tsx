"use client"

import { useMemo, useState } from "react"
import { CalendarRange, ChevronLeft, ChevronRight, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

/** Rango en "yyyy-MM-dd" (ambos días incluidos). */
export interface IsoDateRange {
  from: string
  to: string
}

const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"]
const WEEKDAY_NAMES = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]

const pad = (n: number) => String(n).padStart(2, "0")
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const fromIso = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d)
}
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
/** "2026-11-10" → "10 nov 2026" (o "10 nov" sin año). */
const shortDate = (iso: string, withYear = true) => {
  const [y, m, d] = iso.split("-").map(Number)
  return `${d} ${MONTHS_SHORT[m - 1]}${withYear ? ` ${y}` : ""}`
}

/** "5 mar – 20 jun 2026" (o con los dos años si son distintos). */
export function formatIsoRange({ from, to }: IsoDateRange) {
  const sameYear = from.slice(0, 4) === to.slice(0, 4)
  return `${shortDate(from, !sameYear)} – ${shortDate(to)}`
}

function presets(today: Date): { label: string; range: IsoDateRange }[] {
  const t = toIso(today)
  const daysAgo = (n: number) => toIso(new Date(today.getFullYear(), today.getMonth(), today.getDate() - n))
  const y = today.getFullYear()
  const m = today.getMonth()
  return [
    { label: "Últimos 7 días", range: { from: daysAgo(6), to: t } },
    { label: "Últimos 30 días", range: { from: daysAgo(29), to: t } },
    { label: "Este mes", range: { from: toIso(new Date(y, m, 1)), to: t } },
    { label: "Mes anterior", range: { from: toIso(new Date(y, m - 1, 1)), to: toIso(new Date(y, m, 0)) } },
    { label: "Últimos 3 meses", range: { from: toIso(new Date(y, m - 2, 1)), to: t } },
    { label: "Año anterior", range: { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` } },
  ]
}

/** Días de la cuadrícula (6 semanas, empieza en lunes) del mes visible. */
function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1)
  const offset = (first.getDay() + 6) % 7 // lunes = 0
  return Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - offset + i))
}

/**
 * Selector de periodo del dashboard: calendario propio (sin el input date nativo) con atajos.
 * Primer clic = día inicial, segundo clic = día final (se aplica y se cierra). Sin días futuros.
 * `value` null = sin periodo (el backend usa sus valores por defecto).
 */
export function DateRangePicker({
  value,
  onChange,
  placeholder = "Año en curso",
}: {
  value: IsoDateRange | null
  onChange: (range: IsoDateRange | null) => void
  placeholder?: string
}) {
  const today = useMemo(() => new Date(), [])
  const todayIso = toIso(today)
  const [open, setOpen] = useState(false)
  const [start, setStart] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [view, setView] = useState(() => ({ year: today.getFullYear(), month: today.getMonth() }))

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) {
      setStart(null)
      setHovered(null)
      const anchor = value ? fromIso(value.to) : today
      setView({ year: anchor.getFullYear(), month: anchor.getMonth() })
    }
  }

  const apply = (range: IsoDateRange) => {
    onChange(range)
    setOpen(false)
  }

  const handleDayClick = (iso: string) => {
    if (iso > todayIso) return
    if (!start) {
      setStart(iso)
      return
    }
    apply(iso < start ? { from: iso, to: start } : { from: start, to: iso })
  }

  const moveMonth = (delta: number) =>
    setView(({ year, month }) => {
      const d = new Date(year, month + delta, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })

  const isLastMonth = view.year === today.getFullYear() && view.month === today.getMonth()

  // Rango que se pinta: el que se está eligiendo (inicio + hover) o el aplicado.
  const shown: IsoDateRange | null = start
    ? hovered && hovered !== start
      ? hovered < start ? { from: hovered, to: start } : { from: start, to: hovered }
      : { from: start, to: start }
    : value

  return (
    <div className="flex items-center gap-1">
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn(
              "h-9 gap-2 bg-card/60 px-3 text-xs font-medium backdrop-blur-md",
              !value && "text-muted-foreground"
            )}
          >
            <CalendarRange className="size-4 text-primary" />
            {value ? formatIsoRange(value) : placeholder}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
          <div className="flex flex-col sm:flex-row">
            {/* Atajos */}
            <div className="flex gap-1 overflow-x-auto border-b border-border p-2 sm:w-40 sm:flex-col sm:overflow-visible sm:border-b-0 sm:border-r">
              {presets(today).map((preset) => {
                const active = value?.from === preset.range.from && value?.to === preset.range.to
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => apply(preset.range)}
                    className={cn(
                      "shrink-0 rounded-lg px-3 py-1.5 text-left text-xs font-medium transition-colors",
                      active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>

            {/* Calendario */}
            <div className="p-3">
              <div className="mb-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => moveMonth(-1)}
                  className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label="Mes anterior"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <p className="text-sm font-semibold text-foreground">
                  {MONTHS[view.month]} {view.year}
                </p>
                <button
                  type="button"
                  onClick={() => moveMonth(1)}
                  disabled={isLastMonth}
                  className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
                  aria-label="Mes siguiente"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 text-center">
                {WEEKDAYS.map((day, i) => (
                  <abbr key={i} title={WEEKDAY_NAMES[i]} className="pb-1 text-[10px] font-semibold uppercase text-muted-foreground no-underline">
                    {day}
                  </abbr>
                ))}
                {monthGrid(view.year, view.month).map((date) => {
                  const iso = toIso(date)
                  const outside = date.getMonth() !== view.month
                  const future = iso > todayIso
                  const inRange = shown != null && iso >= shown.from && iso <= shown.to
                  const isStart = shown?.from === iso
                  const isEnd = shown?.to === iso
                  const edge = isStart || isEnd
                  return (
                    <div key={iso} className="p-0.5">
                      <button
                        type="button"
                        disabled={future}
                        aria-label={date.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                        aria-pressed={edge}
                        aria-current={iso === todayIso ? "date" : undefined}
                        onClick={() => handleDayClick(iso)}
                        onMouseEnter={() => start && setHovered(iso)}
                        className={cn(
                          "mx-auto flex size-8 items-center justify-center rounded-lg text-xs transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary",
                          outside ? "text-muted-foreground/50" : "text-foreground",
                          inRange && !edge && "bg-primary/15 text-foreground",
                          !edge && !inRange && !future && "hover:bg-muted",
                          iso === todayIso && !edge && "font-bold text-primary",
                          edge && "bg-primary font-semibold text-primary-foreground shadow-sm",
                          future && "cursor-not-allowed opacity-30"
                        )}
                      >
                        {date.getDate()}
                      </button>
                    </div>
                  )
                })}
              </div>

              <p aria-live="polite" className="mt-2 text-center text-[11px] text-muted-foreground">
                {start ? `Desde ${shortDate(start)}: elige el día final` : "Elige el día inicial"}
              </p>
            </div>
          </div>
        </PopoverContent>
      </Popover>

      {value && (
        <Button
          variant="ghost"
          size="icon"
          className="size-9 text-muted-foreground hover:text-foreground"
          onClick={() => onChange(null)}
          aria-label="Quitar periodo"
        >
          <X className="size-4" />
        </Button>
      )}
    </div>
  )
}
