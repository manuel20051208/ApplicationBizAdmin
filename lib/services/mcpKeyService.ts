import { fetchClient } from "../api/httpClient";
import { readBackendMessage } from "@/lib/api-errors";

/**
 * API keys del servidor MCP del backend (`/api/user/mcp-keys`, ADMIN con el Bearer de siempre).
 * La key solo sirve para `POST /mcp` (header `X-API-Key`); el front no llama a /mcp, solo las gestiona.
 */
export interface McpKey {
  id: number;
  name: string;
  /** Primeros caracteres de la key, p. ej. "bz_DkiXQLm". */
  prefix: string;
  createdAt: string;
  /** null si la key nunca se usó. */
  lastUsedAt: string | null;
}

/** Respuesta del POST: trae la key completa UNA sola vez (no guardarla en ningún lado). */
export interface CreatedMcpKey {
  id: number;
  name: string;
  prefix: string;
  key: string;
  createdAt: string;
}

export const MCP_KEY_NAME_MAX = 100;
export const MCP_KEYS_MAX_ACTIVE = 10;

/** GET → solo las activas, las más nuevas primero. */
export async function fetchMcpKeys(): Promise<McpKey[]> {
  const res = await fetchClient("api/user/mcp-keys");
  if (!res.ok) {
    throw new Error((await readBackendMessage(res)) ?? "No se pudieron cargar las API keys");
  }
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

/** POST → 201 con la key completa; 400 sin nombre; 409 si ya hay 10 activas. */
export async function createMcpKey(name: string): Promise<CreatedMcpKey> {
  const res = await fetchClient("api/user/mcp-keys", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
  if (!res.ok) {
    throw new Error((await readBackendMessage(res)) ?? "No se pudo generar la API key");
  }
  return res.json();
}

/** DELETE → 204, revoca al instante (idempotente); 404 si es de otro admin. */
export async function revokeMcpKey(id: number): Promise<void> {
  const res = await fetchClient(`api/user/mcp-keys/${id}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) {
    throw new Error((await readBackendMessage(res)) ?? "No se pudo revocar la API key");
  }
}
