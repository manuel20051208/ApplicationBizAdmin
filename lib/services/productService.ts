import { fetchClient } from "../api/httpClient";
import { resolveMediaUrl, toHttps, optimizeCloudinaryUrl } from "@/lib/config";
import { readBackendMessage } from "../api-errors";

const API_BASE = "api/product";
const IMAGE_API = "api/product-images";

export interface ProductImage {
  id: number;
  fileName: string;
  filePath?: string | null;
  displayOrder: number;
  url?: string | null;
}

export interface Product {
  id: number;
  name: string;
  price: number;
  stock: number;
  category: string;
  description?: string | null;
  /** Campos opcionales para publicaciones futuras: producto nuevo, usado o servicio. */
  listingType?: string | null;
  productType?: string | null;
  condition?: string | null;
  type?: string | null;
  active?: boolean;
  userAdminId?: number | null;
  images?: ProductImage[];
}

/** Normaliza productos provenientes de endpoints antiguos o de caché local. */
export function normalizeProduct(product: Product): Product {
  return {
    ...product,
    name: product.name || "Producto sin nombre",
    price: Number(product.price) || 0,
    stock: Number(product.stock) || 0,
    category: product.category || "General",
    images: Array.isArray(product.images) ? product.images : [],
  };
}

export interface PageResponse<T> {
  content: T[];
  totalPages: number;
  totalElements: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  numberOfElements: number;
  empty: boolean;
}

export async function fetchProducts(sizePage: number = 50): Promise<Product[]> {
  const params = new URLSearchParams({ sizePage: String(sizePage) });
  const res = await fetchClient(`${API_BASE}/activeProducts?${params.toString()}`);
  if (!res.ok) throw new Error("Error al obtener productos");
  const data = await res.json();
  return Array.isArray(data) ? data : (data.content || []);
}

export async function fetchActiveProductsWithImages(adminId?: number): Promise<Product[]> {
  const res = await fetchClient(`${API_BASE}/search/active-with-images`, { requireAuth: false });
  if (!res.ok) throw new Error("Error al obtener productos con imágenes");
  return res.json();
}

/** Todos los productos del admin que tienen imágenes cargadas. */
export async function fetchAllProductsWithImages(sizePage?: number): Promise<Product[]> {
  const params = sizePage && sizePage > 0 ? new URLSearchParams({ sizePage: String(sizePage) }) : null;
  const res = await fetchClient(`${API_BASE}/search/with-images${params ? `?${params.toString()}` : ""}`);
  if (!res.ok) throw new Error("Error al obtener productos con imágenes");
  return res.json();
}

export async function fetchProductById(id: number): Promise<Product[]> {
  const res = await fetchClient(`${API_BASE}/search/id/${id}`, { requireAuth: false });
  if (!res.ok) throw new Error("Error al buscar producto por ID");
  return res.json();
}

export async function fetchProductByName(name: string): Promise<Product> {
  const res = await fetchClient(`${API_BASE}/search/name/${encodeURIComponent(name)}`);
  if (!res.ok) throw new Error("Error al buscar producto por nombre");
  return res.json();
}

/**
 * Relacionados del detalle: GET /api/product/{id}/related?limit= — misma categoría y tienda,
 * solo activos con al menos una imagen (ya filtrado por el backend).
 */
export async function fetchRelatedProducts(productId: number, limit = 4): Promise<Product[]> {
  const res = await fetchClient(`${API_BASE}/${productId}/related?limit=${limit}`, { requireAuth: false });
  if (!res.ok) throw new Error("Error al obtener productos relacionados");
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function fetchProductsByCategory(category: string): Promise<Product[]> {
  const res = await fetchClient(`${API_BASE}/search/category/${encodeURIComponent(category)}`);
  if (!res.ok) throw new Error("Error al buscar por categoría");
  return res.json();
}

export async function fetchProductImages(productId: number): Promise<ProductImage[]> {
  const res = await fetchClient(`${IMAGE_API}/${productId}`, { requireAuth: false });
  if (!res.ok) throw new Error("Error al obtener imágenes");
  return res.json();
}

// Rutas Protegidas (requireAuth: true)

export async function fetchAllProducts(sizePage?: number): Promise<Product[]> {
  const params = sizePage && sizePage > 0 ? new URLSearchParams({ sizePage: String(sizePage) }) : null;
  const res = await fetchClient(`${API_BASE}/search${params ? `?${params.toString()}` : ""}`);
  if (!res.ok) throw new Error("Error al obtener todos los productos");
  return res.json();
}

/** Body de save/update (ProductRequestDTO): el dueño sale del token; active/images/id ya no se mandan. */
function toProductRequest(product: Omit<Product, "id">) {
  return {
    name: product.name,
    price: product.price,
    stock: product.stock,
    category: product.category,
    description: product.description ?? null,
  };
}

export async function saveProduct(product: Omit<Product, "id">): Promise<Product> {
  const res = await fetchClient(`${API_BASE}/saveProduct`, {
    method: "POST",
    body: JSON.stringify(toProductRequest(product)),
  });
  if (!res.ok) throw new Error((await readBackendMessage(res)) || "Error al guardar producto");
  return res.json();
}

export async function deactivateProduct(id: number): Promise<Product> {
  const params = new URLSearchParams({ id: String(id) });
  const res = await fetchClient(`${API_BASE}/deleteSafe?${params.toString()}`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Error al desactivar producto");
  return res.json();
}

export async function deleteProduct(id: number): Promise<void> {
  // No existe un DELETE físico en el backend actual; deleteSafe es la operación disponible.
  await deactivateProduct(id);
}

export async function updateProduct(id: number, product: Omit<Product, "id">): Promise<Product> {
  const res = await fetchClient(`${API_BASE}/update/${id}`, {
    method: "PUT",
    body: JSON.stringify(toProductRequest(product)),
  });
  if (!res.ok) throw new Error((await readBackendMessage(res)) || "Error al actualizar producto");
  return res.json();
}

export async function uploadProductImage(productId: number, file: File): Promise<ProductImage> {
  const formData = new FormData();
  formData.append("file", file);
  // fetchClient omite agregar Content-Type a FormData automáticamente
  const res = await fetchClient(`${IMAGE_API}/upload/${productId}`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    // 409 = ya tiene el máximo de imágenes (8); el backend manda el mensaje.
    throw new Error((await readBackendMessage(res)) || "Error al subir imagen");
  }
  return res.json();
}

/**
 * Cambia el orden de las imágenes (PATCH /api/product-images/reorder). `imageIds` debe
 * traer todas las imágenes del producto en el orden deseado; la primera es la portada.
 */
export async function reorderProductImages(productId: number, imageIds: number[]): Promise<ProductImage[]> {
  const res = await fetchClient(`${IMAGE_API}/reorder`, {
    method: "PATCH",
    body: JSON.stringify({ productId, imageIds }),
  });
  if (!res.ok) throw new Error((await readBackendMessage(res)) || "No se pudo cambiar el orden");
  return res.json();
}

export async function deleteProductImage(imageId: number): Promise<void> {
  const res = await fetchClient(`${IMAGE_API}/${imageId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Error al eliminar imagen");
}

function toProxiedUploadPath(pathOrUrl: string): string {
  if (!pathOrUrl) return "";
  if (pathOrUrl.startsWith("http://") || pathOrUrl.startsWith("https://")) {
    return pathOrUrl;
  }
  return pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
}

export function getImageUrl(imageOrPath: ProductImage | string, width?: number): string {
  if (!imageOrPath) return "";

  if (typeof imageOrPath === 'object') {
    if (imageOrPath.url) {
      return optimizeCloudinaryUrl(resolveMediaUrl(imageOrPath.url), { width });
    }
    return getImageUrl(imageOrPath.filePath ?? "", width);
  }

  const filePath = toProxiedUploadPath(imageOrPath);
  if (!filePath) return "";
  if (/^https?:\/\//i.test(filePath)) return optimizeCloudinaryUrl(toHttps(filePath), { width });
  return optimizeCloudinaryUrl(
    resolveMediaUrl(filePath.startsWith("/") ? filePath : `/uploads/${filePath}`),
    { width },
  );
}
