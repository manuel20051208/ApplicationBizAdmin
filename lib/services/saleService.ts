import { fetchClient } from "../api/httpClient";
import { isSecondHand, type SaleType } from "../sale-type";

const SALES_API = "api/sales-items";

export interface SaleItemView {
  id: number;
  userId?: number;
  clientName?: string;
  productName?: string;
  quantity: number;
  totalCalculated?: number;
  state?: string; // En la vista es 'state'
  date: string;
  /** V16: "NEW" | "SECOND_HAND". El id puede repetirse entre tipos: usar saleKey(). */
  saleType?: SaleType;
  // Campos alternativos con snake_case / camelCase (por si el backend serializa diferente)
  sale_id?: number;
  product_id?: number;
  client_id?: number;
  total_calculated?: number;
  totalPrice?: number;
  status?: string;
  saleDate?: string;
  client_name?: string;
  full_name?: string;
  fullName?: string;
  product_name?: string;
  [key: string]: any;
}

export interface SaleItemPage {
  content: SaleItemView[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

// Función auxiliar interna para normalizar las respuestas (evita repetir código)
async function handleSalesResponse(res: Response): Promise<SaleItemView[]> {
  const data = await res.json();
  const arr = Array.isArray(data) ? data : (data.content || []);
  return arr as SaleItemView[];
}

/** Normaliza una respuesta List o Page de la API a SaleItemPage. */
function normalizeSalePage(data: any, fallbackSize: number): SaleItemPage {
  if (Array.isArray(data)) {
    return {
      content: data as SaleItemView[],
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

// El backend autentica por `@AuthenticationPrincipal` (ya no recibe userId).
// Historial completo paginado: GET /api/sales-items/show-with-no-restrinction?page=&size=
export async function fetchSalesItemsPage(page: number = 0, size: number = 10): Promise<SaleItemPage> {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  const res = await fetchClient(`${SALES_API}/show-with-no-restrinction?${params.toString()}`);
  if (!res.ok) throw new Error("Error al obtener los items de ventas");
  return normalizeSalePage(await res.json(), size);
}

// Historial limitado: GET /api/sales-items/show-with-limits?sizePage= (primeros N del admin del token).
export async function fetchSalesItems(sizePage: number = 20): Promise<SaleItemView[]> {
  const params = new URLSearchParams({ sizePage: String(sizePage) });
  const res = await fetchClient(`${SALES_API}/show-with-limits?${params.toString()}`);
  if (!res.ok) throw new Error("Error al obtener los items de ventas");
  return handleSalesResponse(res);
}

/** Panel admin: filtra ventas de un negocio por nombre de cliente. GET /api/sales-items/client?clientName= */
export async function fetchSalesItemsByClient(clientName: string): Promise<SaleItemView[]> {
  const params = new URLSearchParams({ clientName });
  const res = await fetchClient(`${SALES_API}/client?${params.toString()}`);
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(
      `Error al buscar ventas por cliente (${res.status})${detail ? `: ${detail}` : ""}`
    );
  }
  return handleSalesResponse(res);
}

export async function fetchSalesItemsByProduct(productName: string): Promise<SaleItemView[]> {
  const params = new URLSearchParams({ productName });
  const res = await fetchClient(`${SALES_API}/product?${params.toString()}`);
  if (!res.ok) throw new Error("Error al buscar ventas por producto");
  return handleSalesResponse(res);
}

// ==================== PURCHASES ====================

export interface PurchaseItemRequestDTO {
  productId: number;
  quantity: number;
}

export interface PurchaseRequestDTO {
  clientId: number;
  userId: number[];
  items: PurchaseItemRequestDTO[];
  cuponCode?: string | null;
}

/** Datos descriptivos del cupón aplicado en la compra (null si no hubo). */
export interface PurchaseCouponInfo {
  id: number;
  code: string;
  discount: number;
  cuponDateLimit?: string | null;
}

export interface PurchaseItemView {
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface PurchaseResponseDTO {
  saleId?: number;
  saleIds?: number[];
  id?: number;
  clientId?: number;
  cuponCode?: string | null;
  cupon?: PurchaseCouponInfo | null;
  originalTotal?: number;
  discountApplied?: number;
  totalAmount?: number;
  createdAt?: string;
  items?: PurchaseItemView[];
}

/**
 * Error de compra con el estado HTTP y el `message` del ApiError del backend
 * (`{ timestamp, status, error, message, path }`), listo para mostrar tal cual.
 */
export class PurchaseError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "PurchaseError"
    this.status = status
  }
}

async function toPurchaseError(res: Response, fallback = "No se pudo procesar la compra."): Promise<PurchaseError> {
  const text = await res.text().catch(() => "")
  let message = text.trim()
  try {
    const data: unknown = JSON.parse(text)
    if (data && typeof data === "object") {
      const body = data as Record<string, unknown>
      const detail = body.message ?? body.error ?? body.detail
      if (typeof detail === "string" && detail.trim()) message = detail.trim()
    }
  } catch {
    // Cuerpo no JSON: se usa el texto plano.
  }
  return new PurchaseError(res.status, message || fallback)
}

/**
 * True si el backend rechazó la compra por el cupón (403 exclusivo no asignado,
 * 409 ya usado / usos agotados / expirado / no existe / no aplica).
 */
export function isCouponPurchaseError(error: unknown): error is PurchaseError {
  return (
    error instanceof PurchaseError &&
    (error.status === 403 || error.status === 409) &&
    /cup[oó]n/i.test(error.message)
  )
}

export async function purchase(request: PurchaseRequestDTO): Promise<PurchaseResponseDTO> {
  const normalizedRequest = {
    clientId: Number(request.clientId),
    userId: request.userId || [],
    items: (request.items || []).map((item) => ({
      productId: Number(item.productId),
      quantity: Number(item.quantity),
    })),
    cuponCode: request.cuponCode ?? null,
  }

  if (!Number.isFinite(normalizedRequest.clientId) || normalizedRequest.clientId <= 0) {
    throw new Error("No se encontró un ID de cliente válido para procesar la compra.")
  }

  if (!normalizedRequest.items.length) {
    throw new Error("El carrito está vacío.")
  }

  console.debug("[purchase] payload", normalizedRequest)

  const res = await fetchClient("api/sale/purchase", {
    method: "POST",
    handleForbidden: true,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
    },
    body: JSON.stringify(normalizedRequest),
  })

  if (!res.ok) {
    throw await toPurchaseError(res);
  }

  const contentType = res.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    return res.json() as Promise<PurchaseResponseDTO>;
  } else {
    return res.text() as Promise<PurchaseResponseDTO>;
  }
}

// ==================== COMPRA DE SEGUNDA MANO ====================

export interface ShPurchaseItemResponseDTO {
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  discount: number;
}

/** ShPurchaseResponseDTO: una venta por vendedor (saleIds). */
export interface ShPurchaseResponseDTO {
  saleIds: number[];
  clientId: number;
  cuponCode: string | null;
  originalTotal: number;
  discountApplied: number;
  totalAmount: number;
  createdAt: string;
  items: ShPurchaseItemResponseDTO[];
}

/**
 * Compra de productos de segunda mano. POST /api/sh-sale/purchase (CLIENT).
 * Requiere tarjeta activa (402). El cupón SH es opcional y debe cubrir todo el carrito.
 * Errores: PurchaseError con el `message` del backend (400 / 402 / 403 / 404 / 409).
 */
export async function purchaseSecondHand(request: {
  clientId: number;
  cuponCode?: string | null;
  items: { productId: number; quantity: number }[];
}): Promise<ShPurchaseResponseDTO> {
  const clientId = Number(request.clientId);
  if (!Number.isFinite(clientId) || clientId <= 0) {
    throw new Error("No se encontró un ID de cliente válido para procesar la compra.");
  }
  if (!request.items.length) {
    throw new Error("Agrega al menos un producto.");
  }
  const res = await fetchClient("api/sh-sale/purchase", {
    method: "POST",
    handleForbidden: true,
    body: JSON.stringify({
      clientId,
      cuponCode: request.cuponCode?.trim() ? request.cuponCode.trim().toUpperCase() : null,
      items: request.items.map((item) => ({ productId: Number(item.productId), quantity: Number(item.quantity) })),
    }),
  });
  if (!res.ok) {
    throw await toPurchaseError(res);
  }
  return res.json() as Promise<ShPurchaseResponseDTO>;
}

// ==================== CANCELACIÓN ====================

export interface CancelSaleResponseDTO {
  saleId: number;
  status: string; // CANCELLED | PARTIALLY_CANCELLED
  refundedNow: number;
  refundedTotal: number;
  totalAmount: number;
  netAmount: number;
  cancelledItemIds: number[];
}

/**
 * Cancela una venta completa. La ruta depende del tipo:
 * SECOND_HAND → POST /api/sh-sale/{saleId}/cancel; NEW → POST /api/sale/{saleId}/cancel.
 * El cliente solo puede cancelar dentro de las 24 h siguientes a la compra (403 con message).
 * Errores: PurchaseError con el `message` del backend (403 / 404 / 409).
 */
export async function cancelSale(saleId: number, saleType?: SaleType | string | null): Promise<CancelSaleResponseDTO> {
  const base = isSecondHand(saleType) ? "api/sh-sale" : "api/sale";
  const res = await fetchClient(`${base}/${saleId}/cancel`, {
    method: "POST",
    handleForbidden: true,
  });
  if (!res.ok) {
    throw await toPurchaseError(res, "No se pudo cancelar la compra.");
  }
  return res.json() as Promise<CancelSaleResponseDTO>;
}
