"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { ExternalLink, Loader2, LocateFixed, MapPin, Trash2 } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  deleteStoreLocation,
  fetchAdminProfile,
  updateStoreLocation,
} from "@/lib/services/adminService"
import { Map, MapControls, MapMarker, MarkerContent } from "@/components/ui/map"
import { DEFAULT_CENTER, FlyTo, MapClickHandler, Pin, round6 } from "@/components/maps/map-helpers"

interface Coords {
  latitude: number
  longitude: number
}

function geolocationError(error: GeolocationPositionError) {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return "Permiso de ubicación denegado. Actívalo en el navegador para usar tu ubicación actual."
    case error.POSITION_UNAVAILABLE:
      return "No se pudo determinar tu ubicación."
    case error.TIMEOUT:
      return "La ubicación tardó demasiado. Intenta de nuevo."
    default:
      return "No se pudo obtener tu ubicación."
  }
}

const fmtCoord = (value: number) => value.toFixed(6)

/**
 * Ubicación de la tienda (V17): PUT /api/user/location para fijarla y DELETE para quitarla.
 * Con ubicación, la tienda aparece en "tiendas cercanas" (GET /api/stores/nearby).
 */
export function StoreLocationCard() {
  const [saved, setSaved] = useState<(Coords & { address: string | null }) | null>(null)
  const [pending, setPending] = useState<Coords | null>(null)
  const [address, setAddress] = useState("")
  const [loading, setLoading] = useState(true)
  const [locating, setLocating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    fetchAdminProfile()
      .then((profile) => {
        if (!active) return
        if (profile.latitude != null && profile.longitude != null) {
          setSaved({ latitude: profile.latitude, longitude: profile.longitude, address: profile.address ?? null })
          setFocus({ latitude: profile.latitude, longitude: profile.longitude, zoom: 16 })
        }
        setAddress(profile.address ?? "")
      })
      .catch(() => {
        // El resto de la página ya avisa si el perfil no carga.
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleLocate = () => {
    setError(null)
    if (!("geolocation" in navigator) || !window.isSecureContext) {
      setError("Este navegador no permite obtener la ubicación aquí (se necesita https o localhost).")
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const here = { latitude: position.coords.latitude, longitude: position.coords.longitude }
        setPending(here)
        setFocus({ ...here, zoom: 17 })
        setLocating(false)
      },
      (err) => {
        setError(geolocationError(err))
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 }
    )
  }

  // Clic en el mapa o arrastrar el pin: la ubicación queda pendiente hasta "Guardar".
  const movePin = useCallback((next: Coords) => {
    setError(null)
    setPending({ latitude: next.latitude, longitude: next.longitude })
  }, [])
  // Cambia solo cuando hay que recentrar (ubicación del navegador o carga inicial), no al arrastrar.
  const [focus, setFocus] = useState<(Coords & { zoom: number }) | null>(null)

  const coords = pending ?? saved
  const addressChanged = (address.trim() || null) !== (saved?.address ?? null)
  const canSave = Boolean(coords) && (pending != null || addressChanged)

  const handleSave = async () => {
    if (!coords) return
    setSaving(true)
    setError(null)
    try {
      const profile = await updateStoreLocation({
        latitude: round6(coords.latitude),
        longitude: round6(coords.longitude),
        address,
      })
      const latitude = profile.latitude ?? coords.latitude
      const longitude = profile.longitude ?? coords.longitude
      setSaved({ latitude, longitude, address: profile.address ?? (address.trim() || null) })
      setPending(null)
      toast.success("Ubicación de la tienda guardada")
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la ubicación")
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setSaving(true)
    setError(null)
    try {
      await deleteStoreLocation()
      setSaved(null)
      setPending(null)
      setAddress("")
      toast.success("Ubicación quitada. La tienda ya no aparece en tiendas cercanas.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo quitar la ubicación")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-primary" />
          Ubicación de la tienda
        </CardTitle>
        <CardDescription>
          Con ubicación, tu tienda aparece a los clientes en &quot;tiendas cercanas&quot;
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="relative h-[280px] overflow-hidden rounded-lg border border-border">
            <Map
              center={[saved?.longitude ?? DEFAULT_CENTER.longitude, saved?.latitude ?? DEFAULT_CENTER.latitude]}
              zoom={saved ? 16 : 12}
              loading={loading}
              className="h-full w-full"
            >
              <MapControls position="top-right" />
              <MapClickHandler onClick={movePin} />
              {focus && <FlyTo latitude={focus.latitude} longitude={focus.longitude} zoom={focus.zoom} />}
              {coords && (
                <MapMarker
                  longitude={coords.longitude}
                  latitude={coords.latitude}
                  anchor="bottom"
                  draggable
                  onDragEnd={({ lat, lng }) => movePin({ latitude: lat, longitude: lng })}
                >
                  <MarkerContent className="cursor-grab active:cursor-grabbing">
                    <Pin />
                  </MarkerContent>
                </MapMarker>
              )}
            </Map>
            {!coords && !loading && (
              <p className="pointer-events-none absolute inset-x-3 top-3 rounded-md bg-background/90 px-3 py-2 text-center text-xs text-muted-foreground shadow-sm">
                Haz clic en el mapa o usa tu ubicación actual
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {coords ? (
                <>
                  {pending ? "Sin guardar · " : ""}
                  <span className="font-mono">{fmtCoord(coords.latitude)}, {fmtCoord(coords.longitude)}</span>
                  {pending && " · arrastra el pin para ajustarlo"}
                </>
              ) : loading ? "Cargando…" : "Sin ubicación guardada"}
            </span>
            {coords && (
              <a
                href={`https://www.openstreetmap.org/?mlat=${coords.latitude}&mlon=${coords.longitude}#map=17/${coords.latitude}/${coords.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                Abrir en OpenStreetMap
                <ExternalLink aria-hidden className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="store-address">Dirección (opcional)</Label>
          <Input
            id="store-address"
            placeholder="Ej: Cra 50 #80-10, Barranquilla"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            disabled={loading || saving}
          />
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="gap-2" onClick={handleLocate} disabled={loading || locating || saving}>
            {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
            Usar mi ubicación actual
          </Button>
          <Button className="gap-2" onClick={handleSave} disabled={!canSave || saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Guardar
          </Button>
          {saved && (
            <Button
              variant="ghost"
              className="gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={handleDelete}
              disabled={saving}
            >
              <Trash2 className="h-4 w-4" />
              Quitar ubicación
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          En computador la ubicación del navegador puede errarse por cientos de metros: revisa el pin antes de guardar.
        </p>
      </CardContent>
    </Card>
  )
}
