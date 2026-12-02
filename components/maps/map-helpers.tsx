"use client"

import { useEffect } from "react"
import type * as GeoJSON from "geojson"
import { useMap } from "@/components/ui/map"
import { cn } from "@/lib/utils"

/** Centro por defecto cuando no hay ubicación: Barranquilla. */
export const DEFAULT_CENTER = { latitude: 10.9639, longitude: -74.7964 }

/** Redondeo a 6 decimales (lo que guarda el backend). */
export const round6 = (value: number) => Math.round(value * 1e6) / 1e6

/** Llama a onClick con las coordenadas de cada clic sobre el mapa. */
export function MapClickHandler({ onClick }: { onClick: (coords: { latitude: number; longitude: number }) => void }) {
  const { map, isLoaded } = useMap()
  useEffect(() => {
    if (!map || !isLoaded) return
    const handler = (e: { lngLat: { lat: number; lng: number } }) =>
      onClick({ latitude: e.lngLat.lat, longitude: e.lngLat.lng })
    map.on("click", handler)
    return () => {
      map.off("click", handler)
    }
  }, [map, isLoaded, onClick])
  return null
}

/** Mueve la cámara cuando cambian las coordenadas (o el zoom). */
export function FlyTo({ latitude, longitude, zoom }: { latitude: number; longitude: number; zoom?: number }) {
  const { map, isLoaded } = useMap()
  useEffect(() => {
    if (!map || !isLoaded) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    map.flyTo({ center: [longitude, latitude], zoom: zoom ?? map.getZoom(), animate: !reduce, duration: 700 })
  }, [map, isLoaded, latitude, longitude, zoom])
  return null
}

/** Ajusta la cámara para que quepa un círculo de radio radiusKm alrededor del punto. */
export function FitRadius({ latitude, longitude, radiusKm }: { latitude: number; longitude: number; radiusKm: number }) {
  const { map, isLoaded } = useMap()
  useEffect(() => {
    if (!map || !isLoaded) return
    const dLat = radiusKm / 111.32
    const dLng = radiusKm / (111.32 * Math.cos((latitude * Math.PI) / 180))
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    map.fitBounds(
      [
        [longitude - dLng, latitude - dLat],
        [longitude + dLng, latitude + dLat],
      ],
      { padding: 24, animate: !reduce, duration: 700 }
    )
  }, [map, isLoaded, latitude, longitude, radiusKm])
  return null
}

/** Polígono aproximado de un círculo (para pintar el radio de búsqueda). */
export function circlePolygon(latitude: number, longitude: number, radiusKm: number, steps = 64): GeoJSON.Feature<GeoJSON.Polygon> {
  const coords: [number, number][] = []
  const dLat = radiusKm / 111.32
  const dLng = radiusKm / (111.32 * Math.cos((latitude * Math.PI) / 180))
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 * Math.PI
    coords.push([longitude + dLng * Math.cos(t), latitude + dLat * Math.sin(t)])
  }
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [coords] } }
}

/** Pin con el color primario del tema (usar con MapMarker anchor="bottom"). */
export function Pin({ muted = false, className }: { muted?: boolean; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <svg width="28" height="36" viewBox="0 0 28 36" aria-hidden className="drop-shadow-md">
        <path
          d="M14 0C6.3 0 0 6.2 0 13.9 0 24.3 14 36 14 36s14-11.7 14-22.1C28 6.2 21.7 0 14 0Z"
          className={muted ? "fill-muted-foreground" : "fill-primary"}
        />
        <circle cx="14" cy="14" r="5" className="fill-background" />
      </svg>
    </div>
  )
}
