import { fetchClient } from "../api/httpClient"

const SERVICES_API = "api/services"
const SERVICE_COUPONS_API = "api/services-cupons"

/** Mensaje del backend (`message`/`error`/`detail`) o texto plano. */
async function apiError(prefix: string, res: Response): Promise<Error> {
  let detail = ""
  try {
    const raw = await res.text()
    try {
      const body = JSON.parse(raw) as Record<string, unknown> | string
      if (typeof body === "string") detail = body
      else detail = String(body.message ?? body.error ?? body.detail ?? "")
    } catch {
      detail = raw
    }
  } catch {
    // sin cuerpo
  }
  detail = detail.trim()
  return new Error(detail ? `${prefix}: ${detail}` : `${prefix}.`)
}

/** Lista que el backend puede devolver como array o como Page (paginación opcional). */
function asList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[]
  if (data && typeof data === "object" && Array.isArray((data as { content?: unknown }).content)) {
    return (data as { content: T[] }).content
  }
  return []
}

// ==================== SERVICIOS (/api/services) ====================

/** ServiceResponseDTO. */
export interface ServiceOffered {
  id: number
  nameOfService: string
  valueOfService: number
  descriptionOfService: string | null
  userAdminId: number | null
  /** V29: misma tabla que las ofertas del profesional. HOUR | JOB | VISIT (default JOB). */
  priceUnit?: "HOUR" | "JOB" | "VISIT" | null
}

/** ServiceRequestDTO. */
export interface ServiceRequest {
  nameOfService: string
  valueOfService: number
  descriptionOfService: string
  /** V29, opcional (default JOB). */
  priceUnit?: "HOUR" | "JOB" | "VISIT"
}

/** Servicios del admin autenticado. GET /api/services/my. */
export async function fetchMyServices(): Promise<ServiceOffered[]> {
  const res = await fetchClient(`${SERVICES_API}/my`)
  if (!res.ok) throw await apiError("No se pudieron cargar los servicios", res)
  return asList<ServiceOffered>(await res.json())
}

/** Catálogo público de servicios de una tienda. GET /api/services/catalog/{ownerId}?search=. */
export async function fetchServiceCatalog(ownerId: number, search?: string): Promise<ServiceOffered[]> {
  const params = new URLSearchParams()
  if (search?.trim()) params.set("search", search.trim())
  const query = params.toString()
  const res = await fetchClient(`${SERVICES_API}/catalog/${ownerId}${query ? `?${query}` : ""}`, { requireAuth: false })
  if (!res.ok) throw await apiError("No se pudieron cargar los servicios de la tienda", res)
  return asList<ServiceOffered>(await res.json())
}

export async function createService(payload: ServiceRequest): Promise<ServiceOffered> {
  const res = await fetchClient(SERVICES_API, { method: "POST", body: JSON.stringify(payload) })
  if (!res.ok) throw await apiError("No se pudo crear el servicio", res)
  return res.json()
}

export async function updateService(id: number, payload: ServiceRequest): Promise<ServiceOffered> {
  const res = await fetchClient(`${SERVICES_API}/${id}`, { method: "PUT", body: JSON.stringify(payload) })
  if (!res.ok) throw await apiError("No se pudo actualizar el servicio", res)
  return res.json()
}

export async function deleteService(id: number): Promise<void> {
  const res = await fetchClient(`${SERVICES_API}/${id}`, { method: "DELETE" })
  if (!res.ok) throw await apiError("No se pudo eliminar el servicio", res)
}

// ==================== CUPONES DE SERVICIOS (/api/services-cupons) ====================

/** ServiceCuponResponseDTO. El cupón aplica a todos los servicios del admin. */
export interface ServiceCoupon {
  id: number
  serviceCuponCode: string
  cuponDateLimit: string
  /** Porcentaje 0..100. */
  discount: number
  /** null en cupones básicos (sin límite de usos). */
  quantity: number | null
  active: boolean
  ownerId: number
  startDate?: string | null
  /** true = cupón básico (toda la tienda, sin límite, público). */
  appliesToAll?: boolean
}

/** ServiceCuponRequestDTO (avanzado). Sin serviceIds: el backend lo quitó (no se guardaba). */
export interface ServiceCouponRequest {
  serviceCuponCode: string
  cuponDateLimit: string
  discount: number
  quantity: number
  /** Opcional: null = vale desde ya. */
  startDate?: string | null
}

/** ServiceCuponToClientResponseDTO: una fila por cliente y servicio. */
export interface ServiceCouponAssignment {
  id: number
  clientId: number
  clientName?: string
  clientEmail?: string
  cuponId: number
  cuponCode: string
  discount: number
  cuponDateLimit: string
  serviceId: number
  serviceName?: string
  usageLimit?: number | null
}

/** CouponAssignmentResponseDTO (con usos) de GET /{cuponId}/assignments. */
export interface ServiceCouponUsageRow {
  id: number
  clientId?: number
  clientName?: string
  clientEmail?: string
  usageLimit?: number | null
  usedCount?: number
  remainingUsage?: number | null
  serviceName?: string
  productName?: string
}

export async function fetchMyServiceCoupons(): Promise<ServiceCoupon[]> {
  const res = await fetchClient(`${SERVICE_COUPONS_API}/my`)
  if (!res.ok) throw await apiError("No se pudieron cargar los cupones de servicios", res)
  return asList<ServiceCoupon>(await res.json())
}

export async function createServiceCoupon(payload: ServiceCouponRequest): Promise<ServiceCoupon> {
  const res = await fetchClient(SERVICE_COUPONS_API, { method: "POST", body: JSON.stringify(payload) })
  if (!res.ok) throw await apiError("No se pudo crear el cupón", res)
  return res.json()
}

export async function updateServiceCoupon(id: number, payload: ServiceCouponRequest): Promise<ServiceCoupon> {
  const res = await fetchClient(`${SERVICE_COUPONS_API}/${id}`, { method: "PUT", body: JSON.stringify(payload) })
  if (!res.ok) throw await apiError("No se pudo actualizar el cupón", res)
  return res.json()
}

export async function deleteServiceCoupon(id: number): Promise<void> {
  const res = await fetchClient(`${SERVICE_COUPONS_API}/${id}`, { method: "DELETE" })
  if (!res.ok) throw await apiError("No se pudo eliminar el cupón", res)
}

/** Asigna a varios clientes o a todos. usageLimit es obligatorio (> 0). POST /assign. */
export async function assignServiceCoupon(payload: {
  cuponId: number
  clientIds: number[]
  assignToAll: boolean
  usageLimit: number
}): Promise<ServiceCouponAssignment[]> {
  const res = await fetchClient(`${SERVICE_COUPONS_API}/assign`, { method: "POST", body: JSON.stringify(payload) })
  if (!res.ok) throw await apiError("No se pudo asignar el cupón", res)
  return asList<ServiceCouponAssignment>(await res.json())
}

/** Envía el cupón a un cliente. POST /send. */
export async function sendServiceCoupon(cuponId: number, clientId: number, usageLimit: number): Promise<ServiceCouponAssignment[]> {
  const res = await fetchClient(`${SERVICE_COUPONS_API}/send`, {
    method: "POST",
    body: JSON.stringify({ cuponId, clientId, usageLimit }),
  })
  if (!res.ok) throw await apiError("No se pudo enviar el cupón", res)
  return asList<ServiceCouponAssignment>(await res.json())
}

/** Clientes de un cupón con sus usos. GET /{cuponId}/assignments. */
export async function fetchServiceCouponUsage(cuponId: number): Promise<ServiceCouponUsageRow[]> {
  const res = await fetchClient(`${SERVICE_COUPONS_API}/${cuponId}/assignments`)
  if (!res.ok) throw await apiError("No se pudieron cargar los clientes del cupón", res)
  return asList<ServiceCouponUsageRow>(await res.json())
}

export async function deleteServiceCouponAssignment(assignmentId: number): Promise<void> {
  const res = await fetchClient(`${SERVICE_COUPONS_API}/assignments/${assignmentId}`, { method: "DELETE" })
  if (!res.ok) throw await apiError("No se pudo quitar el cupón al cliente", res)
}

/** Quita el cupón a todos los clientes. DELETE /assignments/cupon/{cuponId}. */
export async function deleteAllServiceCouponAssignments(cuponId: number): Promise<void> {
  const res = await fetchClient(`${SERVICE_COUPONS_API}/assignments/cupon/${cuponId}`, { method: "DELETE" })
  if (!res.ok) throw await apiError("No se pudo quitar el cupón a los clientes", res)
}

/** Cupones de servicios asignados al cliente autenticado. GET /assignments/my (CLIENT). */
export async function fetchMyServiceCouponAssignments(): Promise<ServiceCouponAssignment[]> {
  const res = await fetchClient(`${SERVICE_COUPONS_API}/assignments/my`)
  if (!res.ok) throw await apiError("No se pudieron cargar tus cupones de servicios", res)
  return asList<ServiceCouponAssignment>(await res.json())
}
