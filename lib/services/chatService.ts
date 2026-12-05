import { fetchClient } from "../api/httpClient"
import { readBackendMessage } from "../api-errors"

/**
 * Mensajería cliente ↔ tienda (admin).
 *
 * Sin broker de mensajes (se descartó Kafka): el backend guarda el mensaje en Postgres y se lo
 * empuja por SSE (`GET /api/chat/stream`) a los dos participantes conectados, igual que las
 * notificaciones. Contrato (ya implementado en el backend, V30) en docs/mensajeria.md y en
 * C:\ApiProject\docs\Endpoints API.md → "Chat cliente ↔ tienda".
 */

const API = "api/chat"

export type ChatRole = "CLIENT" | "ADMIN"
export type ChatAudience = "client" | "admin"

export interface ChatMessage {
  id: number
  conversationId: number
  senderRole: ChatRole
  senderId?: number
  body: string
  createdAt: string
  /** null = el otro aún no lo ha leído. */
  readAt?: string | null
  /** Solo en el front: enviado sin confirmar todavía. */
  pending?: boolean
  /** Solo en el front: falló al enviar. */
  failed?: boolean
}

export interface ChatConversation {
  id: number
  clientId: number
  clientName: string
  clientPhoto?: string | null
  adminId: number
  businessName: string
  adminPhoto?: string | null
  /** Producto desde el que se abrió la conversación (opcional). */
  productId?: number | null
  productName?: string | null
  lastMessage?: Pick<ChatMessage, "body" | "senderRole" | "createdAt"> | null
  /** No leídos por quien consulta. */
  unreadCount: number
  updatedAt: string
}

/** El backend todavía no tiene el módulo: el front muestra una vista previa con datos de ejemplo. */
export class ChatUnavailableError extends Error {
  constructor() {
    super("La mensajería aún no está disponible en el servidor")
    this.name = "ChatUnavailableError"
  }
}

/** Sin toast genérico de 403: aquí se decide qué mostrar. */
const opts = (init: RequestInit = {}) => ({ ...init, handleForbidden: true })

/** 404 en una conversación concreta: no existe o no es tuya (el módulo sí existe). */
export class ChatNotFoundError extends Error {
  constructor(message = "Esta conversación ya no está disponible") {
    super(message)
    this.name = "ChatNotFoundError"
  }
}

/**
 * `moduleLevel`: rutas generales (lista, contador). Ahí un 404/501/403 significa que el backend no
 * tiene el módulo → vista previa. En rutas de una conversación, 404 = ajena o inexistente.
 */
async function ok<T>(res: Response, fallback: string, moduleLevel = false): Promise<T> {
  if (moduleLevel && [403, 404, 501].includes(res.status)) throw new ChatUnavailableError()
  if (res.status === 501) throw new ChatUnavailableError()
  if (res.status === 404) throw new ChatNotFoundError((await readBackendMessage(res)) || undefined)
  if (!res.ok) throw new Error((await readBackendMessage(res)) || fallback)
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

/** Mis conversaciones (cliente o tienda según el token), la más reciente primero. */
export async function fetchConversations(): Promise<ChatConversation[]> {
  const res = await fetchClient(`${API}/conversations`, opts())
  // 403 en la lista = la ruta aún no existe en el backend (Spring la niega por defecto).
  const data = await ok<ChatConversation[] | { content: ChatConversation[] }>(res, "No se pudieron cargar los chats", true)
  return Array.isArray(data) ? data : data?.content ?? []
}

/**
 * El cliente abre (o reutiliza) su conversación con una tienda. Idempotente por cliente×tienda.
 * `productId` debe ser de esa tienda: si el backend responde 404 por el producto, se reintenta sin él.
 * `message` (opcional) se guarda como primer mensaje.
 */
export async function startConversation(adminId: number, productId?: number, message?: string): Promise<ChatConversation> {
  const post = (withProduct: boolean) =>
    fetchClient(`${API}/conversations`, opts({
      method: "POST",
      body: JSON.stringify({
        adminId,
        productId: withProduct ? productId ?? null : null,
        ...(message?.trim() ? { message: message.trim() } : {}),
      }),
    }))
  let res = await post(true)
  if (res.status === 404 && productId != null) res = await post(false)
  if (res.status === 404) throw new ChatNotFoundError("No se encontró la tienda para abrir el chat")
  return ok<ChatConversation>(res, "No se pudo abrir el chat con la tienda")
}

/** Mensajes en orden cronológico. `beforeId` pagina hacia atrás. */
export async function fetchMessages(conversationId: number, beforeId?: number, limit = 50): Promise<ChatMessage[]> {
  const params = new URLSearchParams({ limit: String(limit) })
  if (beforeId) params.set("beforeId", String(beforeId))
  const res = await fetchClient(`${API}/conversations/${conversationId}/messages?${params}`, opts())
  const data = await ok<ChatMessage[]>(res, "No se pudieron cargar los mensajes")
  return [...(data ?? [])].sort((a, b) => a.id - b.id)
}

/** Mensajes posteriores a `afterId` (el backend los da ascendentes): ponerse al día al reconectar el SSE. */
export async function fetchMessagesAfter(conversationId: number, afterId: number): Promise<ChatMessage[]> {
  const params = new URLSearchParams({ afterId: String(afterId) })
  const res = await fetchClient(`${API}/conversations/${conversationId}/messages?${params}`, opts())
  const data = await ok<ChatMessage[]>(res, "No se pudieron cargar los mensajes")
  return [...(data ?? [])].sort((a, b) => a.id - b.id)
}

export async function sendMessage(conversationId: number, body: string): Promise<ChatMessage> {
  const res = await fetchClient(`${API}/conversations/${conversationId}/messages`, opts({
    method: "POST",
    body: JSON.stringify({ body }),
  }))
  return ok<ChatMessage>(res, "No se pudo enviar el mensaje")
}

export async function markConversationRead(conversationId: number): Promise<void> {
  const res = await fetchClient(`${API}/conversations/${conversationId}/read`, opts({ method: "PATCH" }))
  await ok<void>(res, "No se pudo marcar como leído")
}

/** Avisa "escribiendo…" al otro lado (el backend lo reenvía por SSE, sin guardarlo). */
export async function sendTyping(conversationId: number): Promise<void> {
  try {
    await fetchClient(`${API}/conversations/${conversationId}/typing`, opts({ method: "POST" }))
  } catch {
    // Es solo un indicador: si falla no pasa nada.
  }
}

export async function fetchChatUnreadCount(): Promise<number> {
  const res = await fetchClient(`${API}/unread-count`, opts())
  const data = await ok<{ unread: number }>(res, "", true)
  return Number(data?.unread) || 0
}

/** Ruta del SSE (relativa: pasa por el rewrite /api de next.config.mjs). */
export const CHAT_STREAM_PATH = `/${API}/stream`
