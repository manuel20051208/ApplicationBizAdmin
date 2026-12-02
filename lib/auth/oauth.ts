import { fetchClient } from "@/lib/api/httpClient";

/** Respuesta de POST /api/auth/oauth2/exchange (igual a /api/auth/refresh). */
export interface OAuth2ExchangeResponse {
  token: string;
  refreshToken: string;
  accountType: string;
  expiresInMs: number;
}

/** True si la URL trae la vuelta del login con Google (?code= nuevo o ?token= viejo). */
export function hasOAuthReturnParams(params: URLSearchParams): boolean {
  return params.has("code") || params.has("token");
}

/**
 * Login con Google (V19): el backend vuelve con `?code=` de un solo uso (60 s) que se canjea en
 * POST /api/auth/oauth2/exchange por token + refreshToken. Mientras el backend siga mandando
 * `?token=` se usa como respaldo si el canje falla. Devuelve null si no hay sesión que abrir.
 */
// El código sirve una sola vez: si el efecto corre dos veces (Strict Mode en desarrollo), las dos
// llamadas comparten el mismo canje en vez de gastar el código en la primera.
const inflightExchanges = new globalThis.Map<string, Promise<OAuthLogin | null>>();

type OAuthLogin = { token: string; refreshToken?: string };

export function resolveOAuthLogin(params: URLSearchParams): Promise<OAuthLogin | null> {
  const key = `${params.get("code") ?? ""}|${params.get("token") ?? ""}`;
  let pending = inflightExchanges.get(key);
  if (!pending) {
    pending = exchange(params);
    inflightExchanges.set(key, pending);
  }
  return pending;
}

async function exchange(params: URLSearchParams): Promise<OAuthLogin | null> {
  const code = params.get("code");
  const legacyToken = params.get("token");

  if (code) {
    try {
      const res = await fetchClient("api/auth/oauth2/exchange", {
        method: "POST",
        requireAuth: false,
        skipSessionCheck: true,
        body: JSON.stringify({ code }),
      });
      if (res.ok) {
        const data = (await res.json()) as OAuth2ExchangeResponse;
        if (data?.token) return { token: data.token, refreshToken: data.refreshToken };
      }
    } catch {
      // Sin red o backend caído: se intenta con el token viejo de la URL.
    }
  }

  return legacyToken ? { token: legacyToken } : null;
}
