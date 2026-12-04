"use client"

import { useEffect, useState, type ReactNode } from "react"
import { Bike, Car, Footprints, Loader2, MapPin, Package, Route, Store, Waypoints, X, Zap, type LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Map, MapControls, MapGeoJSON, MapMarker, MarkerContent, MarkerPopup, useMap } from "@/components/ui/map"
import { FitRadius, Pin, circlePolygon } from "@/components/maps/map-helpers"
import { getProfilePhotoUrl } from "@/lib/services/adminService"
import {
  TRIP_MAX_STORES,
  compareStoreRoutes,
  fetchStoreRoute,
  fetchStoreTrip,
  googleMapsDirectionsUrl,
  type NearbyStore,
  type StoreRoute,
  type StoreTrip,
  type StoreRouteComparison,
  type StoreRouteOption,
  type TravelMode,
} from "@/lib/services/storeService"
import { cn } from "@/lib/utils"
import { NearbyProductSearch } from "@/components/portal/nearby-product-search"

const RADIUS_OPTIONS = [5, 10, 25, 50] as const

const MODE_OPTIONS: { id: TravelMode; label: string; verb: string; icon: LucideIcon }[] = [
  { id: "driving", label: "Auto", verb: "en auto", icon: Car },
  { id: "walking", label: "A pie", verb: "a pie", icon: Footprints },
  { id: "cycling", label: "Bici", verb: "en bici", icon: Bike },
]

/** Color de la ruta (MapLibre necesita un color concreto, no una variable CSS). */
const ROUTE_COLOR = "#3b82f6"

const kmFormat = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 })
const fmtKm = (km: number) => `${kmFormat.format(km)} km`

/** 7 → "7 min"; 85 → "1 h 25 min". */
function fmtMin(min: number) {
  const total = Math.max(1, Math.round(min))
  if (total < 60) return `${total} min`
  const h = Math.floor(total / 60)
  const m = total % 60
  return m ? `${h} h ${m} min` : `${h} h`
}

/** Lo que la tienda necesita para filtrar el catálogo. */
type SeeStore = Pick<NearbyStore, "adminId" | "businessName">

function StoreAvatar({ photo, size = "md" }: { photo?: string | null; size?: "sm" | "md" }) {
  const src = photo ? getProfilePhotoUrl(photo) : ""
  const box = size === "sm" ? "size-9" : "size-11"
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={cn(box, "shrink-0 rounded-lg object-cover")} />
  ) : (
    <span className={cn(box, "flex shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary")}>
      <Store aria-hidden className="size-5" />
    </span>
  )
}

/** Grupo de botones excluyentes (radio, medio de transporte) con `aria-pressed`. */
function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { id: T; label: ReactNode; icon?: LucideIcon }[]
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg border border-border p-0.5">
      {options.map(({ id, label: text, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cn(
            "flex min-h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
            value === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {Icon && <Icon aria-hidden className="size-3.5" />}
          {text}
        </button>
      ))}
    </div>
  )
}

/** Encuadra la ruta completa (y el punto del cliente) cuando cambia. */
function FitRoute({ coordinates }: { coordinates: [number, number][] }) {
  const { map, isLoaded } = useMap()
  useEffect(() => {
    if (!map || !isLoaded || coordinates.length === 0) return
    let [minLng, minLat] = coordinates[0]
    let [maxLng, maxLat] = coordinates[0]
    for (const [lng, lat] of coordinates) {
      minLng = Math.min(minLng, lng)
      maxLng = Math.max(maxLng, lng)
      minLat = Math.min(minLat, lat)
      maxLat = Math.max(maxLat, lat)
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    map.fitBounds([[minLng, minLat], [maxLng, maxLat]], {
      // Abajo deja sitio a la tarjeta con el resumen de la ruta.
      padding: { top: 48, right: 56, bottom: 104, left: 48 },
      animate: !reduce,
      duration: 700,
    })
  }, [map, isLoaded, coordinates])
  return null
}

/** Marcador numerado de una parada del recorrido. */
function StopPin({ order }: { order: number }) {
  return (
    <span className="grid size-7 place-items-center rounded-full border-2 border-white bg-blue-500 text-xs font-bold text-white shadow-lg tabular-nums">
      {order}
    </span>
  )
}

/** "5 min · 4 km", "~3 km en línea recta" o "Sin camino por calles". */
function routeSummary(store: StoreRouteOption, routesAvailable: boolean) {
  if (!routesAvailable || store.durationMin == null || store.distanceKm == null) {
    return store.reachable || !routesAvailable ? `~${fmtKm(store.straightLineKm)} en línea recta` : "Sin camino por calles"
  }
  return `${fmtMin(store.durationMin)} · ${fmtKm(store.distanceKm)}`
}

/**
 * "Tiendas cerca de ti": compara las tiendas del radio por tiempo de viaje (OSRM, backend
 * `/api/stores/routes/compare`, ya ordenadas: la más rápida primero) y dibuja la ruta por calles
 * de la que elija el cliente (`/api/stores/{id}/route`). Si el servicio de rutas está caído, la
 * lista sigue por distancia en línea recta. Endpoints públicos; la ubicación la pide el padre.
 */
export function NearbyStores({
  location,
  locating,
  onRequestLocation,
  onSeeStore,
}: {
  location: { latitude: number; longitude: number } | null
  locating: boolean
  onRequestLocation: () => void
  onSeeStore: (store: SeeStore) => void
}) {
  const [radiusKm, setRadiusKm] = useState<number>(10)
  const [mode, setMode] = useState<TravelMode>("driving")
  const [comparison, setComparison] = useState<StoreRouteComparison | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [route, setRoute] = useState<StoreRoute | null>(null)
  const [routeLoading, setRouteLoading] = useState(false)
  const [routeError, setRouteError] = useState<string | null>(null)

  // Recorrido: tiendas marcadas (en el orden en que se marcaron) y si ya se pidió armarlo.
  const [tripIds, setTripIds] = useState<number[]>([])
  const [tripActive, setTripActive] = useState(false)
  const [roundTrip, setRoundTrip] = useState(true)
  const [trip, setTrip] = useState<StoreTrip | null>(null)
  const [tripLoading, setTripLoading] = useState(false)
  const [tripError, setTripError] = useState<string | null>(null)

  // Comparación: se repite al cambiar ubicación, radio o medio. La anterior se cancela.
  useEffect(() => {
    if (!location) return
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    compareStoreRoutes({ lat: location.latitude, lng: location.longitude, mode, radiusKm }, controller.signal)
      .then((data) => {
        setComparison(data)
        // La tienda elegida o las del recorrido quedaron fuera del radio: quitarlas.
        const inList = (id: number) => data.stores.some((s) => s.adminId === id)
        setSelectedId((id) => (id != null && inList(id) ? id : null))
        setTripIds((ids) => (ids.every(inList) ? ids : ids.filter(inList)))
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : "No se pudieron cargar las tiendas cercanas")
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [location, radiusKm, mode])

  // Ruta de la tienda elegida (también al cambiar de medio).
  useEffect(() => {
    setRoute(null)
    setRouteError(null)
    if (!location || selectedId == null) return
    const controller = new AbortController()
    setRouteLoading(true)
    fetchStoreRoute(selectedId, { lat: location.latitude, lng: location.longitude, mode }, controller.signal)
      .then(setRoute)
      .catch((err) => {
        if (controller.signal.aborted) return
        setRouteError(err instanceof Error ? err.message : "No se pudo calcular la ruta")
      })
      .finally(() => {
        if (!controller.signal.aborted) setRouteLoading(false)
      })
    return () => controller.abort()
  }, [location, selectedId, mode])

  // Recorrido armado: se recalcula al cambiar paradas, regreso o medio. Con menos de 2 se desarma.
  const tripReady = tripActive && tripIds.length >= 2
  useEffect(() => {
    setTrip(null)
    setTripError(null)
    if (!location || !tripReady) return
    const controller = new AbortController()
    setTripLoading(true)
    fetchStoreTrip(
      { lat: location.latitude, lng: location.longitude, adminIds: tripIds, mode, roundTrip },
      controller.signal
    )
      .then(setTrip)
      .catch((err) => {
        if (controller.signal.aborted) return
        setTripError(err instanceof Error ? err.message : "No se pudo armar el recorrido")
      })
      .finally(() => {
        if (!controller.signal.aborted) setTripLoading(false)
      })
    return () => controller.abort()
  }, [location, tripReady, tripIds, roundTrip, mode])

  if (!location) {
    return (
      <div className="mb-6 flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center">
        <MapPin aria-hidden className="size-8 text-muted-foreground" />
        <div>
          <p className="text-sm font-semibold text-foreground">Necesitamos tu ubicación</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Para mostrarte las tiendas cercanas, permite el acceso a la ubicación en tu navegador.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={onRequestLocation} disabled={locating} className="gap-2">
          {locating && <Loader2 className="size-4 animate-spin" />}
          Usar mi ubicación
        </Button>
      </div>
    )
  }

  const stores = comparison?.stores ?? []
  const routesAvailable = comparison?.routesAvailable ?? true
  const modeInfo = MODE_OPTIONS.find((m) => m.id === mode)!
  const selected = stores.find((s) => s.adminId === selectedId) ?? null
  const fastest = routesAvailable ? stores.find((s) => s.reachable && s.durationMin != null) : undefined
  // Ver la ruta de una sola tienda deja de mostrar el recorrido (y al revés).
  const toggleRoute = (adminId: number) => {
    setTripActive(false)
    setSelectedId((id) => (id === adminId ? null : adminId))
  }
  const toggleTripStop = (adminId: number) =>
    setTripIds((ids) =>
      ids.includes(adminId) ? ids.filter((id) => id !== adminId) : ids.length < TRIP_MAX_STORES ? [...ids, adminId] : ids
    )
  const startTrip = () => {
    setSelectedId(null)
    setTripActive(true)
  }
  const clearTrip = () => {
    setTripIds([])
    setTripActive(false)
  }
  const stopOf = (adminId: number) => trip?.stops.find((s) => s.adminId === adminId)
  const showTrip = tripReady && (trip != null || tripLoading || tripError != null)
  const fitCoordinates = showTrip ? trip?.geometry.coordinates : route?.geometry.coordinates

  const status = loading
    ? "Calculando rutas…"
    : error
      ? error
      : fastest
        ? `${stores.length} tienda${stores.length === 1 ? "" : "s"} en ${radiusKm} km · la más rápida: ${fastest.businessName}, ${fmtMin(fastest.durationMin!)} ${modeInfo.verb}`
        : `${stores.length} tienda${stores.length === 1 ? "" : "s"} en ${radiusKm} km`

  return (
    <section aria-labelledby="nearby-title" className="mb-6 rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="nearby-title" className="text-base font-semibold text-foreground">Tiendas cerca de ti</h2>
          <p className="text-xs text-pretty text-muted-foreground" aria-live="polite">{status}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Cómo vas a ir" value={mode} onChange={setMode} options={MODE_OPTIONS} />
          <Segmented
            label="Radio de búsqueda"
            value={radiusKm}
            onChange={setRadiusKm}
            options={RADIUS_OPTIONS.map((km) => ({ id: km, label: `${km} km` }))}
          />
        </div>
      </div>

      {!routesAvailable && !loading && stores.length > 0 && (
        <p className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-pretty">
          El servicio de rutas no responde: te mostramos las tiendas por distancia en línea recta.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="relative h-[320px] overflow-hidden rounded-lg border border-border lg:h-[440px]">
          <Map center={[location.longitude, location.latitude]} zoom={12} loading={loading} className="h-full w-full">
            <MapControls position="top-right" />
            {fitCoordinates ? (
              <FitRoute coordinates={fitCoordinates} />
            ) : (
              <FitRadius latitude={location.latitude} longitude={location.longitude} radiusKm={radiusKm} />
            )}
            <MapGeoJSON
              id="nearby-radius"
              data={circlePolygon(location.latitude, location.longitude, radiusKm)}
              fillPaint={{ "fill-color": ROUTE_COLOR, "fill-opacity": route ? 0.03 : 0.08 }}
              linePaint={{ "line-color": ROUTE_COLOR, "line-width": 1.5, "line-opacity": route ? 0.25 : 0.6 }}
            />
            {showTrip && trip && (
              <MapGeoJSON
                id="nearby-trip"
                data={{ type: "Feature", properties: {}, geometry: trip.geometry }}
                fillPaint={false}
                linePaint={{ "line-color": ROUTE_COLOR, "line-width": 5, "line-opacity": 0.9 }}
              />
            )}
            {!showTrip && route && (
              <MapGeoJSON
                id="nearby-route"
                data={{ type: "Feature", properties: {}, geometry: route.geometry }}
                fillPaint={false}
                linePaint={{ "line-color": ROUTE_COLOR, "line-width": 5, "line-opacity": 0.9 }}
              />
            )}
            {/* Tú (azul) */}
            <MapMarker longitude={location.longitude} latitude={location.latitude}>
              <MarkerContent>
                <span className="block size-4 rounded-full border-2 border-white bg-blue-500 shadow-lg ring-4 ring-blue-500/25" />
              </MarkerContent>
            </MapMarker>
            {stores.map((store) => {
              const stop = showTrip ? stopOf(store.adminId) : undefined
              return (
              <MapMarker key={store.adminId} longitude={store.longitude} latitude={store.latitude} anchor={stop ? "center" : "bottom"}>
                <MarkerContent>
                  {stop ? (
                    <StopPin order={stop.order} />
                  ) : (
                    <Pin muted={store.activeProducts === 0 && store.adminId !== selectedId} />
                  )}
                </MarkerContent>
                <MarkerPopup>
                  <div className="w-60 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg">
                    <div className="flex items-center gap-3">
                      <StoreAvatar photo={store.photo} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{store.businessName}</p>
                        <p className="text-xs text-muted-foreground">{routeSummary(store, routesAvailable)}</p>
                      </div>
                    </div>
                    {store.address && <p className="mt-2 text-xs text-muted-foreground">{store.address}</p>}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Button size="sm" variant="outline" disabled={routesAvailable && !store.reachable} onClick={() => toggleRoute(store.adminId)}>
                        {store.adminId === selectedId ? "Quitar ruta" : "Ver ruta"}
                      </Button>
                      <Button size="sm" disabled={store.activeProducts === 0} onClick={() => onSeeStore(store)}>
                        Productos
                      </Button>
                    </div>
                    <a
                      href={store.adminId === selectedId && route ? googleMapsDirectionsUrl({ ...store, googleMapsUrl: route.googleMapsUrl ?? store.googleMapsUrl }) : googleMapsDirectionsUrl(store)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      Cómo llegar con Google Maps
                    </a>
                  </div>
                </MarkerPopup>
              </MapMarker>
              )
            })}
          </Map>

          {/* Resumen del recorrido, sobre el mapa */}
          {showTrip && (
            <div
              role="status"
              className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-lg border border-border bg-background/95 p-3 shadow-lg backdrop-blur sm:right-auto sm:max-w-sm"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-500/15 text-blue-500">
                {tripLoading ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Waypoints aria-hidden className="size-4" />}
              </span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-semibold">Recorrido por {tripIds.length} tiendas</p>
                <p className="text-xs text-pretty text-muted-foreground">
                  {tripLoading
                    ? "Buscando el orden más rápido…"
                    : tripError
                      ? tripError
                      : trip
                        ? `${fmtMin(trip.durationMin)} ${modeInfo.verb} · ${fmtKm(trip.distanceKm)}${trip.roundTrip ? " con regreso" : ""}`
                        : ""}
                </p>
              </div>
              <Button size="icon" variant="ghost" className="size-8 shrink-0" onClick={() => setTripActive(false)} aria-label="Ocultar el recorrido">
                <X aria-hidden className="size-4" />
              </Button>
            </div>
          )}

          {/* Resumen de la ruta elegida, sobre el mapa */}
          {!showTrip && selected && (
            <div
              role="status"
              className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-lg border border-border bg-background/95 p-3 shadow-lg backdrop-blur sm:right-auto sm:max-w-sm"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-500/15 text-blue-500">
                {routeLoading ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <modeInfo.icon aria-hidden className="size-4" />}
              </span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-semibold">{selected.businessName}</p>
                <p className="text-xs text-pretty text-muted-foreground">
                  {routeLoading
                    ? "Calculando ruta…"
                    : routeError
                      ? routeError
                      : route
                        ? `${fmtMin(route.durationMin)} ${modeInfo.verb} · ${fmtKm(route.distanceKm)} por calles`
                        : ""}
                </p>
              </div>
              <Button size="icon" variant="ghost" className="size-8 shrink-0" onClick={() => setSelectedId(null)} aria-label="Quitar la ruta">
                <X aria-hidden className="size-4" />
              </Button>
            </div>
          )}
        </div>

        <div className="flex max-h-[520px] min-h-0 flex-col gap-2 lg:max-h-[440px]">
        {/* Barra del recorrido: aparece al marcar la primera tienda */}
        {tripIds.length > 0 && (
          <div className="rounded-lg border border-blue-500/40 bg-blue-500/5 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">
                <Waypoints aria-hidden className="mr-1.5 inline size-4 text-blue-500" />
                {tripIds.length} de {TRIP_MAX_STORES} en el recorrido
              </p>
              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={clearTrip}>
                Limpiar
              </Button>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <Switch checked={roundTrip} onCheckedChange={setRoundTrip} />
                Volver a mi ubicación
              </label>
              <Button size="sm" className="gap-1.5" disabled={tripIds.length < 2 || tripReady} onClick={startTrip}>
                <Route aria-hidden className="size-4" />
                {tripReady ? "Ruta armada" : "Armar ruta"}
              </Button>
            </div>
            {showTrip && trip && (
              <ol aria-label="Orden de visita" className="mt-2 space-y-1 border-t border-blue-500/20 pt-2 text-xs">
                {trip.stops.map((s) => (
                  <li key={s.adminId} className="flex items-center gap-2">
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-blue-500 text-[10px] font-bold text-white tabular-nums">
                      {s.order}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-foreground">{s.businessName}</span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">llegas en {fmtMin(s.arrivalMin)}</span>
                  </li>
                ))}
                {trip.returnLeg && (
                  <li className="flex items-center gap-2 text-muted-foreground">
                    <MapPin aria-hidden className="size-5 shrink-0 p-0.5 text-blue-500" />
                    <span className="flex-1">Regreso a tu ubicación</span>
                    <span className="shrink-0 tabular-nums">+{fmtMin(trip.returnLeg.durationMin)}</span>
                  </li>
                )}
              </ol>
            )}
            {tripIds.length < 2 && (
              <p className="mt-2 text-[11px] text-muted-foreground">Marca al menos otra tienda para armar el recorrido.</p>
            )}
          </div>
        )}

        <ol aria-label="Tiendas de la más rápida a la más lenta" aria-busy={loading} className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {!loading && stores.length === 0 && !error && (
            <li className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No hay tiendas en {radiusKm} km. Prueba con un radio mayor.
            </li>
          )}
          {stores.map((store) => {
            const empty = store.activeProducts === 0
            const isSelected = store.adminId === selectedId
            const isFastest = store.adminId === fastest?.adminId
            const extra = routesAvailable && !isFastest && store.reachable ? store.extraMinVsFastest : null
            const inTrip = tripIds.includes(store.adminId)
            const stop = showTrip ? stopOf(store.adminId) : undefined
            const canAdd = !(routesAvailable && !store.reachable) && (inTrip || tripIds.length < TRIP_MAX_STORES)
            return (
              <li
                key={store.adminId}
                className={cn(
                  "rounded-lg border p-3 transition-colors",
                  isSelected || stop ? "border-blue-500/60 bg-blue-500/5" : "border-border",
                  empty && !isSelected && !inTrip && "opacity-60"
                )}
              >
                <div className="flex items-center gap-3">
                  {stop ? <StopPin order={stop.order} /> : <StoreAvatar photo={store.photo} />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-foreground">{store.businessName}</p>
                      {isFastest && (
                        <Badge className="shrink-0 gap-1 px-1.5 py-0 text-[10px]">
                          <Zap aria-hidden className="size-3" /> Más rápida
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {routeSummary(store, routesAvailable)}
                      {extra != null && extra > 0 && <span className="text-foreground/70"> · +{fmtMin(extra)}</span>}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Package aria-hidden className="size-3" />
                      {empty ? "Sin productos por ahora" : `${store.activeProducts} productos`}
                      {store.address ? ` · ${store.address}` : ""}
                    </p>
                    {stop && (
                      <p className="mt-0.5 text-[11px] font-medium text-blue-500">
                        Parada {stop.order} · llegas en {fmtMin(stop.arrivalMin)}
                      </p>
                    )}
                  </div>
                </div>
                <label
                  className={cn(
                    "mt-2 flex items-center gap-2 text-xs",
                    canAdd ? "cursor-pointer text-muted-foreground" : "cursor-not-allowed text-muted-foreground/50"
                  )}
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-blue-500"
                    checked={inTrip}
                    disabled={!canAdd}
                    onChange={() => toggleTripStop(store.adminId)}
                  />
                  Agregar al recorrido
                </label>
                <div className="mt-2 flex gap-2">
                  <Button
                    size="sm"
                    variant={isSelected ? "secondary" : "outline"}
                    className="flex-1 gap-1.5"
                    disabled={routesAvailable && !store.reachable}
                    aria-pressed={isSelected}
                    onClick={() => toggleRoute(store.adminId)}
                  >
                    <Route aria-hidden className="size-4" />
                    {isSelected ? "Quitar ruta" : "Ver ruta"}
                  </Button>
                  <Button size="sm" className="flex-1" disabled={empty} onClick={() => onSeeStore(store)}>
                    Ver productos
                  </Button>
                </div>
                {/* En el celular abre la app de Google Maps; con la ruta elegida usa su mismo modo (a pie, bici…). */}
                <a
                  href={isSelected && route ? googleMapsDirectionsUrl({ ...store, googleMapsUrl: route.googleMapsUrl ?? store.googleMapsUrl }) : googleMapsDirectionsUrl(store)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  <MapPin aria-hidden className="size-3.5" />
                  Cómo llegar con Google Maps
                </a>
              </li>
            )
          })}
        </ol>
        </div>
      </div>

      <NearbyProductSearch latitude={location.latitude} longitude={location.longitude} radiusKm={radiusKm} />
    </section>
  )
}
