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
