import { fetchClient } from "../api/httpClient";
import { readBackendMessage } from "../api-errors";

// ==================== BÚSQUEDA DE PRODUCTOS (backend 943dcc1) ====================
// Públicos (sin token). Nuevos y segunda mano juntos: los ids de las dos tablas chocan, así que
// el enlace se arma con productType + productId (ver productSearchHref).

export type SearchProductType = "NEW" | "SECOND_HAND";

export interface ProductSearchResult {
  productType: SearchProductType;
  productId: number;
  name: string;
  category?: string | null;
  description?: string | null;
  price: number;
  stock: number;
  imageUrl?: string | null;
  adminId: number;
  businessName?: string | null;
  /** 0..1 */
  score: number;
  matchedBy: "SEMANTIC" | "TEXT" | "BOTH";
}

export interface ProductSearchResponse {
  query: string;
  /** "TEXT" mientras el backend no tenga pgvector activo; el contrato no cambia. */
  mode: "HYBRID" | "TEXT";
  results: ProductSearchResult[];
}

/** Tienda del radio que tiene lo buscado (GET /api/search/nearby), ya ordenada por relevancia × cercanía. */
export interface NearbySearchStore {
  adminId: number;
  businessName: string;
  photo?: string | null;
  address?: string | null;
  /** Puede ser null: entonces no hay botón "Llamar". */
  phone?: string | null;
  latitude: number;
  longitude: number;
  distanceKm: number;
  relevance: number;
  rankScore: number;
  matchedProducts: ProductSearchResult[];
  /** Cuántos productos de la tienda coinciden (no solo los `productsPerStore` mostrados). Backend 2026-12-04. */
  totalMatches?: number;
  /** Categorías que coinciden, la más frecuente primero. Backend 2026-12-04. */
  matchedCategories?: string[];
  /** "Cómo llegar" en Google Maps (backend f865861). */
  googleMapsUrl?: string | null;
}

/** Filtro de tipo en /search/nearby y /search/products (default ALL). */
export type SearchProductTypeFilter = SearchProductType | "ALL";

export const SEARCH_MIN_QUERY = 2;
export const SEARCH_MAX_QUERY = 200;

/**
 * Enlace al detalle según el tipo (los ids de nuevos y segunda mano pueden repetirse).
 * Segunda mano no tiene página de detalle propia (se abre en un diálogo dentro del listado),
 * así que por ahora lleva a /portal/segunda-mano.
 */
export function productSearchHref(result: Pick<ProductSearchResult, "productType" | "productId">): string {
  return result.productType === "SECOND_HAND" ? "/portal/segunda-mano" : `/portal/producto/${result.productId}`;
}

async function readOrThrow<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) {
    const detail = await readBackendMessage(res);
    throw new Error(detail || `${fallback} (${res.status})`);
  }
  return (await res.json()) as T;
}

/** GET /api/search/products?q=&limit= — q 2..200 caracteres, limit 1..50 (default 20). */
export async function searchProducts(
  q: string,
  { limit, productType, category, signal }: { limit?: number; productType?: SearchProductTypeFilter; category?: string; signal?: AbortSignal } = {}
): Promise<ProductSearchResponse> {
  const params = new URLSearchParams({ q: q.trim() });
  if (productType && productType !== "ALL") params.set("productType", productType);
  if (category?.trim()) params.set("category", category.trim());
  if (limit != null) params.set("limit", String(limit));
  const res = await fetchClient(`api/search/products?${params.toString()}`, { requireAuth: false, signal });
  const data = await readOrThrow<ProductSearchResponse>(res, "No se pudo buscar");
  return { query: data?.query ?? q, mode: data?.mode ?? "TEXT", results: Array.isArray(data?.results) ? data.results : [] };
}

export interface NearbySearchQuery {
  q: string;
  lat: number;
  lng: number;
  /** Default 10, máximo 100. */
  radiusKm?: number;
  /** 1..25, default 10. */
  limit?: number;
  /** 1..10, default 3. */
  productsPerStore?: number;
  /** NEW | SECOND_HAND | ALL (default ALL). Valor inválido = 400. */
  productType?: SearchProductTypeFilter;
  /** Filtro exacto de categoría, sin distinguir mayúsculas. */
  category?: string;
  signal?: AbortSignal;
}

/** GET /api/search/nearby — "lo que busco, cerca de mí". Para "ir" usar fetchStoreRoute(adminId). */
export async function searchNearby({ q, lat, lng, radiusKm, limit, productsPerStore, productType, category, signal }: NearbySearchQuery): Promise<NearbySearchStore[]> {
  const params = new URLSearchParams({ q: q.trim(), lat: String(lat), lng: String(lng) });
  if (productType && productType !== "ALL") params.set("productType", productType);
  if (category?.trim()) params.set("category", category.trim());
  if (radiusKm != null) params.set("radiusKm", String(radiusKm));
  if (limit != null) params.set("limit", String(limit));
  if (productsPerStore != null) params.set("productsPerStore", String(productsPerStore));
  const res = await fetchClient(`api/search/nearby?${params.toString()}`, { requireAuth: false, signal });
  const data = await readOrThrow<NearbySearchStore[]>(res, "No se pudo buscar cerca de ti");
  return Array.isArray(data) ? data : [];
}

/** POST /api/search/reindex (solo ADMIN) → 202 { semanticSearch, message }. Normalmente no hace falta. */
export async function reindexProductSearch(): Promise<{ semanticSearch: boolean; message: string }> {
  const res = await fetchClient("api/search/reindex", { method: "POST" });
  return readOrThrow(res, "No se pudo reindexar la búsqueda");
}
