/**
 * Configuración central del backend Spring Boot.
 *
 * UNA sola variable decide a qué backend habla todo el front: `NEXT_PUBLIC_BACKEND_URL`
 * (`.env.local` / Vercel). next.config.mjs la resuelve una vez (acepta también los nombres
 * viejos BACKEND_API_URL / NEXT_PUBLIC_API_URL) y la inyecta en el bundle con `env`, así que
 * aquí llega el MISMO valor que usan los rewrites. Nada en este archivo tiene fallback propio:
 * el login con Google y los datos no pueden ir a backends distintos (antes el OAuth caía a
 * localhost:8081 mientras los datos iban a la VM y se mezclaban cuentas por id).
 *
 * Las peticiones de datos van al mismo origen (`/api/...`) y Next.js las reenvía (sin CORS).
 * Las únicas URLs absolutas son las que el navegador abre directo (OAuth de Google).
 * Al cambiar la variable: reiniciar `pnpm dev` y cerrar sesión (los tokens traen ids de la otra base).
 */

/** Backend resuelto en next.config.mjs (mismo destino que los rewrites). */
export const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL || "").replace(/\/+$/, "");

/**
 * Base de las peticiones de fetchClient: vacía = mismo origen + rewrites de Next.
 * Se mantiene la exportación por compatibilidad; ya no hay un segundo backend "directo".
 */
export const API_BASE_URL = "";

/** Construye una URL absoluta hacia el backend. */
export function backendUrl(path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${BACKEND_URL}${p}`;
}

/**
 * Inicia Google OAuth yendo DIRECTAMENTE al backend (URL absoluta).
 * El navegador llama a Spring Security sin depender del rewrite de Next.js.
 */
export function googleOAuthStartPath(role: "admin" | "client"): string {
  const registration = role === "admin" ? "google-admin" : "google-client";
  return `${BACKEND_URL}/oauth2/authorization/${registration}`;
}

/**
 * Sube http→https cuando la página se sirve por https.
 * Evita que el navegador bloquee imágenes/peticiones mixtas (mixed content),
 * que es lo que Chrome marca como "no segura" y rompe las fotos de Google.
 */
export function toHttps(url: string): string {
  if (
    url.startsWith("http://") &&
    typeof window !== "undefined" &&
    window.location.protocol === "https:"
  ) {
    return `https://${url.slice("http://".length)}`;
  }
  return url;
}

/**
 * Normaliza fotos entregadas por Google OAuth.
 * Google sirve avatares desde dominios HTTPS; nunca debemos guardar o renderizar
 * una variante HTTP porque el navegador la bloquea cuando la app usa HTTPS.
 */
export function normalizeGooglePhotoUrl(url?: string | null): string {
  if (!url) return "";
  const value = url.trim();
  if (!value) return "";

  if (/^http:\/\/(?:[^/]+\.)?(googleusercontent\.com|googleapis\.com|gstatic\.com|google\.com)\//i.test(value)) {
    return `https://${value.slice("http://".length)}`;
  }

  return toHttps(value);
}

/**
 * Resuelve la URL de un medio (imagen de producto o foto de perfil).
 * - URLs absolutas (http/https/data/blob) se devuelven tal cual (con https si aplica).
 * - Rutas relativas: si hay API_BASE_URL se antepone; si no se dejan relativas
 *   para que las resuelva el rewrite de Next.js.
 */
export function resolveMediaUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return "";
  if (pathOrUrl.startsWith("data:") || pathOrUrl.startsWith("blob:")) return pathOrUrl;
  if (/^https?:\/\//i.test(pathOrUrl)) return toHttps(pathOrUrl);

  const p = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return API_BASE_URL ? `${API_BASE_URL}${p}` : p;
}

/**
 * Optimiza URLs de Cloudinary para servir WebP/AVIF automático (f_auto),
 * calidad óptima (q_auto) y, opcionalmente, un ancho máximo (w_).
 * Solo afecta a URLs de res.cloudinary.com; cualquier otra URL se devuelve intacta.
 *
 * Ejemplo:
 *   https://res.cloudinary.com/xyz/image/upload/v123/foto.png
 *   → https://res.cloudinary.com/xyz/image/upload/f_auto,q_auto,w_400/v123/foto.png
 */
export function optimizeCloudinaryUrl(
  url: string | null | undefined,
  options: { width?: number } = {}
): string {
  if (!url || !url.includes("res.cloudinary.com")) return url ?? "";

  const [base, query] = url.split("?");
  const marker = "/image/upload/";
  const idx = base.indexOf(marker);
  if (idx === -1) return url;

  const transforms = ["f_auto", "q_auto"];
  if (options.width) transforms.push(`w_${Math.round(options.width)}`);

  const insertAt = idx + marker.length;
  const optimized = `${base.slice(0, insertAt)}${transforms.join(",")}/${base.slice(insertAt)}`;
  return query ? `${optimized}?${query}` : optimized;
}
