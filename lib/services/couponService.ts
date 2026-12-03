import { fetchClient } from "../api/httpClient"

const COUPONS_API = "api/cupons"
const SH_COUPONS_API = "api/sh-cupons"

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

/** Construye un mensaje de error legible con el mismo formato del resto del panel. */
async function couponError(prefix: string, res: Response): Promise<Error> {
  const detail = await readErrorDetail(res)
  return new Error(detail ? `${prefix}: ${detail}` : `${prefix}.`)
}

export interface ProductCouponRequest {
  cuponCode: string
  cuponDateLimit: string
  discount: number
  quantity: number
  productIds: number[]
  /** Opcional: null = vale desde ya; si viene, anterior a cuponDateLimit. */
  startDate?: string | null
}

/** Cupón de producto tal como lo devuelve el backend (CuponResponseDTO). */
export interface ProductCoupon {
  id: number
  cuponCode: string
  cuponDateLimit: string
  discount: number
  /** Usos restantes; null = ilimitado. */
  quantity: number | null
  active: boolean
  ownerId: number
  productIds: number[]
  startDate?: string | null
  /** true = cupón básico (toda la tienda, sin límite de usos, público). */
  appliesToAll?: boolean
}

export interface ShProductCouponRequest {
  shCuponCode: string
  cuponDateLimit: string
  discount: number
  quantity: number | null
  shProductIds: number[]
  startDate?: string | null
}

export interface ShProductCoupon {
  id: number
  shCuponCode: string
  cuponDateLimit: string
  discount: number
  quantity: number | null
  active: boolean
  ownerId: number
  shProductIds: number[]
  startDate?: string | null
  appliesToAll?: boolean
}

export interface ShCouponAssignment extends CouponAssignment {
  productId?: number
  productName?: string
}

export interface CouponAssignmentRequest {
  cuponId: number
  clientIds: number[]
  assignToAll: boolean
  /** Límite de usos por cliente (contrato V6). null = se usa el default del backend. */
  usageLimit?: number | null
}

/** Una fila de cupón asignado al cliente (una por producto al que aplica). */
export interface CouponAssignment {
  id: number
  clientId?: number
  clientName?: string
  clientEmail?: string
  cuponId: number
  cuponCode: string
  discount: number
  cuponDateLimit: string
  productId?: number
  productName?: string
  // Uso por cliente (endpoint /assignments, contrato V6).
  usageLimit?: number | null
  usedCount?: number
  usedQuantity?: number
  /** Usos restantes según el backend: null = ilimitado, 0 = agotado (se clampa a 0). */
  remainingUsage?: number | null
}

// ==================== CUPONES BÁSICOS (backend df7cef1) ====================
// Mismo body en los 3 tipos. Un básico aplica a toda la tienda (también a productos nuevos),
// sin límite de usos y público (1 uso por cliente): no lleva productos, cantidad ni clientes.
// 409 si el código ya existe, si se edita como básico un cupón avanzado o si se asigna/envía.

export type CouponKind = "product" | "secondhand" | "service"

export interface BasicCouponRequest {
  cuponCode: string
  /** LocalDateTime sin zona: "2026-12-05T00:00:00". */
  startDate: string
  endDate: string
  /** (0, 100] */
  discount: number
}

const BASIC_BASES: Record<CouponKind, string> = {
  product: COUPONS_API,
  secondhand: SH_COUPONS_API,
  service: "api/services-cupons",
}

/** POST {base}/basic. Devuelve el DTO del tipo con appliesToAll: true. */
export async function createBasicCoupon<T = unknown>(kind: CouponKind, payload: BasicCouponRequest): Promise<T> {
  const res = await fetchClient(`${BASIC_BASES[kind]}/basic`, { method: "POST", body: JSON.stringify(payload) })
  if (!res.ok) throw await couponError("No se pudo crear el cupón", res)
  return res.json()
}

/** PUT {base}/basic/{id}: edita sin volverlo avanzado (409 si el cupón ya es avanzado). */
export async function updateBasicCoupon<T = unknown>(kind: CouponKind, id: number, payload: BasicCouponRequest): Promise<T> {
  const res = await fetchClient(`${BASIC_BASES[kind]}/basic/${id}`, { method: "PUT", body: JSON.stringify(payload) })
  if (!res.ok) throw await couponError("No se pudo actualizar el cupón", res)
  return res.json()
}

/** "2026-12-05T10:30" (datetime-local) → "2026-12-05T10:30:00" (LocalDateTime de Spring). */
export function toLocalDateTime(value: string): string {
  return value.length === 16 ? `${value}:00` : value
}

/** Fecha local actual en formato datetime-local ("YYYY-MM-DDTHH:mm"). */
export function nowLocalInput(): string {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 16)
}

/** Programado = startDate en el futuro (el backend lo devuelve con active: false). */
export function isScheduled(startDate?: string | null): boolean {
  if (!startDate) return false
  const date = new Date(startDate)
  return !Number.isNaN(date.getTime()) && date.getTime() > Date.now()
}

export async function fetchMyCoupons(): Promise<ProductCoupon[]> {
  const res = await fetchClient(`${COUPONS_API}/my`)
  if (!res.ok) throw await couponError("No se pudieron cargar los cupones", res)
  return res.json()
}

/** Cupones asignados al cliente autenticado (requiere token CLIENT). */
/** Lista los clientes asignados a un cupón (admin). GET /api/cupons/{id}/assignments (o /api/sh-cupons si es SH). */
export async function fetchCouponAssignments(cuponId: number, kind: "product" | "secondhand" = "product"): Promise<CouponAssignment[]> {
  const base = kind === "secondhand" ? SH_COUPONS_API : COUPONS_API
  const res = await fetchClient(`${base}/${cuponId}/assignments`)
  if (!res.ok) throw await couponError("No se pudieron cargar los clientes del cupón", res)
  const data = await res.json()
  return Array.isArray(data) ? data : (data.content ?? [])
}

export async function fetchMyCouponAssignments(): Promise<CouponAssignment[]> {
  const res = await fetchClient(`${COUPONS_API}/assignments/my`)
  if (!res.ok) throw await couponError("No se pudieron cargar tus cupones", res)
  return res.json()
}

export async function createProductCoupon(
  payload: ProductCouponRequest,
): Promise<ProductCoupon> {
  const res = await fetchClient(COUPONS_API, {
    method: "POST",
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await couponError("No se pudo crear el cupón", res)
  return res.json()
}

export async function deleteProductCoupon(id: number): Promise<void> {
  const res = await fetchClient(`${COUPONS_API}/${id}`, { method: "DELETE" })
  if (!res.ok) throw await couponError("No se pudo eliminar el cupón", res)
}

/** Actualiza un cupón de producto ya creado. PUT /api/cupons/{id}. */
export async function updateProductCoupon(id: number, payload: ProductCouponRequest): Promise<ProductCoupon> {
  const res = await fetchClient(`${COUPONS_API}/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await couponError("No se pudo actualizar el cupón", res)
  return res.json()
}

export async function assignProductCoupon(payload: CouponAssignmentRequest): Promise<unknown> {
  const res = await fetchClient(`${COUPONS_API}/assign`, {
    method: "POST",
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await couponError("No se pudo asignar el cupón", res)
  return res.json()
}

/** Envía un cupón ya creado a un solo cliente (botón individual). POST /api/cupons/send. */
export async function sendCouponToClient(cuponId: number, clientId: number, usageLimit?: number | null): Promise<CouponAssignment[]> {
  const res = await fetchClient(`${COUPONS_API}/send`, {
    method: "POST",
    body: JSON.stringify({ clientId, cuponId, usageLimit: usageLimit ?? null }),
  })
  if (!res.ok) throw await couponError("No se pudo enviar el cupón", res)
  return res.json()
}

/** Borra una asignación individual de cupón a cliente. DELETE /api/cupons/assignments/{assignmentId} (o /api/sh-cupons/...). */
export async function deleteCouponAssignment(assignmentId: number, kind: "product" | "secondhand" = "product"): Promise<void> {
  const base = kind === "secondhand" ? SH_COUPONS_API : COUPONS_API
  const res = await fetchClient(`${base}/assignments/${assignmentId}`, { method: "DELETE" })
  if (!res.ok) throw await couponError("No se pudo eliminar la asignación", res)
}

/** Cambia el límite de usos de una asignación individual. PATCH /api/cupons/assignments/{assignmentId} (o /api/sh-cupons/...). */
export async function updateCouponAssignment(assignmentId: number, usageLimit: number, kind: "product" | "secondhand" = "product"): Promise<CouponAssignment> {
  const base = kind === "secondhand" ? SH_COUPONS_API : COUPONS_API
  const res = await fetchClient(`${base}/assignments/${assignmentId}`, {
    method: "PATCH",
    body: JSON.stringify({ usageLimit }),
  })
  if (!res.ok) throw await couponError("No se pudo actualizar el límite", res)
  return res.json()
}

/** Cambia el límite de usos de todas las asignaciones de un cupón. PATCH /api/cupons/assignments/cupon/{cuponId} (o /api/sh-cupons/...). */
export async function updateCouponAssignments(cuponId: number, usageLimit: number, kind: "product" | "secondhand" = "product"): Promise<CouponAssignment[]> {
  const base = kind === "secondhand" ? SH_COUPONS_API : COUPONS_API
  const res = await fetchClient(`${base}/assignments/cupon/${cuponId}`, {
    method: "PATCH",
    body: JSON.stringify({ usageLimit }),
  })
  if (!res.ok) throw await couponError("No se pudo actualizar el límite del cupón", res)
  const data = await res.json()
  return Array.isArray(data) ? data : (data.content ?? [])
}

export async function fetchMyShCoupons(): Promise<ShProductCoupon[]> {
  const res = await fetchClient(`${SH_COUPONS_API}/my`)
  if (!res.ok) throw await couponError("No se pudieron cargar los cupones SH", res)
  return res.json()
}

export async function fetchMyShCouponAssignments(): Promise<ShCouponAssignment[]> {
  const res = await fetchClient(`${SH_COUPONS_API}/assignments/my`)
  if (!res.ok) throw await couponError("No se pudieron cargar tus cupones SH", res)
  return res.json()
}

export async function createShProductCoupon(payload: ShProductCouponRequest): Promise<ShProductCoupon> {
  const res = await fetchClient(SH_COUPONS_API, { method: "POST", body: JSON.stringify(payload) })
  if (!res.ok) throw await couponError("No se pudo crear el cupón de segunda mano", res)
  return res.json()
}

export async function deleteShProductCoupon(id: number): Promise<void> {
  const res = await fetchClient(`${SH_COUPONS_API}/${id}`, { method: "DELETE" })
  if (!res.ok) throw await couponError("No se pudo eliminar el cupón de segunda mano", res)
}

export async function assignShProductCoupon(payload: CouponAssignmentRequest): Promise<unknown> {
  const res = await fetchClient(`${SH_COUPONS_API}/assign`, { method: "POST", body: JSON.stringify(payload) })
  if (!res.ok) throw await couponError("No se pudo asignar el cupón SH", res)
  return res.json()
}

/** Actualiza un cupón SH ya creado. PUT /api/sh-cupons/{id}. */
export async function updateShProductCoupon(id: number, payload: ShProductCouponRequest): Promise<ShProductCoupon> {
  const res = await fetchClient(`${SH_COUPONS_API}/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw await couponError("No se pudo actualizar el cupón SH", res)
  return res.json()
}

/** Envía un cupón SH ya creado a un cliente. No existe /send SH: se usa /assign con clientIds unitario. */
export async function sendShCouponToClient(cuponId: number, clientId: number, usageLimit?: number | null): Promise<ShCouponAssignment[]> {
  const res = await fetchClient(`${SH_COUPONS_API}/assign`, {
    method: "POST",
    body: JSON.stringify({ cuponId, clientIds: [clientId], assignToAll: false, usageLimit: usageLimit ?? null }),
  })
  if (!res.ok) throw await couponError("No se pudo enviar el cupón SH", res)
  return res.json()
}
