"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ImageIcon, Loader2, Search, Sparkles } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatCurrency } from "@/lib/format"
import { googleMapsDirectionsUrl } from "@/lib/services/storeService"
import { cn } from "@/lib/utils"
import {
  SEARCH_MAX_QUERY,
  SEARCH_MIN_QUERY,
  productSearchHref,
  searchNearby,
  type NearbySearchStore,
  type SearchProductTypeFilter,
} from "@/lib/services/searchService"

const DEBOUNCE_MS = 400

const TYPE_OPTIONS: { value: SearchProductTypeFilter; label: string }[] = [
  { value: "ALL", label: "Todos" },
  { value: "NEW", label: "Nuevos" },
  { value: "SECOND_HAND", label: "Segunda mano" },
]

const kmFormat = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 })

function fmtKm(km: number): string {
  return `${kmFormat.format(km)} km`
}

function matchesLabel(count: number): string {
  return count === 1 ? "1 producto coincide" : `${count} productos coinciden`
}

/**
 * "Buscar un producto cerca": usa la misma ubicación y el mismo radio que "Tiendas cerca de ti"
 * (`GET /api/search/nearby` con `q`, `productType` y `category`). Muestra por tienda cuántos
 * productos coinciden, las categorías y los productos, con enlace a su detalle.
 */
export function NearbyProductSearch({
  latitude,
  longitude,
  radiusKm,
  className,
}: {
  latitude: number
  longitude: number
  radiusKm: number
  className?: string
}) {
  const [query, setQuery] = useState("")
  const [productType, setProductType] = useState<SearchProductTypeFilter>("ALL")
  const [category, setCategory] = useState("")
  const [categories, setCategories] = useState<string[]>([])
  const [stores, setStores] = useState<NearbySearchStore[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retryKey, setRetryKey] = useState(0)

  const trimmed = query.trim()
  const canSearch = trimmed.length >= SEARCH_MIN_QUERY
  const hasFilters = productType !== "ALL" || category !== ""

  useEffect(() => {
    if (!canSearch) {
      setStores([])
      setLoading(false)
      setError(null)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    const timer = window.setTimeout(() => {
      searchNearby({
        q: trimmed,
        lat: latitude,
        lng: longitude,
        radiusKm,
        productType,
        category: category || undefined,
        signal: controller.signal,
      })
        .then((data) => {
          setStores(data)
          // Las categorías vistas alimentan el selector (el backend no expone un listado).
          const found = new Set<string>()
          for (const store of data) {
            for (const name of store.matchedCategories ?? []) found.add(name)
          }
          if (found.size > 0) {
            setCategories((prev) => Array.from(new Set([...prev, ...found])))
          }
        })
        .catch((err) => {
          if ((err as Error)?.name === "AbortError") return
          setStores([])
          setError(err instanceof Error ? err.message : "No se pudo buscar cerca de ti")
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [trimmed, canSearch, latitude, longitude, radiusKm, productType, category, retryKey])

  const clearFilters = () => {
    setProductType("ALL")
    setCategory("")
  }

  return (
    <section
      aria-labelledby="nearby-product-title"
      className={cn("mt-4 rounded-lg border border-border bg-card p-4", className)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="nearby-product-title" className="text-sm font-semibold text-foreground">
          Buscar un producto cerca
        </h3>
        <p className="text-[11px] text-muted-foreground">
          En tiendas a menos de {fmtKm(radiusKm)} de tu ubicación
        </p>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="relative">
          <Label htmlFor="nearby-product-query" className="sr-only">
            Producto que buscas
          </Label>
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            id="nearby-product-query"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={SEARCH_MAX_QUERY}
            placeholder="¿Qué producto buscas? Ej. zapatos, nevera…"
            className="pl-8"
            aria-describedby="nearby-product-help"
          />
          {loading && (
            <Loader2
              className="absolute right-2.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
              aria-hidden
            />
          )}
        </div>

        <div>
          <Label htmlFor="nearby-product-type" className="sr-only">
            Tipo de producto
          </Label>
          <Select
            value={productType}
            onValueChange={(value) => setProductType(value as SearchProductTypeFilter)}
          >
            <SelectTrigger id="nearby-product-type" className="w-full sm:w-36">
              <SelectValue placeholder="Tipo" />
            </SelectTrigger>
            <SelectContent>
              {TYPE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label htmlFor="nearby-product-category" className="sr-only">
            Categoría
          </Label>
          <Select
            value={category || "ALL"}
            onValueChange={(value) => setCategory(value === "ALL" ? "" : value)}
          >
            <SelectTrigger id="nearby-product-category" className="w-full sm:w-44">
              <SelectValue placeholder="Categoría" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todas las categorías</SelectItem>
              {categories.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <p id="nearby-product-help" className="mt-1.5 text-[11px] text-muted-foreground">
        Escribe al menos {SEARCH_MIN_QUERY} letras. Buscamos por nombre, descripción y categoría.
      </p>

      <div className="mt-3" aria-live="polite">
        {!canSearch ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
            {trimmed.length === 0
              ? "Busca productos nuevos o de segunda mano en las tiendas de tu zona."
              : `Escribe al menos ${SEARCH_MIN_QUERY} letras para buscar.`}
          </p>
        ) : error ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-center">
            <p className="text-sm text-foreground">No se pudo buscar cerca de ti.</p>
            <p className="mt-1 break-words text-xs text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => setRetryKey((key) => key + 1)}>
              Reintentar
            </Button>
          </div>
        ) : loading && stores.length === 0 ? (
          <div className="space-y-2">
            {[0, 1].map((item) => (
              <div key={item} className="h-24 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : stores.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-center">
            <p className="text-sm text-muted-foreground">
              No encontramos &quot;{trimmed}&quot; en tiendas a {fmtKm(radiusKm)}.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Prueba con otra palabra o amplía el radio.</p>
            {hasFilters && (
              <Button variant="ghost" size="sm" className="mt-2" onClick={clearFilters}>
                Quitar filtros
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {stores.length} {stores.length === 1 ? "tienda tiene" : "tiendas tienen"} lo que buscas
              </p>
              {hasFilters && (
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={clearFilters}>
                  Quitar filtros
                </Button>
              )}
            </div>

            <ul className="space-y-2">
              {stores.map((store) => {
                const count = store.totalMatches ?? store.matchedProducts.length
                const matchedCategories = store.matchedCategories ?? []
                return (
                  <li key={store.adminId} className="rounded-lg border border-border p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{store.businessName}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {fmtKm(store.distanceKm)}
                          {store.address ? ` · ${store.address}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary" className="font-normal">
                          {matchesLabel(count)}
                        </Badge>
                        <a
                          href={googleMapsDirectionsUrl(store)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-medium text-primary hover:underline"
                        >
                          Cómo llegar
                        </a>
                      </div>
                    </div>

                    {matchedCategories.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {matchedCategories.map((name) => (
                          <button
                            key={name}
                            type="button"
                            aria-pressed={category === name}
                            onClick={() => setCategory((current) => (current === name ? "" : name))}
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              category === name
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    )}

                    {store.matchedProducts.length > 0 ? (
                      <ul className="mt-2 space-y-0.5">
                        {store.matchedProducts.map((product) => {
                          const semantic = product.matchedBy === "SEMANTIC" || product.matchedBy === "BOTH"
                          return (
                            <li key={`${product.productType}-${product.productId}`}>
                              <Link
                                href={productSearchHref(product)}
                                className="flex items-center gap-2 rounded-md px-1.5 py-1.5 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded bg-muted">
                                  {product.imageUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element -- fotos de varios dominios
                                    <img src={product.imageUrl} alt="" loading="lazy" className="size-full object-cover" />
                                  ) : (
                                    <ImageIcon className="size-4 text-muted-foreground" aria-hidden />
                                  )}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-xs font-medium text-foreground">{product.name}</span>
                                  <span className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                                    {product.productType === "SECOND_HAND" ? "Segunda mano" : "Nuevo"}
                                    {product.category ? ` · ${product.category}` : ""}
                                    {semantic && (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-1.5 py-0.5 font-medium text-primary">
                                        <Sparkles className="size-2.5" aria-hidden />
                                        por significado
                                      </span>
                                    )}
                                  </span>
                                </span>
                                <span className="shrink-0 text-xs font-semibold text-foreground tabular-nums">
                                  {formatCurrency(product.price)}
                                </span>
                              </Link>
                            </li>
                          )
                        })}
                      </ul>
                    ) : null}

                    {count > store.matchedProducts.length && (
                      <p className="mt-1 px-1.5 text-[10px] text-muted-foreground">
                        Se muestran {store.matchedProducts.length} de {count} productos que coinciden.
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  )
}
