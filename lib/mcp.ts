/**
 * Conexión de una IA (Claude Code) al servidor MCP del backend.
 *
 * La URL del comando NO se escribe a mano: sale del mismo `BACKEND_URL` que usa todo el front
 * (next.config.mjs → `NEXT_PUBLIC_BACKEND_URL`). Así la guía siempre apunta al backend que
 * emitió la key, que es el único donde esa key existe:
 *  - `pnpm dev` con `.env.local` → http://localhost:8081 (backend local).
 *  - Build de producción (Vercel) → la variable de Vercel (o https://bizadmin.duckdns.org por defecto).
 *  - `pnpm dev` apuntando a la VM → la URL de la VM (el entorno se decide por el backend, no por NODE_ENV).
 */
import { BACKEND_URL } from "@/lib/config"

export type McpEnvironment = "local" | "remote" | "unconfigured"

export interface McpTarget {
  environment: McpEnvironment
  /** Nombre del servidor en Claude Code. Distinto en local para que convivan los dos. */
  serverName: string
  /** URL completa del endpoint MCP (`<backend>/mcp`). */
  endpoint: string
  /** Host legible para mostrar (p. ej. `localhost:8081`). */
  host: string
}

const MCP_PATH = "/mcp"
const PLACEHOLDER_BACKEND = "https://<url-del-backend>"

const SERVER_NAMES: Record<McpEnvironment, string> = {
  local: "bizadmin-local",
  remote: "bizadmin",
  unconfigured: "bizadmin",
}

/** localhost, 127.x, ::1, *.local y rangos privados (10/8, 172.16/12, 192.168/16). */
function isLocalHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase()
  if (host === "localhost" || host === "::1" || host.endsWith(".local")) return true
  const octets = host.split(".").map(Number)
  if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n))) return false
  const [a, b] = octets
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
}

/** Resuelve a qué backend debe conectarse la IA, a partir de una URL base. */
export function resolveMcpTarget(backendUrl: string = BACKEND_URL): McpTarget {
  const base = backendUrl.replace(/\/+$/, "")
  let url: URL
  try {
    url = new URL(base)
  } catch {
    return {
      environment: "unconfigured",
      serverName: SERVER_NAMES.unconfigured,
      endpoint: `${PLACEHOLDER_BACKEND}${MCP_PATH}`,
      host: "",
    }
  }
  const environment: McpEnvironment = isLocalHost(url.hostname) ? "local" : "remote"
  return {
    environment,
    serverName: SERVER_NAMES[environment],
    endpoint: `${base}${MCP_PATH}`,
    host: url.host,
  }
}

/** Destino del build actual (se calcula una vez: `BACKEND_URL` es constante en el bundle). */
export const MCP_TARGET = resolveMcpTarget()

/** Comando listo para pegar en la terminal. */
export function buildMcpConnectCommand(key: string, target: McpTarget = MCP_TARGET): string {
  return `claude mcp add --transport http ${target.serverName} ${target.endpoint} --header "X-API-Key: ${key}"`
}
