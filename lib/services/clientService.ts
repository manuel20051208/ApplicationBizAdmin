import { fetchClient } from "../api/httpClient";
import { readBackendMessage } from "../api-errors";
import type { SaleType } from "../sale-type";

const CLIENTS_SUMMARY_API = "api/client-show-summary";

export interface ClientsSummaryView {
  id?: number | string;
  userId?: number;
  fullName?: string;
  name?: string;
  clientName?: string;
  client_name?: string;
  email?: string;
  totalQuantity?: number;
  totalPurchases?: number;
  total_purchases?: number;
  totalSpent?: number;
  total_spent?: number;
  totalDiscount?: number;
  totalSpentDiscount?: number;
  latestSale?: string;
  lastPurchase?: string;
  last_purchase?: string;
  lastPurchaseDate?: string;
  address?: string | null;
}

export interface ClientsSummaryPage {
  content: ClientsSummaryView[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

function normalizeClientsPage(data: any, fallbackSize: number): ClientsSummaryPage {
  if (Array.isArray(data)) {
    return {
      content: data as ClientsSummaryView[],
      totalElements: data.length,
      totalPages: data.length === 0 ? 0 : 1,
      number: 0,
      size: data.length,
      first: true,
      last: true,
      empty: data.length === 0,
    };
  }
  return {
    content: data.content ?? [],
    totalElements: data.totalElements ?? 0,
    totalPages: data.totalPages ?? 1,
    number: data.number ?? 0,
    size: data.size ?? fallbackSize,
    first: data.first ?? true,
    last: data.last ?? true,
    empty: data.empty ?? (data.content?.length ?? 0) === 0,
  };
}

// Rutas reales del backend (ClientsSummaryViewController, rol ADMIN, sin {userId}):
//   GET api/client-show-summary/getNames?page=&size=   → lista completa
//   GET api/client-show-summary/name?name=&page=
//   GET api/client-show-summary/email?email=&page=

/** GET /api/client-show-summary/getNames — trae TODOS los clientes del admin, paginando greedy. */
export async function fetchClientsSummary(): Promise<ClientsSummaryView[]> {
  const PAGE_SIZE = 50;
  const all: ClientsSummaryView[] = [];
  let page = 0;
  for (;;) {
    const params = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) });
    const res = await fetchClient(`${CLIENTS_SUMMARY_API}/getNames?${params.toString()}`);
    if (!res.ok) throw new Error("Error al obtener el resumen de clientes");
    const data = await res.json();
    const batch = Array.isArray(data) ? data : (data.content ?? []);
    all.push(...batch);
    const totalPages = Array.isArray(data) ? 1 : (data.totalPages ?? 1);
    if (Array.isArray(data) || page + 1 >= totalPages || batch.length === 0) break;
    page++;
  }
  return all;
}

/** GET /api/client-show-summary/getNames — una sola página. */
export async function fetchClientsSummaryPage(page: number = 0, size: number = 10): Promise<ClientsSummaryPage> {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  const res = await fetchClient(`${CLIENTS_SUMMARY_API}/getNames?${params.toString()}`);
  if (!res.ok) throw new Error("Error al obtener el resumen de clientes");
  return normalizeClientsPage(await res.json(), size);
}

export async function fetchClientsSummaryByName(name: string, page: number = 0): Promise<ClientsSummaryView[]> {
  const params = new URLSearchParams({ name, page: String(page) });
  const res = await fetchClient(`${CLIENTS_SUMMARY_API}/name?${params.toString()}`);
  if (!res.ok) throw new Error("Error al buscar cliente por nombre");
  const data = await res.json();
  return Array.isArray(data) ? data : (data.content || []);
}

export async function fetchClientsSummaryByEmail(email: string, page: number = 0): Promise<ClientsSummaryView[]> {
  const params = new URLSearchParams({ email, page: String(page) });
  const res = await fetchClient(`${CLIENTS_SUMMARY_API}/email?${params.toString()}`);
  if (!res.ok) throw new Error("Error al buscar cliente por email");
  const data = await res.json();
  return Array.isArray(data) ? data : (data.content || []);
}

// ==================== PAYMENT CARDS ====================

export interface PaymentCardRequestDTO {
  cardHolderName: string;
  brand: string;
  lastFour: string;
  active: boolean;
}

export interface PaymentCardResponseDTO {
  id: number;
  clientId: number;
  cardHolderName: string;
  brand: string;
  lastFour: string;
  active: boolean;
  createdAt: string;
}

export async function addPaymentCard(request: PaymentCardRequestDTO): Promise<PaymentCardResponseDTO> {
  const res = await fetchClient(`api/client/payment-cards`, {
    method: "POST",
    body: JSON.stringify(request)
  });
  if (!res.ok) throw new Error("Error al agregar tarjeta");
  return res.json();
}

export async function getPaymentCards(): Promise<PaymentCardResponseDTO[]> {
  const res = await fetchClient(`api/client/payment-cards`);
  if (!res.ok) throw new Error("Error al obtener tarjetas");
  return res.json();
}

export async function updatePaymentCardStatus(
  cardId: number,
  active: boolean
): Promise<PaymentCardResponseDTO> {
  const params = new URLSearchParams({ active: String(active) });
  const res = await fetchClient(`api/client/payment-cards/${cardId}/status?${params.toString()}`, {
    method: "PATCH",
  });
  if (!res.ok) throw new Error("Error al actualizar estado de la tarjeta");
  return res.json();
}

// ==================== USER PROFILES (CLIENT) ====================

export interface PaymentCardInProfile {
  id: number;
  cardHolderName: string;
  brand: string;
  lastFour: string;
  active: boolean;
  createdAt: string;
}

export interface ClientProfile {
  id: number;
  fullName: string;
  email: string;
  phone: number | null;
  paymentCards: PaymentCardInProfile[];
  address: string | null;
  createdAt: string;
  photo: string | null;
  colorTypes?: string;      // enum ColorTypes: "VERDE" | "AZUL" | "VIOLETA" | "AMBAR" | "ROSA"
}

export async function fetchClientProfile(): Promise<ClientProfile> {
  const res = await fetchClient("api/client/user-data");
  if (!res.ok) throw new Error("Error al obtener perfil del cliente");
  return res.json();
}

/**
 * Body de PATCH /api/client/modify. La contraseña NO va aquí: se cambia con
 * `changeClientPassword` (PATCH /api/client/change-password).
 */
export interface ClientUpdatePayload {
  fullName: string;
  email?: string;
  phone?: number | null;
  address?: string | null;
  colorTypes?: string;
}

export async function updateClientProfile(payload: ClientUpdatePayload): Promise<ClientProfile> {
  const res = await fetchClient("api/client/modify", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    // 400 nombre vacío, 409 "El email ya esta registrado".
    throw new Error((await readBackendMessage(res)) ?? "No se pudo guardar el perfil");
  }
  return res.json();
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

/**
 * Cambia la contraseña del cliente autenticado (204 sin cuerpo).
 * Los errores llegan como 400 con un `message` listo para mostrar
 * (contraseña actual incorrecta, menos de 8 caracteres, cuenta de Google…).
 */
export async function changeClientPassword(payload: ChangePasswordPayload): Promise<void> {
  const res = await fetchClient("api/client/change-password", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error((await readBackendMessage(res)) ?? "No se pudo cambiar la contraseña");
  }
}

/**
 * Actualiza el color de acento (field colorTypes) del cliente autenticado.
 * Trae el perfil actual para mandar un payload completo sin pisar el nombre.
 */
export async function updateClientColorTypes(colorTypes: string): Promise<ClientProfile> {
  const current = await fetchClientProfile();
  // Se reenvían los datos actuales para no vaciar campos en el PATCH.
  return updateClientProfile({
    fullName: current.fullName,
    email: current.email,
    phone: current.phone ?? null,
    address: current.address ?? null,
    colorTypes,
  });
}

// ==================== CLIENT PURCHASE HISTORY ====================

export interface ClientHistoryProjection {
  saleId: number;
  saleItemId: number;
  occurredAt: string;
  state: string;
  clientId: number;
  clientName: string;
  clientEmail: string;
  productId: number;
  productName: string;
  productCategory: string;
  unitPrice: number;
  quantity: number;
  /** Total final pagado (ya con descuento). Relación: subtotal − discount = totalAmount. */
  totalAmount: number;
  /** Subtotal SIN descuento (contrato V5). */
  subtotal?: number;
  // Contrato V4: descuento y cupón a nivel de línea (NULL si no hubo cupón).
  discount?: number;
  cuponCode?: string;
  // Fallbacks por compatibilidad con versiones anteriores.
  originalTotal?: number;
  discountApplied?: number;
  userId: number;
  /** Descuento del ítem y estado de la venta (CANCELLED / PARTIALLY_CANCELLED…). */
  itemDiscount?: number;
  saleStatus?: string;
  /**
   * V16: "NEW" | "SECOND_HAND". saleId/saleItemId pueden repetirse entre tipos;
   * en SH, cuponCode es el cupón de segunda mano. Decide la ruta de cancelación.
   */
  saleType?: SaleType;
}

export interface ClientHistoryPage {
  content: ClientHistoryProjection[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

/** Orden de la paginación de user-payments (Spring Data: sort=occurredAt,asc|desc). */
export type HistorySort = "ASC" | "DESC";

export async function fetchClientHistoryPage(
  page = 0,
  size = 50,
  sort: HistorySort = "DESC"
): Promise<ClientHistoryPage> {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  params.set("sort", `occurredAt,${sort.toLowerCase()}`);
  const res = await fetchClient(`api/client/user-payments?${params.toString()}`);
  if (!res.ok) throw new Error(`Error al cargar historial del cliente (${res.status})`);
  const data = await res.json();
  // Compatibilidad: respuesta plana (lista) de backends anteriores.
  if (Array.isArray(data)) {
    return {
      content: data,
      totalElements: data.length,
      totalPages: data.length === 0 ? 0 : 1,
      number: 0,
      size: data.length,
      first: true,
      last: true,
      empty: data.length === 0,
    };
  }
  return {
    content: data.content ?? [],
    totalElements: data.totalElements ?? 0,
    totalPages: data.totalPages ?? 1,
    number: data.number ?? 0,
    size: data.size ?? size,
    first: data.first ?? true,
    last: data.last ?? true,
    empty: data.empty ?? (data.content?.length === 0),
  };
}

/**
 * Devuelve TODO el historial del cliente (recorre las páginas del endpoint paginado)
 * para que la agrupación por venta y los KPIs sigan calculándose con todos los datos.
 */
export async function fetchClientHistory(sort: HistorySort = "DESC"): Promise<ClientHistoryProjection[]> {
  const all: ClientHistoryProjection[] = [];
  let page = 0;
  for (;;) {
    const result = await fetchClientHistoryPage(page, 50, sort);
    all.push(...result.content);
    if (result.last || result.content.length === 0) break;
    page += 1;
  }
  return all;
}

export async function uploadClientProfilePhoto(file: File): Promise<ClientProfile> {
  const formData = new FormData();
  formData.append("profilePhoto", file);

  const res = await fetchClient(`api/client/upload-profile`, {
    method: "PATCH",
    requireAuth: true,
    body: formData,
  });

  if (!res.ok) throw new Error("Error al subir la foto de perfil");

  // El backend devuelve ClientResponseDTO, no los bytes de la imagen.
  return res.json();
}

/**
 * Obtiene la foto de perfil del cliente autenticado como Blob URL (GET /api/client/profile-photo).
 */
export async function fetchClientProfilePhotoBlobUrl(): Promise<string | null> {
  const res = await fetchClient(`api/client/profile-photo`, {
    requireAuth: true,
  });
  if (res.status === 404) return null;
  if (res.status === 204) return null;
  if (!res.ok) return null;
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
