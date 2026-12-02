"use client"

import { useEffect, useState } from "react"
import { Loader2, MapPin, Package, Store } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Map, MapControls, MapGeoJSON, MapMarker, MarkerContent, MarkerPopup } from "@/components/ui/map"
import { FitRadius, Pin, circlePolygon } from "@/components/maps/map-helpers"
import { getProfilePhotoUrl } from "@/lib/services/adminService"
import { fetchNearbyStores, type NearbyStore } from "@/lib/services/storeService"
import { cn } from "@/lib/utils"

const RADIUS_OPTIONS = [5, 10, 25, 50]

const fmtKm = (km: number) => `a ${km.toLocaleString("es-CO", { maximumFractionDigits: 1 })} km`

function StoreAvatar({ store, size = "md" }: { store: NearbyStore; size?: "sm" | "md" }) {
  const photo = store.photo ? getProfilePhotoUrl(store.photo) : ""
  const box = size === "sm" ? "size-9" : "size-11"
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo} alt="" className={cn(box, "shrink-0 rounded-lg object-cover")} />
  ) : (
    <span className={cn(box, "flex shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary")}>
      <Store aria-hidden className="size-5" />
    </span>
  )
}

/**
 * "Tiendas cerca de ti": mapa (punto del cliente, círculo del radio y un pin por tienda) y la
 * lista en el orden del backend (más cercana primero). Las tiendas sin catálogo activo van atenuadas.
 * GET /api/stores/nearby es público; necesita la ubicación del navegador (la pide el padre).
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
  onSeeStore: (store: NearbyStore) => void
}) {
  const [radiusKm, setRadiusKm] = useState(10)
  const [stores, setStores] = useState<NearbyStore[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!location) return
    let active = true
    setLoading(true)
    setError(null)
    fetchNearbyStores({ lat: location.latitude, lng: location.longitude, radiusKm, limit: 50 })
      .then((data) => {
        if (active) setStores(data)
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "No se pudieron cargar las tiendas cercanas")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [location, radiusKm])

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

  const withCatalog = stores.filter((s) => s.activeProducts > 0).length

  return (
    <section aria-labelledby="nearby-title" className="mb-6 rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="nearby-title" className="text-base font-semibold text-foreground">Tiendas cerca de ti</h2>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {loading
              ? "Buscando…"
              : error
                ? error
                : `${stores.length} tienda${stores.length === 1 ? "" : "s"} en ${radiusKm} km · ${withCatalog} con productos`}
          </p>
        </div>
        <div role="group" aria-label="Radio de búsqueda" className="flex rounded-lg border border-border p-0.5">
          {RADIUS_OPTIONS.map((km) => (
            <button
              key={km}
              type="button"
              aria-pressed={radiusKm === km}
              onClick={() => setRadiusKm(km)}
              className={cn(
                "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                radiusKm === km ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {km} km
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="relative h-[320px] overflow-hidden rounded-lg border border-border lg:h-[420px]">
          <Map center={[location.longitude, location.latitude]} zoom={12} loading={loading} className="h-full w-full">
            <MapControls position="top-right" />
            <FitRadius latitude={location.latitude} longitude={location.longitude} radiusKm={radiusKm} />
            <MapGeoJSON
              id="nearby-radius"
              data={circlePolygon(location.latitude, location.longitude, radiusKm)}
              fillPaint={{ "fill-color": "#3b82f6", "fill-opacity": 0.08 }}
              linePaint={{ "line-color": "#3b82f6", "line-width": 1.5, "line-opacity": 0.6 }}
            />
            {/* Tú (azul) */}
            <MapMarker longitude={location.longitude} latitude={location.latitude}>
              <MarkerContent>
                <span className="block size-4 rounded-full border-2 border-white bg-blue-500 shadow-lg ring-4 ring-blue-500/25" />
              </MarkerContent>
            </MapMarker>
            {stores.map((store) => (
              <MapMarker key={store.adminId} longitude={store.longitude} latitude={store.latitude} anchor="bottom">
                <MarkerContent>
                  <Pin muted={store.activeProducts === 0} />
                </MarkerContent>
                <MarkerPopup>
                  <div className="w-60 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg">
                    <div className="flex items-center gap-3">
                      <StoreAvatar store={store} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{store.businessName}</p>
                        <p className="text-xs text-muted-foreground">{fmtKm(store.distanceKm)}</p>
                      </div>
                    </div>
                    {store.address && <p className="mt-2 text-xs text-muted-foreground">{store.address}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {store.activeProducts > 0 ? `${store.activeProducts} productos activos` : "Sin productos por ahora"}
                    </p>
                    <Button
                      size="sm"
                      className="mt-3 w-full"
                      disabled={store.activeProducts === 0}
                      onClick={() => onSeeStore(store)}
                    >
                      Ver productos
                    </Button>
                  </div>
                </MarkerPopup>
              </MapMarker>
            ))}
          </Map>
        </div>

        <ol aria-label="Tiendas por distancia" className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
          {!loading && stores.length === 0 && !error && (
            <li className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No hay tiendas en {radiusKm} km. Prueba con un radio mayor.
            </li>
          )}
          {stores.map((store) => {
            const empty = store.activeProducts === 0
            return (
              <li
                key={store.adminId}
                className={cn("flex items-center gap-3 rounded-lg border border-border p-3", empty && "opacity-55")}
              >
                <StoreAvatar store={store} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{store.businessName}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {fmtKm(store.distanceKm)}
                    {store.address ? ` · ${store.address}` : ""}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Package aria-hidden className="size-3" />
                    {empty ? "Sin productos por ahora" : `${store.activeProducts} productos`}
                  </p>
                </div>
                <Button size="sm" variant="outline" disabled={empty} onClick={() => onSeeStore(store)}>
                  Ver
                </Button>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
