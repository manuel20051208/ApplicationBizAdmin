import { fetchClient } from "../api/httpClient"

/**
 * Contrataciones de profesionales (backend V27, `C:\ApiProject\docs\Endpoints API.md`,
 * sección "Contrataciones (CLIENT)"). Un cliente contrata a un profesional (que también
 * es cliente) y el profesional acepta, rechaza o completa.
 */

export type HireStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "COMPLETED" | "CANCELLED"

export interface Hire {
  id: number
  profileId: number
  professionalName: string | null
  professionalPhoto: string | null
  clientId: number
  clientName: string | null
  professionalServiceId: number | null
  serviceTitle: string | null
  description: string
  address: string | null
  latitude: number | null
  longitude: number | null
  scheduledFor: string | null
  agreedPrice: number | null
  /** Cupón de servicio usado al contratar (V31); null sin cupón. */
  cuponCode?: string | null
  /** % de descuento del cupón; null sin cupón. */
  discountPercent?: number | null
  /** agreedPrice con el descuento (2 decimales); null mientras no haya precio; = agreedPrice sin cupón. */
  finalPrice?: number | null
  status: HireStatus
  /** Quién canceló (p. ej. "CLIENT" o "PROFESSIONAL"), si aplica. */
  cancelledBy: string | null
  responseNote: string | null
  createdAt: string
  respondedAt: string | null
  completedAt: string | null
  cancelledAt: string | null
  reviewed: boolean
}

/** Página de Spring Data (página base 0, size 20 por defecto, máx 100). */
export interface HirePage {
  content: Hire[]
  totalPages: number
  totalElements: number
  size: number
  number: number
}

export interface CreateHireRequest {
  professionalServiceId?: number
  description: string
  address?: string
  latitude?: number
  longitude?: number
  /** ISO local, p. ej. "2026-12-10T09:00:00". No puede estar en el pasado. */
  scheduledFor?: string
  /** Cupón de servicio del ADMIN dueño del perfil (V31). Errores: 409 (no vale) o 403 (exclusivo, no asignado). */
  cuponCode?: string
}

/** Lo que cobra de verdad: el precio con descuento si hay cupón (para totales e ingresos). */
export function hireTotal(hire: Pick<Hire, "agreedPrice" | "finalPrice">): number | null {
  return hire.finalPrice ?? hire.agreedPrice ?? null
}

export interface ServiceCouponCheck {
  valid: boolean
  message: string | null
  discount: number | null
  cuponId: number | null
}

/**
 * Validar un cupón de servicio antes de contratar (`GET /api/services-cupons/validate/{ownerId}?code=`).
 * `ownerId` = adminId del profesional. Solo informa: la validación de verdad es al crear la contratación.
 */
export async function validateServiceCoupon(
  ownerId: number,
  code: string,
  professionalServiceId?: number
): Promise<ServiceCouponCheck> {
  const params = new URLSearchParams({ code: code.trim() })
  // Siendo CLIENT, el backend aplica las reglas por cliente (ya usado, exclusivo, agotado) y,
  // con el servicio, si el cupón aplica a ese servicio.
  if (professionalServiceId != null) params.set("professionalServiceId", String(professionalServiceId))
  const res = await fetchClient(`api/services-cupons/validate/${ownerId}?${params}`)
  if (!res.ok) throw await hireError("No se pudo validar el cupón", res)
  const data = (await res.json()) as Partial<ServiceCouponCheck>
  return {
    valid: Boolean(data.valid),
    message: data.message ?? null,
    discount: data.discount != null ? Number(data.discount) : null,
    cuponId: data.cuponId ?? null,
  }
}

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

async function hireError(prefix: string, res: Response): Promise<Error> {
  const detail = await readErrorDetail(res)
  return new Error(detail ? `${prefix}: ${detail}` : `${prefix}.`)
}

function listParams(status: HireStatus | undefined, page: number, size: number) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  if (status) params.set("status", status)
  return params.toString()
}

/** Contrataciones que hice como cliente. */
export async function fetchMyHires(status?: HireStatus, page = 0, size = 20): Promise<HirePage> {
  const res = await fetchClient(`api/hires/my?${listParams(status, page, size)}`)
  if (!res.ok) throw await hireError("No se pudieron cargar tus contrataciones", res)
  return res.json()
}

/** Contrataciones que me llegaron como profesional (desde 2026-12-04: rol ADMIN con módulo SERVICIOS). */
export async function fetchIncomingHires(status?: HireStatus, page = 0, size = 20): Promise<HirePage> {
  const res = await fetchClient(`api/hires/incoming?${listParams(status, page, size)}`)
  if (!res.ok) throw await hireError("No se pudieron cargar las solicitudes recibidas", res)
  return res.json()
}

export async function fetchHire(id: number): Promise<Hire> {
  const res = await fetchClient(`api/hires/${id}`)
  if (!res.ok) throw await hireError("No se pudo cargar la contratación", res)
  return res.json()
}

/** Contratar a un profesional: queda en PENDING. */
export async function createHire(profileId: number, request: CreateHireRequest): Promise<Hire> {
  const res = await fetchClient(`api/professionals/${profileId}/hires`, {
    method: "POST",
    body: JSON.stringify(request),
  })
  if (!res.ok) throw await hireError("No se pudo enviar la contratación", res)
  return res.json()
}

async function postAction(id: number, action: string, body: object | undefined, prefix: string): Promise<Hire> {
  const res = await fetchClient(`api/hires/${id}/${action}`, {
    method: "POST",
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw await hireError(prefix, res)
  return res.json()
}

/** Solo el profesional. */
export function acceptHire(id: number, body: { agreedPrice?: number; note?: string } = {}) {
  return postAction(id, "accept", body, "No se pudo aceptar")
}

/** Solo el profesional. */
export function rejectHire(id: number, body: { note?: string } = {}) {
  return postAction(id, "reject", body, "No se pudo rechazar")
}

/** Solo el profesional, desde ACCEPTED. */
export function completeHire(id: number) {
  return postAction(id, "complete", undefined, "No se pudo marcar como completada")
}

/** Cliente o profesional, desde PENDING o ACCEPTED. */
export function cancelHire(id: number, body: { note?: string } = {}) {
  return postAction(id, "cancel", body, "No se pudo cancelar")
}

/** Solo quien contrató, solo COMPLETED y una vez. */
export async function reviewHire(id: number, body: { rating: number; comment?: string }): Promise<void> {
  const res = await fetchClient(`api/hires/${id}/review`, {
    method: "POST",
    body: JSON.stringify(body),
  })
  if (!res.ok) throw await hireError("No se pudo publicar la reseña", res)
}

/** Todas las recibidas (recorre las páginas, máx. `maxPages` de 100). Para el dashboard calculado en el front. */
export async function fetchAllIncomingHires(maxPages = 10): Promise<Hire[]> {
  const all: Hire[] = []
  for (let page = 0; page < maxPages; page++) {
    const data = await fetchIncomingHires(undefined, page, 100)
    const content = Array.isArray(data.content) ? data.content : []
    all.push(...content)
    if (page + 1 >= (data.totalPages || 1) || content.length === 0) break
  }
  return all
}
