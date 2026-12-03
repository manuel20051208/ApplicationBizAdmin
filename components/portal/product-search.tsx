"use client"

import { useEffect, useId, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { ImageIcon, Loader2, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { formatCurrency } from "@/lib/format"
import {
  SEARCH_MAX_QUERY,
  SEARCH_MIN_QUERY,
  productSearchHref,
  searchProducts,
  type ProductSearchResult,
} from "@/lib/services/searchService"

const DEBOUNCE_MS = 300
const RESULT_LIMIT = 8

/**
 * Barra de búsqueda del portal. Mientras escribes:
 * - sigue filtrando la grilla de /portal (evento "portal-store-search", como antes);
 * - y desde 2 letras pregunta al buscador del backend (GET /api/search/products), que tolera
 *   errores de tipeo y junta productos nuevos y de segunda mano de todas las tiendas, y los
 *   muestra en una lista debajo (combobox: flechas, Enter y Escape).
 */
export function ProductSearch({ className }: { className?: string }) {
  const router = useRouter()
  const listId = useId()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<ProductSearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  const trimmed = query.trim()
  const canSearch = trimmed.length >= SEARCH_MIN_QUERY

  useEffect(() => {
    if (!canSearch) {
      setResults([])
      setLoading(false)
      setError(null)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    const timer = window.setTimeout(() => {
      searchProducts(trimmed, { limit: RESULT_LIMIT, signal: controller.signal })
        .then((data) => {
          setResults(data.results)
          setError(null)
          setActiveIndex(-1)
        })
        .catch((err) => {
          if ((err as Error)?.name === "AbortError") return
          setResults([])
          setError(err instanceof Error ? err.message : "No se pudo buscar.")
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [trimmed, canSearch])

  // Cerrar al hacer clic fuera.
  useEffect(() => {
    if (!open) return
    const handlePointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener("pointerdown", handlePointer)
    return () => document.removeEventListener("pointerdown", handlePointer)
  }, [open])

  const handleChange = (value: string) => {
    setQuery(value)
    setOpen(true)
    window.dispatchEvent(new CustomEvent("portal-store-search", { detail: value }))
  }

  const goTo = (result: ProductSearchResult) => {
    setOpen(false)
    router.push(productSearchHref(result))
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setOpen(false)
      return
    }
    if (!open || results.length === 0) return
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActiveIndex((i) => (i + 1) % results.length)
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setActiveIndex((i) => (i <= 0 ? results.length - 1 : i - 1))
    } else if (event.key === "Enter" && activeIndex >= 0) {
      event.preventDefault()
      goTo(results[activeIndex])
    }
  }

  const showPanel = open && canSearch
  const optionId = (index: number) => `${listId}-opt-${index}`

  return (
    <div ref={rootRef} className={`relative ${className ?? ""}`}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={query}
        onChange={(event) => handleChange(event.target.value)}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        maxLength={SEARCH_MAX_QUERY}
        placeholder="Buscar productos..."
        aria-label="Buscar productos"
        role="combobox"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showPanel && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        className="h-8 rounded-lg border-border bg-background/70 pl-8 pr-7 text-xs"
      />
      {loading && <Loader2 className="absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden="true" />}

      {showPanel && (
        <div className="absolute left-0 top-full z-50 mt-2 w-[min(26rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl">
          <div className="flex items-center justify-between border-b border-border/70 px-3 py-2 text-[11px] text-muted-foreground">
            <span>En todas las tiendas</span>
            {!loading && !error && <span>{results.length === 0 ? "Sin resultados" : `${results.length} resultado${results.length === 1 ? "" : "s"}`}</span>}
          </div>

          {error ? (
            <p role="alert" className="px-3 py-4 text-sm text-destructive">{error}</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">
              {loading ? "Buscando…" : `No encontramos "${trimmed}". Prueba con otra palabra.`}
            </p>
          ) : (
            <ul id={listId} role="listbox" aria-label="Resultados de búsqueda" className="max-h-[60vh] overflow-y-auto py-1">
              {results.map((result, index) => (
                <li
                  key={`${result.productType}-${result.productId}`}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === activeIndex}
                  onPointerEnter={() => setActiveIndex(index)}
                  onClick={() => goTo(result)}
                  className={`flex cursor-pointer items-center gap-3 px-3 py-2 ${index === activeIndex ? "bg-accent text-accent-foreground" : ""}`}
                >
                  <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                    {result.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- las fotos vienen de varios dominios (Cloudinary, picsum en pruebas)
                      <img src={result.imageUrl} alt="" loading="lazy" className="size-full object-cover" />
                    ) : (
                      <ImageIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{result.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {result.businessName || "Tienda"}
                      {result.category ? ` · ${result.category}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold tabular-nums">{formatCurrency(result.price)}</p>
                    {result.productType === "SECOND_HAND" ? (
                      <p className="text-[11px] text-muted-foreground">Segunda mano</p>
                    ) : result.stock <= 0 ? (
                      <p className="text-[11px] text-destructive">Agotado</p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
