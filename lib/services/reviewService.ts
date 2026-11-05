import { fetchClient } from "../api/httpClient"

const REVIEWS_API = "api/product-reviews"

/** Reseña tal como la devuelve ProductReviewResponseDTO. */
export interface ProductReview {
  id: number
  productId: number
  productName: string | null
  clientId: number
  clientName: string | null
  stars: number
  reviews: string
  createdAt: string
  updatedAt: string | null
}

/** Página de Spring Data (Page<ProductReviewResponseDTO>). */
export interface ProductReviewPage {
  content: ProductReview[]
  totalPages: number
  totalElements: number
  size: number
  number: number
  first: boolean
  last: boolean
  numberOfElements: number
  empty: boolean
}

/** ProductReviewSummaryDTO: promedio (2 decimales) y total de reseñas. */
export interface ProductReviewSummary {
  productId: number
  averageStars: number
  totalReviews: number
}

export interface ProductReviewRequest {
  /** Solo se usa al crear; en el PUT el backend lo ignora. */
  productId?: number
  stars?: number
  reviews?: string
}

/** Extrae el mensaje del backend desde un body de error (JSON o texto plano). */
async function readErrorDetail(res: Response): Promise<string | null> {
  let raw = ""
  try {
    raw = await res.text()
  } catch {
    return null
  }
  if (!raw.trim()) return null
  try {
    const body = JSON.parse(raw)
    if (typeof body === "string") return body.trim()
    if (body && typeof body === "object") {
      const data = body as Record<string, unknown>
      const hit = ["message", "error", "detail", "reason"].find(
        (key) => typeof data[key] === "string" && String(data[key]).trim().length > 0
      )
      if (hit) return String(data[hit]).trim()
    }
    return null
  } catch {
    return raw.trim()
  }
}

async function reviewError(prefix: string, res: Response): Promise<Error> {
  const detail = await readErrorDetail(res)
  return new Error(detail ? `${prefix}: ${detail}` : `${prefix}.`)
}

/**
 * Reseñas paginadas de un producto (lectura pública).
 * El backend limita `size` a 50.
 */
export async function fetchProductReviews(
  productId: number,
  page = 0,
  size = 10
): Promise<ProductReviewPage> {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  const res = await fetchClient(
    `${REVIEWS_API}/product/${productId}?${params.toString()}`,
    { requireAuth: false }
  )
  if (!res.ok) throw await reviewError("No se pudieron cargar las reseñas", res)
  return res.json()
}

/** Promedio de estrellas y total de reseñas de un producto (lectura pública). */
export async function fetchProductReviewSummary(
  productId: number
): Promise<ProductReviewSummary> {
  const res = await fetchClient(`${REVIEWS_API}/product/${productId}/summary`, {
    requireAuth: false,
  })
  if (!res.ok) throw await reviewError("No se pudo cargar el resumen de reseñas", res)
  return res.json()
}

/** Reseñas del cliente autenticado (requiere sesión CLIENT). */
export async function fetchMyReviews(page = 0, size = 10): Promise<ProductReviewPage> {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  const res = await fetchClient(`${REVIEWS_API}/my?${params.toString()}`)
  if (!res.ok) throw await reviewError("No se pudieron cargar tus reseñas", res)
  return res.json()
}

/** Una reseña puntual (lectura pública). 404 si no existe. */
export async function fetchProductReview(reviewId: number): Promise<ProductReview> {
  const res = await fetchClient(`${REVIEWS_API}/${reviewId}`, { requireAuth: false })
  if (!res.ok) throw await reviewError("No se pudo cargar la reseña", res)
  return res.json()
}

/** Crea una reseña. Solo CLIENT y solo si compró el producto. */
export async function createProductReview(
  request: ProductReviewRequest
): Promise<ProductReview> {
  const res = await fetchClient(REVIEWS_API, {
    method: "POST",
    body: JSON.stringify(request),
  })
  if (!res.ok) throw await reviewError("No se pudo publicar la reseña", res)
  return res.json()
}

/** Edita la reseña del autor. Envía solo lo que cambia. */
export async function updateProductReview(
  reviewId: number,
  request: Omit<ProductReviewRequest, "productId">
): Promise<ProductReview> {
  const res = await fetchClient(`${REVIEWS_API}/${reviewId}`, {
    method: "PUT",
    body: JSON.stringify(request),
  })
  if (!res.ok) throw await reviewError("No se pudo actualizar la reseña", res)
  return res.json()
}

/** Borra la reseña del autor. 204 sin contenido. */
export async function deleteProductReview(reviewId: number): Promise<void> {
  const res = await fetchClient(`${REVIEWS_API}/${reviewId}`, { method: "DELETE" })
  if (!res.ok) throw await reviewError("No se pudo eliminar la reseña", res)
}
