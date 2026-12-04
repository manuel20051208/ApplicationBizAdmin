import { fetchClient } from "../api/httpClient";
import { readBackendMessage } from "../api-errors";

/** Tienda cercana (GET /api/stores/nearby, V17), ordenada de la más cercana a la más lejana. */
export interface NearbyStore {
  adminId: number;
  businessName: string;
  photo?: string | null;
  address?: string | null;
  latitude: number;
  longitude: number;
  /** Distancia en línea recta, 2 decimales. */
  distanceKm: number;
  /** Catálogo activo (nuevos + segunda mano); 0 = tienda vacía. */
  activeProducts: number;
  /** "Cómo llegar" en Google Maps (backend f865861): sin origen, en carro. */
  googleMapsUrl?: string | null;
}

/**
 * Enlace "Cómo llegar" de Google Maps: usa el del backend y, si no viene, lo arma con lat/lng
 * (mismo formato, sin API key; sin origen para que Google use la ubicación del dispositivo).
 */
export function googleMapsDirectionsUrl(place: { googleMapsUrl?: string | null; latitude: number; longitude: number }): string {
  if (place.googleMapsUrl) return place.googleMapsUrl;
  return `https://www.google.com/maps/dir/?api=1&destination=${place.latitude},${place.longitude}&travelmode=driving`;
}

export interface NearbyStoresQuery {
  lat: number;
  lng: number;
  /** Default 10, máximo 100. */
  radiusKm?: number;
  /** Default 20, máximo 50. */
  limit?: number;
}

/**
 * Vendedores cercanos a unas coordenadas (navigator.geolocation). Endpoint público: no
 * necesita token. Fuera de rango (radiusKm > 100, limit > 50) → 400 con message.
 */
export async function fetchNearbyStores({ lat, lng, radiusKm, limit }: NearbyStoresQuery): Promise<NearbyStore[]> {
  const params = new URLSearchParams({ lat: String(lat), lng: String(lng) });
  if (radiusKm != null) params.set("radiusKm", String(radiusKm));
  if (limit != null) params.set("limit", String(limit));
  const res = await fetchClient(`api/stores/nearby?${params.toString()}`, { requireAuth: false });
  if (!res.ok) {
    const detail = await readBackendMessage(res);
    throw new Error(detail || `No se pudieron cargar las tiendas cercanas (${res.status})`);
  }
  const data = await res.json();
  return Array.isArray(data) ? (data as NearbyStore[]) : [];
}

// ==================== RUTAS POR CALLES (OSRM, backend 7f6c09d) ====================

/** Medio de transporte de OSRM. */
export type TravelMode = "driving" | "walking" | "cycling";

/** Una tienda en la comparación de rutas, ya ordenada por el backend (rank 1 = la más rápida). */
export interface StoreRouteOption {
  rank: number;
  adminId: number;
  businessName: string;
  photo?: string | null;
  address?: string | null;
  latitude: number;
  longitude: number;
  activeProducts: number;
  straightLineKm: number;
  /** false = no hay camino por calles (van al final). */
  reachable: boolean;
  /** Si el backend lo manda; si no, se arma con lat/lng (googleMapsDirectionsUrl). */
  googleMapsUrl?: string | null;
  /** null si no hay camino o el servicio de rutas está caído. */
  distanceKm: number | null;
  durationMin: number | null;
  extraMinVsFastest: number | null;
}

export interface StoreRouteComparison {
  mode: TravelMode;
  /** false = OSRM caído: vienen por línea recta y sin tiempos. */
  routesAvailable: boolean;
  stores: StoreRouteOption[];
}

/** Ruta a una tienda con la línea para dibujar (GeoJSON: coordenadas [lng, lat], MapLibre las usa tal cual). */
export interface StoreRoute {
  adminId: number;
  businessName: string;
  address?: string | null;
  latitude: number;
  longitude: number;
  mode: TravelMode;
  distanceKm: number;
  durationMin: number;
  straightLineKm: number;
  geometry: { type: "LineString"; coordinates: [number, number][] };
  /** Google Maps con el travelmode del modo elegido (cycling → bicycling). */
  googleMapsUrl?: string | null;
}

/** Error de ruta con el status para dar un mensaje claro (404 sin ubicación, 422 sin camino, 503 servicio caído). */
export class StoreRouteError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "StoreRouteError";
  }
}

const ROUTE_ERROR_MESSAGES: Record<number, string> = {
  404: "Esta tienda ya no tiene ubicación.",
  422: "No encontramos un camino por calles hasta esta tienda.",
  503: "El servicio de rutas no responde. Intenta de nuevo en un momento.",
};

/**
 * Compara por tiempo las tiendas cercanas (GET /api/stores/routes/compare, público).
 * Sin `adminIds` usa el radio (máx 100 km) y `limit` (máx 25). Si OSRM está caído no falla:
 * `routesAvailable` viene en false y el orden es por línea recta.
 */
export async function compareStoreRoutes(
  { lat, lng, mode, radiusKm, limit = 25 }: { lat: number; lng: number; mode: TravelMode; radiusKm?: number; limit?: number },
  signal?: AbortSignal
): Promise<StoreRouteComparison> {
  const params = new URLSearchParams({ lat: String(lat), lng: String(lng), mode, limit: String(limit) });
  if (radiusKm != null) params.set("radiusKm", String(radiusKm));
  const res = await fetchClient(`api/stores/routes/compare?${params.toString()}`, { requireAuth: false, signal });
  if (!res.ok) {
    const detail = await readBackendMessage(res);
    throw new Error(detail || `No se pudieron comparar las tiendas (${res.status})`);
  }
  const data = (await res.json()) as Partial<StoreRouteComparison>;
  return { mode: data.mode ?? mode, routesAvailable: data.routesAvailable ?? false, stores: data.stores ?? [] };
}

/** Ruta por calles hasta una tienda (GET /api/stores/{adminId}/route, público). */
export async function fetchStoreRoute(
  adminId: number,
  { lat, lng, mode }: { lat: number; lng: number; mode: TravelMode },
  signal?: AbortSignal
): Promise<StoreRoute> {
  const params = new URLSearchParams({ lat: String(lat), lng: String(lng), mode });
  const res = await fetchClient(`api/stores/${adminId}/route?${params.toString()}`, { requireAuth: false, signal });
  if (!res.ok) {
    const fallback = ROUTE_ERROR_MESSAGES[res.status];
    const detail = fallback ? null : await readBackendMessage(res);
    throw new StoreRouteError(fallback ?? detail ?? `No se pudo calcular la ruta (${res.status})`, res.status);
  }
  return (await res.json()) as StoreRoute;
}

// ==================== RECORRIDO POR VARIAS TIENDAS (OSRM /trip) ====================

/** Máximo de tiendas por recorrido que acepta el backend. */
export const TRIP_MAX_STORES = 12;

export interface StoreTripStop {
  /** 1 = primera parada. */
  order: number;
  adminId: number;
  businessName: string;
  photo: string | null;
  address: string | null;
  latitude: number;
  longitude: number;
  /** Tramo desde el punto anterior (el cliente o la parada previa). */
  legDistanceKm: number;
  legDurationMin: number;
  /** Minutos acumulados al llegar a esta tienda. */
  arrivalMin: number;
}

export interface StoreTrip {
  mode: TravelMode;
  roundTrip: boolean;
  /** Totales (incluyen el regreso si `roundTrip`). */
  distanceKm: number;
  durationMin: number;
  /** Paradas ya en el orden que menos tarda. */
  stops: StoreTripStop[];
  returnLeg: { distanceKm: number; durationMin: number } | null;
  geometry: { type: "LineString"; coordinates: [number, number][] };
}

const TRIP_ERROR_MESSAGES: Record<number, string> = {
  422: "No encontramos un camino por calles que pase por todas esas tiendas.",
  503: "El servicio de rutas no responde. Intenta de nuevo en un momento.",
};

/**
 * Recorrido por varias tiendas en el orden que menos tarda (GET /api/stores/routes/trip, público).
 * `roundTrip` (default true) vuelve a la ubicación del cliente. 404 trae en el mensaje las tiendas
 * sin ubicación, así que ese se muestra tal cual.
 */
export async function fetchStoreTrip(
  { lat, lng, adminIds, mode, roundTrip = true }: { lat: number; lng: number; adminIds: number[]; mode: TravelMode; roundTrip?: boolean },
  signal?: AbortSignal
): Promise<StoreTrip> {
  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
    mode,
    adminIds: adminIds.slice(0, TRIP_MAX_STORES).join(","),
    roundTrip: String(roundTrip),
  });
  const res = await fetchClient(`api/stores/routes/trip?${params.toString()}`, { requireAuth: false, signal });
  if (!res.ok) {
    const fallback = TRIP_ERROR_MESSAGES[res.status];
    const detail = fallback ? null : await readBackendMessage(res);
    throw new StoreRouteError(fallback ?? detail ?? `No se pudo armar el recorrido (${res.status})`, res.status);
  }
  return (await res.json()) as StoreTrip;
}
