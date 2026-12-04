import { fetchClient } from "../api/httpClient";
import { resolveMediaUrl, optimizeCloudinaryUrl } from "@/lib/config";
import { SaleItemView } from "./saleService";
import { getStoredUser } from "@/lib/auth/session";
import { readBackendMessage } from "@/lib/api-errors";

// ==================== USER PROFILES (ADMIN) ====================

export interface AdminProfile {
  id: number;
  fullName: string;
  email: string;
  phone: number;
  businessName: string;
  colorTypes?: string;      // enum ColorTypes: "VERDE" | "AZUL" | "VIOLETA" | "AMBAR" | "ROSA"
  profilePhoto?: string;    // foto subida manualmente (path local)
  profilePhotoUrl?: string; // foto de Google OAuth2 (URL externa)
  fotoPerfil?: string;
  photo?: string;
  /** Ubicación de la tienda (V17); null si no la ha fijado. */
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  /**
   * Módulos del negocio (backend V29): qué maneja el admin. Al menos uno en true.
   * Si no llegan (backend viejo), se asume solo tienda.
   */
  storeEnabled?: boolean | null;
  servicesEnabled?: boolean | null;
}

export interface BusinessModules {
  storeEnabled: boolean;
  servicesEnabled: boolean;
}

/** Lee los módulos del perfil con valores por defecto (tienda sí, servicios no) mientras el backend no los mande. */
export function businessModulesOf(profile: Pick<AdminProfile, "storeEnabled" | "servicesEnabled"> | null | undefined): BusinessModules {
  const storeEnabled = profile?.storeEnabled ?? true;
  const servicesEnabled = profile?.servicesEnabled ?? false;
  // Nunca los dos apagados: si llegara así, se muestra la tienda.
  return storeEnabled || servicesEnabled ? { storeEnabled, servicesEnabled } : { storeEnabled: true, servicesEnabled: false };
}

export interface DashboardMonthlyData {
  monthName: string;
  monthlyTotal: number;
  numberOfProducts: number;
  countClients: number;
  /** Año del mes (un rango puede cruzar años). Etiqueta = monthName + year. */
  year?: number | null;
}

export interface LatestSaleItem {
  totalQuantity: number;
  totalSpent: number;
  latestSale: string;
  userId: number;
  id: number;
  fullName: string;
  email: string;
}

export interface PageableInfo {
  page: number;
  size: number;
}

export interface PageSortInfo {
  empty: boolean;
  sorted: boolean;
  unsorted: boolean;
}

export interface DashboardShowLatestSales {
  content: LatestSaleItem[];
  pageable: PageableInfo;
  totalElements: number;
  totalPages: number;
  last: boolean;
  first: boolean;
  number: number;
  size: number;
  sort: PageSortInfo;
  numberOfElements: number;
  empty: boolean;
}

export interface DashboardDataResponse {
  totalSales: number;
  totalProducts: number;
  totalClients: number;
  monthlyData: DashboardMonthlyData[];
  showLatestSales: DashboardShowLatestSales;
  /** Rango aplicado por el backend ("yyyy-MM-dd", ambos días incluidos). */
  from?: string;
  to?: string;
}

/**
 * Rango de fechas opcional de las métricas ("yyyy-MM-dd", ambos días incluidos).
 * Sin rango: dashboard = 1 de enero del año en curso hasta hoy; Excel/PDF y rankings = todo el histórico.
 * El backend responde 400 si from > to.
 */
export interface DateRange {
  from?: string;
  to?: string;
}

/** "?from=&to=" con solo los extremos definidos ("" si no hay rango). */
export function dateRangeQuery(range?: DateRange): string {
  const params = new URLSearchParams();
  if (range?.from) params.set("from", range.from);
  if (range?.to) params.set("to", range.to);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export async function fetchAdminProfile(): Promise<AdminProfile> {
  const res = await fetchClient(`api/user/admin`, {
    requireAuth: true,
    skipSessionCheck: true
  });
  if (!res.ok) {
    let errorMessage = `Error ${res.status}: Error al obtener perfil del administrador`;
    try {
      const errorData = await res.json();
      if (typeof errorData === "object" && errorData && "message" in errorData) {
        errorMessage = `Error ${res.status}: ${(errorData as { message: string }).message}`;
      }
    } catch {
      // No JSON body, use default message
    }
    console.error("fetchAdminProfile failed:", { status: res.status, message: errorMessage });
    throw new Error(errorMessage);
  }
  return res.json();
}
export interface StoreDescription {
  id: number;
  businessName: string;
  photo: string | null;
}

export async function fetchStoreDescription(adminId: number): Promise<StoreDescription> {
  const res = await fetchClient(`api/client/${adminId}/admin`, {
    requireAuth: true,
  });
  if (!res.ok) {
    console.error(`fetchStoreDescription status: ${res.status}`);
    throw new Error("Error al obtener información de la tienda");
  }
  return res.json();
}

/**
 * Cambia la contraseña del admin autenticado (PATCH /api/user/change-password → 204).
 * Los errores llegan como 400 con un `message` listo para mostrar (contraseña actual
 * incorrecta, menos de 8 caracteres, igual a la actual, cuenta de Google…).
 * Al cambiarla el backend revoca todos los refresh tokens del admin.
 */
export async function changeAdminPassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const res = await fetchClient("api/user/change-password", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error((await readBackendMessage(res)) ?? "No se pudo cambiar la contraseña");
  }
}

export async function updateAdminProfile(profile: AdminProfile): Promise<AdminProfile> {
  const payload = {
    fullName: profile.fullName?.trim(),
    email: profile.email?.trim(),
    // Teléfono vacío → no se manda (el PATCH es parcial); Number("") lo guardaba como 0.
    phone: String(profile.phone ?? "").trim() ? Number(String(profile.phone).trim()) : undefined,
    businessName: profile.businessName?.trim(),
    colorTypes: profile.colorTypes,
  };

  const res = await fetchClient(`api/user/modify`, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    let detail = `Error HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body === "string") detail = body;
      else if (body && typeof body === "object") {
        const data = body as { message?: string; error?: string; detail?: string };
        detail = data.message || data.error || data.detail || detail;
      }
    } catch {
      // El backend puede responder sin cuerpo.
    }
    throw new Error(`No se pudo actualizar el perfil: ${detail}`);
  }
  return res.json();
}

export interface BestClientRanking {
  clientId: number;
  userId: number;
  name: string;
  amountOfBuys: number;
}

export interface BestProductRanking {
  productId: number;
  userId: number;
  name: string;
  amountOfBuys: number;
}

/**
 * Actualiza el color de acento (field colorTypes -> enum ColorTypes) del administrador.
 * PATCH /api/user/modify es parcial (lo que no llega no se toca): se manda solo { colorTypes }.
 * Antes se releía y reenviaba el perfil completo, y fallaba con 400 si businessName estaba
 * vacío, además de guardar phone = 0 a quien no tenía teléfono.
 */
export async function updateColorTypes(colorTypes: string): Promise<AdminProfile> {
  const res = await fetchClient(`api/user/modify`, {
    method: "PATCH",
    body: JSON.stringify({ colorTypes }),
  });
  if (!res.ok) {
    throw new Error((await readBackendMessage(res)) ?? "No se pudo guardar el color");
  }
  return res.json();
}

/**
 * Sube la foto de perfil (multipart, campo `profilePhoto`). Es la única vía que
 * guarda la foto: PATCH /api/user/modify la ignora.
 */
export async function uploadProfilePhoto(file: File): Promise<AdminProfile> {
  const formData = new FormData();
  formData.append("profilePhoto", file);

  const res = await fetchClient("api/user/upload-profile", {
    method: "PATCH",
    body: formData,
    requireAuth: true,
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => null);
    throw new Error(errorData?.message || "Error al subir la foto de perfil");
  }

  return res.json();
}

export function getProfilePhotoUrl(photoPath?: string | null): string {
  if (!photoPath) return "";
  if (photoPath.startsWith("data:") || photoPath.startsWith("blob:")) return photoPath;
  if (/^https?:\/\//i.test(photoPath)) return optimizeCloudinaryUrl(resolveMediaUrl(photoPath));

  const path = photoPath.startsWith("/") ? photoPath : `/${photoPath}`;
  return optimizeCloudinaryUrl(resolveMediaUrl(path));
}

// ==================== UBICACIÓN DE LA TIENDA (V17) ====================

export interface StoreLocationPayload {
  latitude: number;
  longitude: number;
  address?: string | null;
}

/**
 * Fija la ubicación de la tienda del admin (PUT /api/user/location). lat/lng obligatorias
 * (el backend guarda 6 decimales); address opcional. Con ubicación, la tienda sale en
 * GET /api/stores/nearby.
 */
export async function updateStoreLocation(payload: StoreLocationPayload): Promise<AdminProfile> {
  const res = await fetchClient("api/user/location", {
    method: "PUT",
    body: JSON.stringify({
      latitude: payload.latitude,
      longitude: payload.longitude,
      address: payload.address?.trim() || null,
    }),
  });
  if (!res.ok) {
    const detail = await readBackendMessage(res);
    throw new Error(detail || `No se pudo guardar la ubicación (${res.status})`);
  }
  return res.json();
}

/** Quita la ubicación de la tienda (DELETE /api/user/location): deja de salir en nearby. */
export async function deleteStoreLocation(): Promise<AdminProfile> {
  const res = await fetchClient("api/user/location", { method: "DELETE" });
  if (!res.ok) {
    const detail = await readBackendMessage(res);
    throw new Error(detail || `No se pudo quitar la ubicación (${res.status})`);
  }
  return res.json();
}

const DASHBOARD_API = "dashboard-controller";

/**
 * Obtiene todos los datos del dashboard en una sola petición
 * (GET /dashboard-controller/get-data-dashboard).
 * El backend resuelve el usuario autenticado (id()) y devuelve el DashboardDTO completo.
 * showLatestSales se serializa como Page<ClientSummaryProjection> e incluye los metadatos
 * de paginación (pageable, totalElements, totalPages, first, last, sort, ...).
 */
export async function fetchDashboardData(range?: DateRange): Promise<DashboardDataResponse> {
  const res = await fetchClient(`${DASHBOARD_API}/get-data-dashboard${dateRangeQuery(range)}`, {
    requireAuth: true,
  });
  if (!res.ok) {
    console.error(`fetchDashboardData status: ${res.status}`);
    throw new Error("Error al obtener datos del dashboard");
  }
  return res.json();
}

/**
 * Descarga el reporte del dashboard en Excel
 * (GET /dashboard-controller/excel, respuesta binaria .xlsx, Content-Disposition: attachment).
 */
export async function fetchDashboardExcel(range?: DateRange): Promise<Blob> {
  const res = await fetchClient(`${DASHBOARD_API}/excel${dateRangeQuery(range)}`, {
    requireAuth: true,
  });
  if (!res.ok) throw new Error("Error al descargar el reporte Excel");
  return res.blob();
}

/**
 * Descarga el reporte del dashboard en PDF
 * (GET /dashboard-controller/pdf, respuesta binaria .pdf, Content-Disposition: attachment).
 */
export async function fetchDashboardPdf(range?: DateRange): Promise<Blob> {
  const res = await fetchClient(`${DASHBOARD_API}/pdf${dateRangeQuery(range)}`, {
    requireAuth: true,
  });
  if (!res.ok) throw new Error("Error al descargar el reporte PDF");
  return res.blob();
}

export async function fetchDashboardSum(): Promise<number> {
  const data = await fetchDashboardData();
  return Number(data.totalSales) || 0;
}

export async function fetchBestClients(range?: DateRange): Promise<BestClientRanking[]> {
  const res = await fetchClient(`api/rankings/best-clients${dateRangeQuery(range)}`, { requireAuth: true })
  if (!res.ok) throw new Error("Error al obtener los mejores clientes")
  return res.json()
}

export async function fetchBestProducts(range?: DateRange): Promise<BestProductRanking[]> {
  const res = await fetchClient(`api/rankings/best-products${dateRangeQuery(range)}`, { requireAuth: true })
  if (!res.ok) throw new Error("Error al obtener los mejores productos")
  return res.json()
}

export async function fetchDashboardStock(): Promise<number> {
  const data = await fetchDashboardData();
  return Number(data.totalProducts) || 0;
}

export async function fetchDashboardClientCount(): Promise<number> {
  const data = await fetchDashboardData();
  return Number(data.totalClients) || 0;
}

const MONTH_LABELS: Record<number, string> = {
  1: "Ene", 2: "Feb", 3: "Mar", 4: "Abr", 5: "May", 6: "Jun",
  7: "Jul", 8: "Ago", 9: "Sep", 10: "Oct", 11: "Nov", 12: "Dic",
};

export interface RevenueDataPoint {
  month: string;
  ingresos: number;
}

export async function fetchDashboardGraphic(): Promise<RevenueDataPoint[]> {
  const data = await fetchDashboardData();
  return (data.monthlyData || []).map((item) => ({
    month: item.monthName,
    ingresos: Number(item.monthlyTotal) || 0,
  }));
}

export async function fetchDashboardLatestSales(pageSize: number = 5): Promise<SaleItemView[]> {
  const data = await fetchDashboardData();
  const arr = (data.showLatestSales?.content || []).slice(0, pageSize);

  return arr.map((item: any) => {
    // Formatear la fecha para que no se vea el string raro (ej. 2026-06-06T03:20:48.187Z)
    let dateStr = "—";
    if (item.latestSale) {
      const d = new Date(item.latestSale);
      if (!isNaN(d.getTime())) {
        dateStr = d.toLocaleDateString("es-CO", { year: "numeric", month: "short", day: "numeric" });
      }
    }

    return {
      id: item.clientId || Math.floor(Math.random() * 10000),
      full_name: item.fullName || "Cliente Desconocido",
      quantity: item.totalQuantity || 0,
      totalPrice: item.totalSpent || 0,
      status: "completado",
      date: dateStr,
      productName: `${item.totalQuantity || 1} producto(s)`
    };
  });
}


// ==================== MÓDULOS DEL NEGOCIO (propuesta 2026-12-04) ====================

/** Evento que se dispara al cambiar los módulos, para que el menú se actualice sin recargar. */
export const BUSINESS_MODULES_EVENT = "biz:business-modules"

/** Vuelve a leer los módulos del perfil y avisa al menú (p. ej. PUT /professionals/me activa SERVICIOS solo). */
export async function refreshBusinessModules(): Promise<BusinessModules | null> {
  try {
    const modules = businessModulesOf(await fetchAdminProfile());
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(BUSINESS_MODULES_EVENT, { detail: modules }));
    }
    return modules;
  } catch {
    return null;
  }
}

/** PATCH /api/user/business-modules {storeEnabled, servicesEnabled} (backend V29, ambos obligatorios) → perfil. 400 si los dos van en false. */
export async function updateBusinessModules(modules: BusinessModules): Promise<AdminProfile> {
  if (!modules.storeEnabled && !modules.servicesEnabled) {
    throw new Error("Elige al menos uno: tienda o servicios.");
  }
  const res = await fetchClient("api/user/business-modules", {
    method: "PATCH",
    body: JSON.stringify(modules),
  });
  if (!res.ok) {
    const detail = await readBackendMessage(res);
    if (res.status === 404 || res.status === 405) {
      throw new Error("El backend todavía no tiene esta opción. Pronto estará disponible.");
    }
    throw new Error(detail || `No se pudieron guardar los módulos (${res.status})`);
  }
  const profile = (await res.json()) as AdminProfile;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(BUSINESS_MODULES_EVENT, { detail: businessModulesOf(profile) }));
  }
  return profile;
}
