import { fetchClient } from "../api/httpClient";
import { readBackendMessage } from "../api-errors";

const FAVORITES_API = "api/favorites";

/** Ids de los productos favoritos del cliente (GET /api/favorites/my/ids, solo CLIENT). */
export async function fetchFavoriteIds(): Promise<number[]> {
  const res = await fetchClient(`${FAVORITES_API}/my/ids`, { method: "GET" });
  if (!res.ok) {
    const detail = await readBackendMessage(res);
    throw new Error(detail || `No se pudieron cargar tus favoritos (${res.status})`);
  }
  const data = await res.json();
  return Array.isArray(data) ? data.map(Number).filter(Number.isFinite) : [];
}

/** Marca un producto como favorito. Idempotente: 201 si se creó, 204 si ya lo era. */
export async function addFavorite(productId: number): Promise<void> {
  const res = await fetchClient(`${FAVORITES_API}/${productId}`, { method: "PUT" });
  if (!res.ok) {
    const detail = await readBackendMessage(res);
    throw new Error(detail || `No se pudo guardar el favorito (${res.status})`);
  }
}

/** Quita un producto de favoritos. Idempotente (204). */
export async function removeFavorite(productId: number): Promise<void> {
  const res = await fetchClient(`${FAVORITES_API}/${productId}`, { method: "DELETE" });
  if (!res.ok) {
    const detail = await readBackendMessage(res);
    throw new Error(detail || `No se pudo quitar el favorito (${res.status})`);
  }
}

/** Favorito con datos del producto (GET /api/favorites/my). */
export interface FavoriteProduct {
  productId: number;
  name: string;
  price: number;
  category: string;
  stock: number;
  active: boolean;
  storeId: number;
  imageUrl?: string | null;
  addedAt: string;
}

export interface FavoritePage {
  content: FavoriteProduct[];
  totalPages: number;
  totalElements: number;
  number: number;
}

/** Mis favoritos paginados, más recientes primero (page base 0). */
export async function fetchMyFavorites(page = 0, size = 12): Promise<FavoritePage> {
  const res = await fetchClient(`${FAVORITES_API}/my?page=${page}&size=${size}`, { method: "GET" });
  if (!res.ok) {
    const detail = await readBackendMessage(res);
    throw new Error(detail || `No se pudieron cargar tus favoritos (${res.status})`);
  }
  const data = await res.json();
  // Spring serializa la página plana o como { content, page: {...} } (via_dto).
  const meta = data.page ?? data;
  return {
    content: (data.content ?? []).map((f: FavoriteProduct) => ({ ...f, price: Number(f.price) })),
    totalPages: Number(meta.totalPages ?? 1),
    totalElements: Number(meta.totalElements ?? 0),
    number: Number(meta.number ?? page),
  };
}
