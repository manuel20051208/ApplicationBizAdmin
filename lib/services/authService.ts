export type {
  AccountType,
  AuthApiResponse,
  AuthRole,
  UserData,
} from "@/lib/auth/session";

export {
  clearAuthSession,
  getActiveRole,
  getLoginRedirectPath,
  getStoredUser,
  handleSessionExpired,
  isSessionExpired,
  logout,
  saveAuthSession,
  touchSession,
  updateStoredUser,
} from "@/lib/auth/session";

import { fetchClient } from "@/lib/api/httpClient";
import type { AuthApiResponse, AuthRole } from "@/lib/auth/session";
import { saveAuthSession } from "@/lib/auth/session";

export interface LoginCredentials {
  identifier: string;
  password: string;
}

export async function login(
  role: AuthRole,
  credentials: LoginCredentials
): Promise<AuthApiResponse> {
  const endpoint = role === "admin" ? "api/user/login" : "api/client/login";
  const body = {
    email: credentials.identifier,
    password: credentials.password,
  };

  const res = await fetchClient(endpoint, {
    method: "POST",
    requireAuth: false,
    skipSessionCheck: true,
    // El 403 aquí es "correo sin verificar": lo muestra el aviso del login, no el toast genérico.
    handleForbidden: true,
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    // V20: el backend valida la contraseña y DESPUÉS responde 403 si el correo no está verificado.
    if (res.status === 403) {
      const { readBackendMessage } = await import("@/lib/api-errors");
      throw new EmailNotVerifiedError(
        credentials.identifier.trim(),
        (await readBackendMessage(res)) || "Tu correo aún no está verificado."
      );
    }
    const { getLoginErrorMessage } = await import("@/lib/api-errors");
    throw new Error(await getLoginErrorMessage(res));
  }
  return res.json();
}

/** Login con contraseña correcta pero correo sin verificar (403, V20). */
export class EmailNotVerifiedError extends Error {
  readonly email: string;

  constructor(email: string, message: string) {
    super(message);
    this.name = "EmailNotVerifiedError";
    this.email = email;
  }
}

export interface RegisterAdminPayload {
  password: string;
  fullName: string;
  email: string;
  phone: number;
  businessName: string;
}

export interface RegisterClientPayload {
  password: string;
  fullName: string;
  email: string;
  phone: number;
  businessName?: string;
}

export async function register(
  role: AuthRole,
  payload: RegisterAdminPayload | RegisterClientPayload
): Promise<AuthApiResponse> {
  const endpoint = role === "admin" ? "api/user/register" : "api/client/register";
  const res = await fetchClient(endpoint, {
    method: "POST",
    requireAuth: false,
    skipSessionCheck: true,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const { getRegisterErrorMessage } = await import("@/lib/api-errors");
    throw new Error(await getRegisterErrorMessage(res));
  }
  return res.json();
}

/** Login + persistencia de sesión en un solo paso. */
export async function loginAndSave(
  role: AuthRole,
  credentials: LoginCredentials,
  formData?: Parameters<typeof saveAuthSession>[2]
): Promise<AuthApiResponse> {
  const data = await login(role, credentials);
  saveAuthSession(data, role, formData);
  return data;
}

/**
 * Registro (V20): el backend crea la cuenta SIN sesión (token null) y manda un correo de
 * verificación. En ese caso no se guarda nada y se devuelve `pendingVerification: true`.
 * Si un backend viejo devuelve token, se guarda la sesión como antes.
 */
export async function registerAndSave(
  role: AuthRole,
  payload: RegisterAdminPayload | RegisterClientPayload,
  formData?: Parameters<typeof saveAuthSession>[2]
): Promise<AuthApiResponse & { pendingVerification?: boolean }> {
  const data = await register(role, payload);
  if (!data.token) return { ...data, pendingVerification: true };
  saveAuthSession(data, role, formData);
  return data;
}

// ==================== OLVIDÉ MI CONTRASEÑA (V18) ====================
// Sirven para admin y cliente, y van sin token.

const FORGOT_PASSWORD_FALLBACK =
  "Si el correo esta registrado, te enviamos un codigo para restablecer la contrasena.";

async function readAuthMessage(res: Response): Promise<string | null> {
  const { readBackendMessage } = await import("@/lib/api-errors");
  return readBackendMessage(res);
}

/**
 * POST /api/auth/forgot-password { email } → siempre 202 con el mismo `message`
 * (exista o no la cuenta), que se muestra tal cual. 400 solo si el email va vacío.
 */
export async function requestPasswordReset(email: string): Promise<string> {
  const res = await fetchClient("api/auth/forgot-password", {
    method: "POST",
    requireAuth: false,
    skipSessionCheck: true,
    body: JSON.stringify({ email: email.trim() }),
  });
  const message = await readAuthMessage(res);
  if (!res.ok) throw new Error(message || `No se pudo enviar el código (${res.status})`);
  return message || FORGOT_PASSWORD_FALLBACK;
}

/**
 * POST /api/auth/reset-password { email, code, newPassword } → 204. Cierra las sesiones abiertas
 * de esa cuenta. 400 = código incorrecto/vencido/reemplazado, demasiados intentos (5 por código,
 * 10 por cuenta en 24 h) o contraseña que no cumple; el `message` se muestra tal cual.
 */
export async function resetPassword(email: string, code: string, newPassword: string): Promise<void> {
  const res = await fetchClient("api/auth/reset-password", {
    method: "POST",
    requireAuth: false,
    skipSessionCheck: true,
    body: JSON.stringify({ email: email.trim(), code: code.trim(), newPassword }),
  });
  if (!res.ok) {
    const message = await readAuthMessage(res);
    throw new Error(message || "El código no es válido o ya venció. Pide otro código.");
  }
}

// ==================== VERIFICACIÓN DE CORREO (V20) ====================

/**
 * POST /api/auth/verify-email { email, code } → 204 (correo verificado; después se inicia sesión
 * normal). 400 = código incorrecto/vencido/reemplazado o demasiados intentos. Público.
 */
export async function verifyEmail(email: string, code: string): Promise<void> {
  const res = await fetchClient("api/auth/verify-email", {
    method: "POST",
    requireAuth: false,
    skipSessionCheck: true,
    body: JSON.stringify({ email: email.trim(), code: code.trim() }),
  });
  if (!res.ok) {
    const message = await readAuthMessage(res);
    throw new Error(message || "El código no es válido o ya venció. Pide otro código.");
  }
}

/**
 * POST /api/auth/resend-verification { email } → siempre 202 con el mismo `message`
 * (exista o no la cuenta, o si ya está verificada). 400 solo si falta el email.
 */
export async function resendVerification(email: string): Promise<string> {
  const res = await fetchClient("api/auth/resend-verification", {
    method: "POST",
    requireAuth: false,
    skipSessionCheck: true,
    body: JSON.stringify({ email: email.trim() }),
  });
  const message = await readAuthMessage(res);
  if (!res.ok) throw new Error(message || `No se pudo reenviar el código (${res.status})`);
  return message || "Si hay una cuenta sin verificar con ese correo, te enviamos un código nuevo.";
}

/**
 * Cierra la sesión en todos los dispositivos (POST /api/auth/logout-all): revoca
 * todos los refresh tokens de la cuenta y el access token actual. Después borra la
 * sesión local de ese rol.
 */
export async function logoutAllDevices(role: AuthRole): Promise<void> {
  const res = await fetchClient("api/auth/logout-all", { method: "POST" });
  if (!res.ok && res.status !== 401) {
    const { readBackendMessage } = await import("@/lib/api-errors");
    throw new Error(
      (await readBackendMessage(res)) || `No se pudieron cerrar las sesiones (${res.status})`
    );
  }
  const { logout } = await import("@/lib/auth/session");
  logout(role);
}
