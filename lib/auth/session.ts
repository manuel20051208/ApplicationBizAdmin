import {
  ACTIVE_ROLE_KEY,
  ADMIN_COOKIE,
  ADMIN_SESSION_KEY,
  CLIENT_COOKIE,
  CLIENT_SESSION_KEY,
  LEGACY_USER_STORAGE_KEY,
  SESSION_COOKIE_MAX_AGE_SEC,
  SESSION_INACTIVITY_MS,
} from "@/lib/auth/constants";
import { isJwtExpired } from "@/lib/auth/jwt";

export type AccountType = "ADMIN" | "CLIENT";
export type AuthRole = "admin" | "customer";

export interface UserData {
  id: number | null;
  fullName: string;
  email: string;
  phone: number | string;
  businessName: string | null;
  accountType: AccountType;
  role: AuthRole;
  token?: string;
  /** Refresh token (rotativo) para renovar el access token en POST /api/auth/refresh. */
  refreshToken?: string;
  lastActivityAt?: number;
  profilePhoto?: string;    // URL de Cloudinary (subida por el usuario)
  profilePhotoUrl?: string; // URL de Google OAuth2
  fotoPerfil?: string;
  photo?: string;
  colorTypes?: string;      // enum ColorTypes del backend (VERDE/AZUL/VIOLETA/AMBAR/ROSA)
  address?: string;
  /** Módulos del negocio del admin (tienda / servicios), cacheados para pintar el menú sin esperar la API. */
  storeEnabled?: boolean;
  servicesEnabled?: boolean;
}

/** Sub-objeto que devuelve el backend en respuestas de registro */
export interface AuthApiUsuario {
  id?: number;
  usuario?: string;    // username en español
  nombre?: string;     // fullName en español
  email?: string;
  username?: string;
  fullName?: string;
  name?: string;
  colorTypes?: string;
}

export interface AuthApiResponse {
  // Campos de nivel superior (login y register)
  id?: number;
  username?: string;
  fullName?: string;
  nombre?: string;     // alias español de fullName
  email?: string;
  phone?: number | string;
  businessName?: string | null;
  accountType?: string;
  token: string;
  /** Viene en el login y en el canje de Google; el registro ya no devuelve sesión (V20). */
  refreshToken?: string;
  message?: string;
  mensaje?: string;    // alias español de message
  profilePhoto?: string;
  profilePhotoUrl?: string;
  fotoPerfil?: string;
  photo?: string;
  colorTypes?: string;      // enum ColorTypes del backend
  address?: string;
  // Objeto anidado que devuelve el backend en registro
  usuario?: AuthApiUsuario;
}

function sessionKeyForRole(role: AuthRole): string {
  return role === "admin" ? ADMIN_SESSION_KEY : CLIENT_SESSION_KEY;
}

function cookieForRole(role: AuthRole): string {
  return role === "admin" ? ADMIN_COOKIE : CLIENT_COOKIE;
}

function normalizeAccountType(
  raw: string | undefined,
  role: AuthRole
): AccountType {
  let accountType = raw || (role === "admin" ? "ADMIN" : "CLIENT");
  if (accountType === "USER") accountType = "ADMIN";
  return accountType === "CLIENT" ? "CLIENT" : "ADMIN";
}

function migrateLegacySession(): void {
  if (typeof window === "undefined") return;
  const legacy = localStorage.getItem(LEGACY_USER_STORAGE_KEY);
  if (!legacy) return;
  try {
    const parsed = JSON.parse(legacy) as UserData;
    const role: AuthRole =
      parsed.role ?? (parsed.accountType === "CLIENT" ? "customer" : "admin");
    if (!parsed.lastActivityAt) parsed.lastActivityAt = Date.now();
    localStorage.setItem(sessionKeyForRole(role), JSON.stringify(parsed));
    localStorage.setItem(ACTIVE_ROLE_KEY, role);
    localStorage.removeItem(LEGACY_USER_STORAGE_KEY);
  } catch {
    localStorage.removeItem(LEGACY_USER_STORAGE_KEY);
  }
}

function readSession(role: AuthRole): UserData | null {
  if (typeof window === "undefined") return null;
  migrateLegacySession();
  try {
    const stored = localStorage.getItem(sessionKeyForRole(role));
    if (stored) return JSON.parse(stored) as UserData;
  } catch (e) {
    console.error("Error parsing session", e);
  }
  return null;
}

function writeSession(role: AuthRole, user: UserData): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(sessionKeyForRole(role), JSON.stringify(user));
  // Evita escrituras redundantes: cada setItem dispara "storage" en las otras pestañas.
  if (localStorage.getItem(ACTIVE_ROLE_KEY) !== role) {
    localStorage.setItem(ACTIVE_ROLE_KEY, role);
  }
  // La clave legacy no se escribe: migrateLegacySession() la movía y borraba
  // en la siguiente lectura, generando tres escrituras extra por cada cambio.
}

function setAuthCookie(role: AuthRole): void {
  if (typeof document === "undefined") return;
  const name = cookieForRole(role);
  document.cookie = `${name}=authenticated; path=/; max-age=${SESSION_COOKIE_MAX_AGE_SEC}; SameSite=Lax`;
}

function clearAuthCookie(name: string): void {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

export function getActiveRole(): AuthRole | null {
  if (typeof window === "undefined") return null;
  migrateLegacySession();
  const stored = localStorage.getItem(ACTIVE_ROLE_KEY);
  if (stored === "admin" || stored === "customer") return stored;
  return null;
}

export function getStoredUser(role?: AuthRole): UserData | null {
  if (typeof window === "undefined") return null;
  migrateLegacySession();

  if (role) return readSession(role);

  const active = getActiveRole();
  if (active) return readSession(active);

  return readSession("admin") ?? readSession("customer");
}

/**
 * Intervalo mínimo entre escrituras de actividad. La inactividad se mide en
 * minutos (SESSION_INACTIVITY_MS), así que 15 s de resolución sobra y evita
 * escribir localStorage en cada scroll, clic o petición.
 */
const TOUCH_THROTTLE_MS = 15_000;

export function touchSession(role?: AuthRole): void {
  const user = getStoredUser(role);
  if (!user) return;
  // Una sesión ya vencida por inactividad no se revive con actividad posterior;
  // SessionProvider se encarga de cerrarla.
  if (isSessionInactive(user)) return;
  const now = Date.now();
  if (user.lastActivityAt && now - user.lastActivityAt < TOUCH_THROTTLE_MS) return;
  const r = role ?? user.role;
  writeSession(r, { ...user, lastActivityAt: now });
  // La cookie dura SESSION_INACTIVITY_MS y antes solo se creaba al iniciar
  // sesión: a los 30 min de entrar, aunque el usuario siguiera activo, proxy.ts
  // lo mandaba a /login. Renovarla con la actividad mantiene ambos relojes iguales.
  setAuthCookie(r);
}

/**
 * Indica si un evento "storage" (cambio hecho en OTRA pestaña) modificó datos
 * del perfil. Ignora los cambios que solo actualizan `lastActivityAt`: sin este
 * filtro, dos pestañas abiertas se despertaban entre sí en un bucle infinito de
 * peticiones de perfil.
 */
export function isProfileStorageChange(event: StorageEvent): boolean {
  // key === null significa localStorage.clear() (por ejemplo, un logout).
  if (event.key === null) return true;
  if (event.key !== ADMIN_SESSION_KEY && event.key !== CLIENT_SESSION_KEY) return false;
  const strip = (raw: string | null) => {
    if (!raw) return raw;
    try {
      const { lastActivityAt: _ignored, ...rest } = JSON.parse(raw) as UserData;
      return JSON.stringify(rest);
    } catch {
      return raw;
    }
  };
  return strip(event.oldValue) !== strip(event.newValue);
}

export function isSessionInactive(user: UserData): boolean {
  const last = user.lastActivityAt ?? 0;
  if (!last) return false;
  return Date.now() - last > SESSION_INACTIVITY_MS;
}

export function isSessionExpired(user?: UserData | null): boolean {
  if (!user) user = getStoredUser();
  if (!user?.token) return !user;
  // Con refresh token, un access token vencido no cierra la sesión: fetchClient lo renueva.
  if (isJwtExpired(user.token) && !user.refreshToken) return true;
  if (isSessionInactive(user)) return true;
  return false;
}

/**
 * Mezcla `updates` en la sesión guardada. Con `role` escribe en ESA sesión; sin él, en la activa.
 * Las pantallas de admin y de portal pasan su rol: si en el mismo navegador hay sesión de los dos,
 * una pestaña del admin no debe escribir su foto o nombre en la sesión del cliente (ni al revés).
 */
export function updateStoredUser(updates: Partial<UserData>): void;
export function updateStoredUser(role: AuthRole, updates: Partial<UserData>): void;
export function updateStoredUser(
  roleOrUpdates: AuthRole | Partial<UserData>,
  maybeUpdates?: Partial<UserData>
): void {
  const role = typeof roleOrUpdates === "string" ? roleOrUpdates : undefined;
  const updates = typeof roleOrUpdates === "string" ? maybeUpdates ?? {} : roleOrUpdates;
  const user = getStoredUser(role);
  if (!user) return;
  writeSession(role ?? user.role, { ...user, ...updates, lastActivityAt: Date.now() });
}

export function clearAuthSession(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ADMIN_SESSION_KEY);
  localStorage.removeItem(CLIENT_SESSION_KEY);
  localStorage.removeItem(LEGACY_USER_STORAGE_KEY);
  localStorage.removeItem(ACTIVE_ROLE_KEY);
  clearAuthCookie(ADMIN_COOKIE);
  clearAuthCookie(CLIENT_COOKIE);
}

/**
 * Avisa al backend para que invalide el access token y el refresh token de esta sesión
 * (POST /api/auth/logout). Sin esperar respuesta: `keepalive` deja terminar la petición aunque
 * la página navegue al login.
 */
function revokeServerSession(user: UserData | null): void {
  // Público desde c78996e: revoca el refresh del body aunque el access token esté vencido o falte.
  if (!user?.token && !user?.refreshToken) return;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (user.token) headers.Authorization = `Bearer ${user.token}`;
  try {
    void fetch("/api/auth/logout", {
      method: "POST",
      keepalive: true,
      headers,
      body: JSON.stringify(user.refreshToken ? { refreshToken: user.refreshToken } : {}),
    }).catch(() => {});
  } catch {
    // Sin red: la sesión local se borra igual.
  }
}

export function logout(role?: AuthRole): void {
  if (typeof window === "undefined") return;
  revokeServerSession(getStoredUser(role));
  if (role) {
    localStorage.removeItem(sessionKeyForRole(role));
    clearAuthCookie(cookieForRole(role));
    const active = getActiveRole();
    if (active === role) {
      localStorage.removeItem(ACTIVE_ROLE_KEY);
      localStorage.removeItem(LEGACY_USER_STORAGE_KEY);
    }
    return;
  }
  clearAuthSession();
}

export function saveAuthSession(
  data: AuthApiResponse,
  role: AuthRole,
  formData?: {
    name?: string;
    email?: string;
    phone?: string;
    nameBusiness?: string;
    address?: string;
  }
): void {
  if (typeof window === "undefined") return;

  // Normalizar: el backend puede devolver los datos dentro de `usuario` (registro)
  // o directamente en la raíz (login)
  const u = data.usuario ?? {};

  const resolvedId: number | null = data.id ?? u.id ?? null;

  const rawFullName = data.fullName || data.nombre || u.nombre || u.fullName || u.name || formData?.name || "";
  const resolvedFullName: string = rawFullName.trim() || "No especificado";

  const rawEmail = data.email || u.email || formData?.email || "";
  const resolvedEmail: string = rawEmail.trim() || "No especificado";

  const rawPhone = (data.phone ?? formData?.phone ?? "").toString();
  const resolvedPhone = rawPhone.trim() && rawPhone.trim() !== "0" && rawPhone.trim() !== "null" ? rawPhone.trim() : "No especificado";

  const rawBusinessName = (data.businessName || formData?.nameBusiness || "").toString();
  const resolvedBusinessName = rawBusinessName.trim() || "No especificado";

  const accountType = normalizeAccountType(data.accountType, role);
  const now = Date.now();

  const photo = data.photo ?? data.profilePhotoUrl ?? data.profilePhoto ?? data.fotoPerfil;
  const profilePhotoUrl = data.profilePhotoUrl ?? data.photo ?? data.profilePhoto;
  const profilePhoto = data.profilePhoto ?? data.photo ?? data.profilePhotoUrl;
  const fotoPerfil = data.fotoPerfil ?? data.photo ?? data.profilePhotoUrl;

  const userData: UserData = {
    id: resolvedId,
    fullName: resolvedFullName,
    email: resolvedEmail,
    phone: resolvedPhone,
    businessName: resolvedBusinessName,
    accountType,
    role,
    token: data.token,
    refreshToken: data.refreshToken || undefined,
    lastActivityAt: now,
    profilePhotoUrl,
    profilePhoto,
    fotoPerfil,
    photo,
    colorTypes: (data.colorTypes || u.colorTypes || "").toUpperCase() || undefined,
    address: (data.address || formData?.address || "").trim() || "No especificado",
  };

  writeSession(role, userData);
  setAuthCookie(role);

  if (role === "admin") {
    localStorage.removeItem(CLIENT_SESSION_KEY);
    clearAuthCookie(CLIENT_COOKIE);
  } else {
    localStorage.removeItem(ADMIN_SESSION_KEY);
    clearAuthCookie(ADMIN_COOKIE);
  }
}

export function getLoginRedirectPath(): string {
  return "/login";
}

export function handleSessionExpired(message?: string): void {
  clearAuthSession();
  if (typeof window === "undefined") return;
  if (message) {
    sessionStorage.setItem("biz-session-expired-msg", message);
  }
  window.location.href = getLoginRedirectPath();
}
