"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowUpDown, Check, ChevronLeft, ChevronRight, Loader2, MapPin, X } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"

export type CatalogPublicationType = "all" | "new" | "used" | "service"

const TYPES: Array<{ id: CatalogPublicationType; label: string }> = [
  { id: "all", label: "Todo" },
  { id: "new", label: "Nuevo" },
  { id: "used", label: "Segunda mano" },
  { id: "service", label: "Servicios" },
]

export const SORT_OPTIONS = [
  { id: "featured", label: "Recomendados" },
  { id: "price-low", label: "Precio: menor a mayor" },
  { id: "price-high", label: "Precio: mayor a menor" },
  { id: "name", label: "Nombre (A–Z)" },
] as const

interface CatalogFiltersProps {
  categories: Array<{ id: string; label: string; count: number }>
  selectedCategory: string
  onCategoryChange: (id: string) => void
  publicationType: CatalogPublicationType
  onPublicationTypeChange: (id: CatalogPublicationType) => void
  sortBy: string
  onSortChange: (id: string) => void
  onlyAvailable: boolean
  onOnlyAvailableChange: (value: boolean) => void
  nearbyActive: boolean
  locating: boolean
  onNearbyToggle: () => void
  resultCount: number
  sellerName?: string | null
  onClearSeller: () => void
}

/**
 * Categorías y filtros del catálogo (/portal), todo a la vista y sin menú desplegable:
 * 1) tipo de publicación (control segmentado) + orden, "Solo disponibles" y "Cerca de mí";
 * 2) categorías con su cantidad, en una fila que se desplaza con flechas (sin barra fea);
 * 3) cuántos productos hay y los filtros activos, cada uno con su ✕, más "Limpiar todo".
 */
export function CatalogFilters(props: CatalogFiltersProps) {
  const {
    categories, selectedCategory, onCategoryChange, publicationType, onPublicationTypeChange,
    sortBy, onSortChange, onlyAvailable, onOnlyAvailableChange, nearbyActive, locating, onNearbyToggle,
    resultCount, sellerName, onClearSeller,
  } = props

  const active: Array<{ key: string; label: string; clear: () => void }> = []
  if (publicationType !== "all") active.push({ key: "type", label: TYPES.find((t) => t.id === publicationType)?.label ?? "", clear: () => onPublicationTypeChange("all") })
  if (selectedCategory !== "all") active.push({ key: "cat", label: categories.find((c) => c.id === selectedCategory)?.label ?? selectedCategory, clear: () => onCategoryChange("all") })
  if (onlyAvailable) active.push({ key: "avail", label: "Solo disponibles", clear: () => onOnlyAvailableChange(false) })
  if (nearbyActive) active.push({ key: "near", label: "Cerca de mí", clear: onNearbyToggle })
  if (sellerName) active.push({ key: "seller", label: `Tienda: ${sellerName}`, clear: onClearSeller })
  if (sortBy !== "featured") active.push({ key: "sort", label: SORT_OPTIONS.find((o) => o.id === sortBy)?.label ?? "", clear: () => onSortChange("featured") })

  const clearAll = () => active.forEach((filter) => filter.clear())

  return (
    <div className="mb-5 space-y-3">
      {/* 1) Tipo + controles */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="radiogroup" aria-label="Tipo de publicación" className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-muted/40 p-1 [scrollbar-width:none]">
          {TYPES.map((type) => {
            const isActive = publicationType === type.id
            return (
              <button
                key={type.id}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => onPublicationTypeChange(type.id)}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-sm whitespace-nowrap transition-all",
                  isActive ? "bg-background font-medium text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {type.label}
              </button>
            )
          })}
        </div>

        {/* En el celular: una sola fila deslizable en vez de 2–3 renglones de chips */}
        <div className="flex items-center gap-2 *:shrink-0 max-sm:-mx-3 max-sm:w-[calc(100%+1.5rem)] max-sm:overflow-x-auto max-sm:px-3 max-sm:py-0.5 max-sm:[scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden">
          <Select value={sortBy} onValueChange={onSortChange}>
            <SelectTrigger aria-label="Ordenar por" className="h-9 gap-2 rounded-full border-border bg-card px-3.5 text-sm">
              <ArrowUpDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {SORT_OPTIONS.map((option) => (
                <SelectItem key={option.id} value={option.id}>{option.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <ToggleChip pressed={onlyAvailable} onClick={() => onOnlyAvailableChange(!onlyAvailable)}>
            {onlyAvailable && <Check className="size-3.5" aria-hidden="true" />}
            Solo disponibles
          </ToggleChip>

          <ToggleChip pressed={nearbyActive} onClick={onNearbyToggle} disabled={locating}>
            {locating ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <MapPin className="size-3.5" aria-hidden="true" />}
            {locating ? "Ubicando…" : "Cerca de mí"}
          </ToggleChip>
        </div>
      </div>

      {/* 2) Categorías */}
      <CategoryScroller categories={categories} selected={selectedCategory} onSelect={onCategoryChange} />

      {/* 3) Resultado y filtros activos */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <p className="mr-1 text-muted-foreground" aria-live="polite">
          <span className="font-semibold text-foreground tabular-nums">{resultCount}</span> {resultCount === 1 ? "producto" : "productos"}
        </p>
        {active.map((filter) => (
          <button
            key={filter.key}
            type="button"
            onClick={filter.clear}
            className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 py-1 pl-3 pr-2 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
          >
            {filter.label}
            <X className="size-3.5" aria-hidden="true" />
            <span className="sr-only">Quitar filtro</span>
          </button>
        ))}
        {active.length > 1 && (
          <button type="button" onClick={clearAll} className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
            Limpiar todo
          </button>
        )}
      </div>
    </div>
  )
}

function ToggleChip({ pressed, className, ...props }: React.ComponentProps<"button"> & { pressed: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors disabled:opacity-60",
        pressed ? "border-primary/40 bg-primary/10 font-medium text-primary" : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
        className,
      )}
      {...props}
    />
  )
}

/** Fila de categorías desplazable: sin barra de scroll, con desvanecido y flechas en los bordes. */
function CategoryScroller({ categories, selected, onSelect }: { categories: CatalogFiltersProps["categories"]; selected: string; onSelect: (id: string) => void }) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  const updateEdges = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 })
  }, [])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    updateEdges()
    const observer = new ResizeObserver(updateEdges)
    observer.observe(el)
    return () => observer.disconnect()
  }, [updateEdges, categories.length])

  // Mantener visible la categoría elegida.
  useEffect(() => {
    scrollerRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" })
  }, [selected])

  const scrollBy = (direction: 1 | -1) => {
    const el = scrollerRef.current
    if (el) el.scrollBy({ left: direction * el.clientWidth * 0.7, behavior: "smooth" })
  }

  const mask = edges.left && edges.right
    ? "[mask-image:linear-gradient(to_right,transparent,black_3rem,black_calc(100%-3rem),transparent)]"
    : edges.right
      ? "[mask-image:linear-gradient(to_right,black_calc(100%-3rem),transparent)]"
      : edges.left
        ? "[mask-image:linear-gradient(to_right,transparent,black_3rem)]"
        : ""

  return (
    <div className="relative">
      <div
        ref={scrollerRef}
        onScroll={updateEdges}
        role="group"
        aria-label="Categorías"
        className={cn("flex gap-2 overflow-x-auto scroll-smooth py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", mask)}
      >
        {categories.map((cat) => {
          const isActive = selected === cat.id
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelect(cat.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors",
                isActive ? "border-foreground bg-foreground font-medium text-background" : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
              )}
            >
              {cat.label}
              <span className={cn("text-xs tabular-nums", isActive ? "text-background/70" : "text-muted-foreground/70")}>{cat.count}</span>
            </button>
          )
        })}
      </div>
      {edges.left && (
        <button
          type="button"
          aria-label="Ver categorías anteriores"
          onClick={() => scrollBy(-1)}
          className="absolute left-0 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md transition-colors hover:bg-muted sm:flex"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
      )}
      {edges.right && (
        <button
          type="button"
          aria-label="Ver más categorías"
          onClick={() => scrollBy(1)}
          className="absolute right-0 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md transition-colors hover:bg-muted sm:flex"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
