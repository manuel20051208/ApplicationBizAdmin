import { fetchClient } from "../api/httpClient"
import { readBackendMessage } from "../api-errors"

/**
 * Profesionales (backend V27). Contrato: `C:\ApiProject\docs\Endpoints API.md`,
 * sección "Profesionales y contrataciones". Un profesional es una cuenta CLIENT que activa
 * su perfil y otros clientes lo contratan (ver hireService.ts para las contrataciones).
 * Lectura pública (nearby, ficha, trust, reviews, stats) sin token; `/me` requiere CLIENT.
 */

export type PriceUnit = "HOUR" | "JOB" | "VISIT"

export const PRICE_UNIT_LABEL: Record<PriceUnit, string> = {
  HOUR: "por hora",
  JOB: "por trabajo",
  VISIT: "por visita",
}

export type TrustBadge =
  | "VERIFIED_EMAIL"
  | "TOP_RATED"
  | "FAST_RESPONSE"
  | "RECURRING_CLIENTS"
  | "EXPERIENCED"
  | "NEW_PROFESSIONAL"

export const TRUST_BADGE_LABEL: Record<TrustBadge, string> = {
  VERIFIED_EMAIL: "Correo verificado",
  TOP_RATED: "Muy bien calificado",
  FAST_RESPONSE: "Responde rápido",
  RECURRING_CLIENTS: "Clientes que repiten",
  EXPERIENCED: "Con experiencia",
  NEW_PROFESSIONAL: "Nuevo",
}

/** Servicio ofrecido por el profesional. */
export interface Offering {
  id: number
  title: string
  description: string | null
  priceFrom: number | null
  priceUnit: PriceUnit | null
}

export interface OfferingRequest {
  title: string
  description?: string | null
  priceFrom?: number | null
  priceUnit?: PriceUnit | null
}

/** Estadísticas de confianza de un profesional. Tasas 0..1 o null. */
export interface Trust {
  profileId: number
  ratingAverage: number | null
  ratingCount: number
  bayesianRating: number | null
  /** Claves "1".."5" → cantidad. */
  ratingDistribution: Record<string, number>
  completedJobs: number
  totalHires: number
  uniqueClients: number
  repeatClients: number
  repeatClientRate: number | null
  acceptanceRate: number | null
  completionRate: number | null
  cancellationRate: number | null
  medianResponseMinutes: number | null
  memberSince: string | null
  emailVerified: boolean
  /** 0..100 */
  trustScore: number
  badges: TrustBadge[]
}

/** Ficha completa (GET /professionals/{id} y /professionals/me). */
export interface ProfessionalProfile {
  id: number
  clientId: number
  displayName: string
  headline: string
  bio: string | null
  category: string
  skills: string[]
  yearsExperience: number | null
  hourlyRate: number | null
  photo: string | null
  phone: string | null
  address: string | null
  latitude: number
  longitude: number
  serviceRadiusKm: number
  available: boolean
  active: boolean
  createdAt: string
  services: Offering[]
  trust?: Trust | null
}

/** PUT /professionals/me: crea (201) o actualiza (200). `photo: null` conserva la foto, `""` la quita. */
export interface ProfessionalProfileRequest {
  displayName: string
  headline: string
  bio?: string | null
  category: string
  skills?: string[]
  yearsExperience?: number | null
  hourlyRate?: number | null
  photo?: string | null
  phone?: string | null
  address?: string | null
  latitude: number
  longitude: number
  /** Default 10, máx 100. */
  serviceRadiusKm?: number | null
  /** Default true. */
  available?: boolean
}

/** Resultado de GET /professionals/nearby. */
export interface NearbyProfessional {
  profileId: number
  displayName: string
  headline: string | null
  category: string | null
  photo: string | null
  phone: string | null
  address: string | null
  latitude: number
  longitude: number
  distanceKm: number
  serviceRadiusKm: number
  withinServiceArea: boolean
  available: boolean
  hourlyRate: number | null
  ratingAverage: number | null
  ratingCount: number
  completedJobs: number
  relevance: number
  rankScore: number
  matchedBy: "SEMANTIC" | "TEXT" | "BOTH" | null
  services: Offering[]
}

export interface NearbyProfessionalsResponse {
  query: string
  mode: "HYBRID" | "TEXT"
  results: NearbyProfessional[]
}

export interface NearbyProfessionalsQuery {
  q?: string
  lat: number
  lng: number
  /** Default 10, máx 100. */
  radiusKm?: number
  /** Default 10, máx 25. */
  limit?: number
  category?: string
  availableOnly?: boolean
  /** 1..5; excluye a los que no tienen reseñas. */
  minRating?: number
  signal?: AbortSignal
}

export interface ProfessionalReview {
  id: number
  hireId: number
  profileId: number
  clientId: number
  clientName: string | null
  clientPhoto: string | null
  serviceTitle: string | null
  rating: number
  comment: string | null
  createdAt: string
}

export interface ProfessionalReviewPage {
  content: ProfessionalReview[]
  totalPages: number
  totalElements: number
  size: number
  number: number
}

export interface ProfessionalStats {
  activeProfessionals: number
  availableNow: number
  completedJobs: number
  completedJobsLast30Days: number
  totalReviews: number
  averageRating: number | null
  satisfactionRate: number | null
  medianResponseMinutes: number | null
  repeatHireRate: number | null
  topCategories: { category: string; professionals: number; completedJobs: number; averageRating: number | null }[]
}

/** Error con el código HTTP, para distinguir p. ej. 404 "aún no tengo perfil". */
export class ProfessionalApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function readOrThrow<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) {
    const detail = await readBackendMessage(res)
    throw new ProfessionalApiError(detail || `${fallback} (${res.status})`, res.status)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

// ==================== Público ====================

export async function searchNearbyProfessionals({
  q,
  lat,
  lng,
  radiusKm,
  limit,
  category,
  availableOnly,
  minRating,
  signal,
}: NearbyProfessionalsQuery): Promise<NearbyProfessionalsResponse> {
  const params = new URLSearchParams({ lat: String(lat), lng: String(lng) })
  if (q?.trim()) params.set("q", q.trim())
  if (radiusKm != null) params.set("radiusKm", String(radiusKm))
  if (limit != null) params.set("limit", String(limit))
  if (category?.trim()) params.set("category", category.trim())
  if (availableOnly) params.set("availableOnly", "true")
  if (minRating != null) params.set("minRating", String(minRating))
  const res = await fetchClient(`api/professionals/nearby?${params.toString()}`, { requireAuth: false, signal })
  const data = await readOrThrow<NearbyProfessionalsResponse>(res, "No se pudieron buscar profesionales")
  return {
    query: data?.query ?? q ?? "",
    mode: data?.mode ?? "TEXT",
    results: Array.isArray(data?.results) ? data.results : [],
  }
}

export async function fetchProfessionalStats(): Promise<ProfessionalStats> {
  const res = await fetchClient("api/professionals/stats", { requireAuth: false })
  return readOrThrow(res, "No se pudieron cargar las estadísticas")
}

export async function fetchProfessional(id: number): Promise<ProfessionalProfile> {
  const res = await fetchClient(`api/professionals/${id}`, { requireAuth: false })
  return readOrThrow(res, "No se pudo cargar el profesional")
}

export async function fetchProfessionalTrust(id: number): Promise<Trust> {
  const res = await fetchClient(`api/professionals/${id}/trust`, { requireAuth: false })
  return readOrThrow(res, "No se pudo cargar la confianza")
}

export async function fetchProfessionalReviews(id: number, page = 0, size = 10): Promise<ProfessionalReviewPage> {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  const res = await fetchClient(`api/professionals/${id}/reviews?${params.toString()}`, { requireAuth: false })
  return readOrThrow(res, "No se pudieron cargar las reseñas")
}

// ==================== Mi perfil (CLIENT) ====================

/** Mi perfil, o null si todavía no soy profesional (404). */
export async function fetchMyProfessionalProfile(): Promise<ProfessionalProfile | null> {
  const res = await fetchClient("api/professionals/me")
  if (res.status === 404) return null
  return readOrThrow(res, "No se pudo cargar tu perfil profesional")
}

export async function saveMyProfessionalProfile(request: ProfessionalProfileRequest): Promise<ProfessionalProfile> {
  const res = await fetchClient("api/professionals/me", { method: "PUT", body: JSON.stringify(request) })
  return readOrThrow(res, "No se pudo guardar tu perfil profesional")
}

/** Desactiva el perfil (204). */
export async function deactivateMyProfessionalProfile(): Promise<void> {
  const res = await fetchClient("api/professionals/me", { method: "DELETE" })
  await readOrThrow<void>(res, "No se pudo desactivar tu perfil")
}

/** PATCH multipart con el campo "photo" (solo imágenes). 400 vacío/no imagen, 404 sin perfil, 413 muy grande. */
export async function uploadMyProfessionalPhoto(file: File): Promise<ProfessionalProfile> {
  const formData = new FormData()
  formData.append("photo", file)
  const res = await fetchClient("api/professionals/me/photo", { method: "PATCH", body: formData })
  if (res.status === 413) throw new ProfessionalApiError("La imagen es muy pesada. Prueba con una más liviana.", 413)
  return readOrThrow(res, "No se pudo subir la foto")
}

/** Máximo 20 servicios activos (409). */
export async function createMyService(request: OfferingRequest): Promise<Offering> {
  const res = await fetchClient("api/professionals/me/services", { method: "POST", body: JSON.stringify(request) })
  return readOrThrow(res, "No se pudo crear el servicio")
}

export async function updateMyService(id: number, request: OfferingRequest): Promise<Offering> {
  const res = await fetchClient(`api/professionals/me/services/${id}`, { method: "PUT", body: JSON.stringify(request) })
  return readOrThrow(res, "No se pudo actualizar el servicio")
}

export async function deleteMyService(id: number): Promise<void> {
  const res = await fetchClient(`api/professionals/me/services/${id}`, { method: "DELETE" })
  await readOrThrow<void>(res, "No se pudo eliminar el servicio")
}

/** Enlace a la ficha pública del profesional. */
export function professionalHref(profileId: number): string {
  return `/portal/profesionales/${profileId}`
}
