import { toast } from "sonner";
import {
  getStoredUser,
  handleSessionExpired,
  isSessionExpired,
  touchSession,
} from "@/lib/auth/session";
import { API_BASE_URL } from "@/lib/config";

export { API_BASE_URL };

export interface FetchOptions extends RequestInit {
  /** Si true (default), envía Authorization: Bearer &lt;token&gt; */
  requireAuth?: boolean;
  /** Omite validación de sesión (login/register). */
  skipSessionCheck?: boolean;
  /**
   * Si true, no muestra el toast genérico de 403: el llamador muestra el
   * mensaje del backend (p. ej. cupón exclusivo en la compra).
   */
  handleForbidden?: boolean;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// Evita redirigir varias veces si fallan varias peticiones en paralelo con 401.
// Se reinicia solo, porque la redirección recarga la página.
let sessionRejectedHandled = false;

function buildUrl(endpoint: string): string {
  const path = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  return endpoint.startsWith("http") ? endpoint : `${API_BASE_URL}${path}`;
}

function ensureValidSession(skipSessionCheck: boolean): void {
  if (skipSessionCheck || typeof window === "undefined") return;
  const user = getStoredUser();
  if (!user?.token) {
    throw new ApiError("No hay una sesión autenticada", 401);
  }
  if (isSessionExpired(user)) {
    handleSessionExpired("Tu sesión expiró por inactividad. Inicia sesión de nuevo.");
    throw new ApiError("Sesión expirada", 401);
  }
}

export async function fetchClient(
  endpoint: string,
  options: FetchOptions = {}
): Promise<Response> {
  const {
    requireAuth = true,
    skipSessionCheck = false,
    handleForbidden = false,
    ...customOptions
  } = options;

  if (requireAuth) {
    ensureValidSession(skipSessionCheck);
  }

  const headers = new Headers(customOptions.headers || {});

  if (
    !(customOptions.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  if (requireAuth) {
    const user = getStoredUser();
    // Todas las peticiones protegidas deben viajar autenticadas, incluidas
    // las que usan FormData como la subida de la foto de perfil.
    if (!user?.token) {
      throw new ApiError("No hay un token de autenticación", 401);
    }
    headers.set("Authorization", `Bearer ${user.token}`);
    touchSession(user.role);
  }

  const config: RequestInit = {
    ...customOptions,
    headers,
  };

  const url = buildUrl(endpoint);

  try {
    const response = await fetch(url, config);

    if (!response.ok) {
      if (response.status === 401 && requireAuth) {
        // El backend ya no acepta el token (API reiniciada, token vencido o
        // revocado): cerrar la sesión y llevar al login con un mensaje claro,
        // igual que la expiración por inactividad.
        console.warn(`[HTTP 401] Petición no autorizada a ${url}`);
        if (!sessionRejectedHandled) {
          sessionRejectedHandled = true;
          handleSessionExpired("Tu sesión ya no es válida. Inicia sesión de nuevo.");
        }
      } else if (response.status === 403 && !handleForbidden) {
        toast.error("No tienes permisos para realizar esta acción.");
      // Un 500 significa que Spring respondió, aunque haya fallado internamente.
      // Solo marcamos el backend como caído cuando el proxy devuelve un gateway error.
      } else if ([502, 503, 504].includes(response.status)) {
        import("@/lib/api-errors").then(({ triggerOfflineNotification }) => {
          triggerOfflineNotification();
        });
      }
    }

    return response;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      throw error;
    }
    import("@/lib/api-errors").then(({ triggerOfflineNotification }) => {
      triggerOfflineNotification();
    });
    throw error;
  }
}

/** Parsea JSON y lanza si la respuesta no es ok (útil en servicios). */
export async function fetchJson<T>(
  endpoint: string,
  options: FetchOptions = {}
): Promise<T> {
  const res = await fetchClient(endpoint, options);
  if (!res.ok) {
    let message = `Error ${res.status}`;
    try {
      const data = await res.json();
      if (typeof data === "object" && data && "message" in data) {
        message = String((data as { message: string }).message);
      }
    } catch {
      // sin cuerpo JSON
    }
    throw new ApiError(message, res.status);
  }
  return res.json() as Promise<T>;
}
