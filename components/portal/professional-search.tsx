"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { BriefcaseBusiness, Loader2, LocateFixed, MapPin, Phone, Search, Sparkles, Star } from "lucide-react"
import { toast } from "sonner"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Map, MapControls, MapMarker, MarkerContent, MarkerPopup } from "@/components/ui/map"
import { DEFAULT_CENTER, FitRadius, Pin } from "@/components/maps/map-helpers"
import { formatCurrency } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  PRICE_UNIT_LABEL,
  fetchProfessionalStats,
  professionalHref,
  searchNearbyProfessionals,
  type NearbyProfessional,
  type ProfessionalStats,
} from "@/lib/services/professionalService"

const RADIUS_OPTIONS = [5, 10, 25, 50] as const
const RATING_OPTIONS = [0, 3, 4] as const

const kmFormat = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 })
const ratingFormat = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 })

interface Coords {
  latitude: number
  longitude: number
}

function initials(name: string) {
  return (name || "PR").substring(0, 2)
}

/** "Profesionales cerca": buscar por lo que necesito ("se me tapó el lavaplatos") y ver quién está cerca. */
export function ProfessionalSearch() {
  const [location, setLocation] = useState<Coords | null>(null)
  const [locating, setLocating] = useState(false)
  const [query, setQuery] = useState("")
  const [debounced, setDebounced] = useState("")
  const [radiusKm, setRadiusKm] = useState<number>(10)
  const [category, setCategory] = useState<string | null>(null)
  const [availableOnly, setAvailableOnly] = useState(false)
  const [minRating, setMinRating] = useState<number>(0)

  const [results, setResults] = useState<NearbyProfessional[]>([])
  const [mode, setMode] = useState<"HYBRID" | "TEXT">("TEXT")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stats, setStats] = useState<ProfessionalStats | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const origin = location ?? DEFAULT_CENTER

  useEffect(() => {
    fetchProfessionalStats()
      .then(setStats)
      .catch(() => {
        // Las estadísticas son un extra: si fallan, la búsqueda sigue funcionando.
      })
  }, [])

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(query.trim()), 400)
    return () => window.clearTimeout(id)
  }, [query])

  // El backend exige q (2..200): sin texto se busca por la categoría elegida; sin ninguna, no se busca.
  const effectiveQuery = debounced.length >= 2 ? debounced : category

  useEffect(() => {
    if (!effectiveQuery) {
      setResults([])
      setError(null)
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    searchNearbyProfessionals({
      q: effectiveQuery,
      lat: origin.latitude,
      lng: origin.longitude,
      radiusKm,
      limit: 25,
      category: category ?? undefined,
      availableOnly,
      minRating: minRating > 0 ? minRating : undefined,
      signal: controller.signal,
    })
      .then((data) => {
        setResults(data.results)
        setMode(data.mode)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : "No se pudieron buscar profesionales")
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [effectiveQuery, origin.latitude, origin.longitude, radiusKm, category, availableOnly, minRating, reloadKey])

  const requestLocation = () => {
    if (!("geolocation" in navigator)) {
      toast.error("Tu navegador no permite obtener la ubicación")
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocation({ latitude: coords.latitude, longitude: coords.longitude })
        setLocating(false)
      },
      () => {
        setLocating(false)
        toast.error("No se pudo obtener tu ubicación")
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 300_000 }
    )
  }

  const categories = stats?.topCategories?.map((item) => item.category).filter(Boolean) ?? []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-foreground">Profesionales cerca</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cuenta lo que necesitas, por ejemplo &quot;se me tapó el lavaplatos&quot;, y te mostramos quién puede ayudarte cerca.
        </p>
        {stats && stats.activeProfessionals > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            {stats.activeProfessionals} profesionales activos · {stats.completedJobs} trabajos completados
            {stats.averageRating != null && ` · ${ratingFormat.format(stats.averageRating)} ★ promedio`}
          </p>
        )}
      </div>

      <div className="space-y-4 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="¿Qué necesitas? Ej. arreglar el aire acondicionado"
              aria-label="Qué servicio necesitas"
              maxLength={200}
              className="pl-9"
            />
          </div>
          <Button variant="outline" className="gap-2" onClick={requestLocation} disabled={locating}>
            {locating ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}
            {location ? "Actualizar ubicación" : "Usar mi ubicación"}
          </Button>
        </div>
        {!location && (
          <p className="text-xs text-muted-foreground">
            Mientras no compartas tu ubicación buscamos alrededor de Barranquilla.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Distancia</span>
            <div className="flex gap-1">
              {RADIUS_OPTIONS.map((km) => (
                <button
                  key={km}
                  type="button"
                  aria-pressed={radiusKm === km}
                  onClick={() => setRadiusKm(km)}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
                    radiusKm === km ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"
                  )}
                >
                  {km} km
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Calificación</span>
            <div className="flex gap-1">
              {RATING_OPTIONS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={minRating === value}
                  onClick={() => setMinRating(value)}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
                    minRating === value ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"
                  )}
                >
                  {value === 0 ? "Todas" : `${value}+ ★`}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="available-only" checked={availableOnly} onCheckedChange={setAvailableOnly} />
            <Label htmlFor="available-only" className="text-xs font-medium text-muted-foreground">
              Solo disponibles ahora
            </Label>
          </div>
        </div>

        {categories.length > 0 && (
          <div className="flex flex-wrap gap-2" aria-label="Categorías">
            {categories.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={category === name}
                onClick={() => setCategory((current) => (current === name ? null : name))}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  category === name ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"
                )}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <div className="order-2 lg:order-1">
          {!effectiveQuery ? (
            <p className="text-sm text-muted-foreground">
              Escribe qué necesitas o toca una categoría para ver profesionales cerca.
            </p>
          ) : loading && results.length === 0 ? (
            <div className="space-y-3">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-28 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : error ? (
            <div>
              <p className="text-sm text-foreground">No se pudieron buscar profesionales.</p>
              <p className="mt-1 break-words text-xs text-muted-foreground">{error}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setReloadKey((key) => key + 1)}>
                Reintentar
              </Button>
            </div>
          ) : results.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No encontramos profesionales con esos filtros. Prueba con otra búsqueda o una distancia mayor.
            </p>
          ) : (
            <>
              <p className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
                {results.length} {results.length === 1 ? "profesional" : "profesionales"}
                {loading && <Loader2 className="size-3 animate-spin" aria-label="Actualizando" />}
              </p>
              <ul className="space-y-3">
                {results.map((pro) => {
                  const cheapest = pro.services
                    .filter((service) => service.priceFrom != null)
                    .sort((a, b) => (a.priceFrom ?? 0) - (b.priceFrom ?? 0))[0]
                  return (
                    <li key={pro.profileId} className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40">
                      <div className="flex items-start gap-3">
                        <Avatar className="size-12">
                          {pro.photo ? <AvatarImage src={pro.photo} alt="" referrerPolicy="no-referrer" /> : null}
                          <AvatarFallback className="bg-primary/15 text-sm font-bold uppercase text-primary">
                            {initials(pro.displayName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <Link
                              href={professionalHref(pro.profileId)}
                              className="truncate text-sm font-semibold text-foreground underline-offset-4 hover:underline"
                            >
                              {pro.displayName}
                            </Link>
                            {pro.available ? (
                              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                Disponible
                              </span>
                            ) : (
                              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                                No disponible
                              </span>
                            )}
                            {mode === "HYBRID" && (pro.matchedBy === "SEMANTIC" || pro.matchedBy === "BOTH") && debounced.length >= 2 && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                <Sparkles aria-hidden className="size-3" /> por significado
                              </span>
                            )}
                          </div>
                          {pro.headline && <p className="mt-0.5 text-sm text-muted-foreground">{pro.headline}</p>}
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            {pro.category && (
                              <span className="inline-flex items-center gap-1">
                                <BriefcaseBusiness aria-hidden className="size-3.5" /> {pro.category}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1">
                              <Star aria-hidden className="size-3.5 fill-amber-400 text-amber-400" />
                              {pro.ratingCount > 0 && pro.ratingAverage != null
                                ? `${ratingFormat.format(pro.ratingAverage)} (${pro.ratingCount})`
                                : "Sin reseñas"}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin aria-hidden className="size-3.5" /> a {kmFormat.format(pro.distanceKm)} km
                              {!pro.withinServiceArea && " · fuera de su zona"}
                            </span>
                            {pro.completedJobs > 0 && <span>{pro.completedJobs} trabajos</span>}
                          </div>
                          <p className="mt-2 text-xs text-foreground">
                            {cheapest?.priceFrom != null
                              ? `Desde ${formatCurrency(cheapest.priceFrom)}${cheapest.priceUnit ? ` ${PRICE_UNIT_LABEL[cheapest.priceUnit]}` : ""}`
                              : pro.hourlyRate != null
                                ? `${formatCurrency(pro.hourlyRate)} por hora`
                                : null}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button asChild size="sm">
                          <Link href={professionalHref(pro.profileId)}>Ver perfil y contratar</Link>
                        </Button>
                        {pro.phone && (
                          <Button asChild size="sm" variant="outline" className="gap-1.5">
                            <a href={`tel:${pro.phone}`}>
                              <Phone aria-hidden className="size-4" /> Llamar
                            </a>
                          </Button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>

        <div className="order-1 lg:order-2">
          <div className="relative h-[260px] overflow-hidden rounded-xl border border-border lg:sticky lg:top-24 lg:h-[460px]">
            <Map center={[origin.longitude, origin.latitude]} zoom={12} className="h-full w-full">
              <MapControls position="top-right" />
              <FitRadius latitude={origin.latitude} longitude={origin.longitude} radiusKm={radiusKm} />
              <MapMarker longitude={origin.longitude} latitude={origin.latitude}>
                <MarkerContent>
                  <span className="block size-4 rounded-full border-2 border-white bg-blue-500 shadow-lg ring-4 ring-blue-500/25" />
                </MarkerContent>
              </MapMarker>
              {results.map((pro) => (
                <MapMarker key={pro.profileId} longitude={pro.longitude} latitude={pro.latitude} anchor="bottom">
                  <MarkerContent>
                    <Pin muted={!pro.available} />
                  </MarkerContent>
                  <MarkerPopup>
                    <div className="w-56 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg">
                      <p className="truncate text-sm font-semibold">{pro.displayName}</p>
                      {pro.headline && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{pro.headline}</p>}
                      <Link href={professionalHref(pro.profileId)} className="mt-2 inline-block text-xs font-medium text-primary hover:underline">
                        Ver perfil
                      </Link>
                    </div>
                  </MarkerPopup>
                </MapMarker>
              ))}
            </Map>
          </div>
        </div>
      </div>
    </div>
  )
}
