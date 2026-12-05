"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { getStoredUser } from "@/lib/auth/session"
import { refreshSession } from "@/lib/api/httpClient"
import {
  CHAT_STREAM_PATH,
  ChatUnavailableError,
  fetchChatUnreadCount,
  fetchConversations,
  fetchMessages,
  fetchMessagesAfter,
  markConversationRead,
  sendMessage,
  sendTyping,
  startConversation,
  type ChatAudience,
  type ChatConversation,
  type ChatMessage,
  type ChatRole,
} from "@/lib/services/chatService"

/** Evento de ventana para que el contador del encabezado se actualice al leer un chat. */
export const CHAT_UNREAD_EVENT = "chat-unread-changed"

const TYPING_VISIBLE_MS = 4000
const TYPING_SEND_EVERY_MS = 2500

/* ------------------------------------------------------------------ */
/* Vista previa: mientras el backend no tenga /api/chat se muestran    */
/* conversaciones de ejemplo (claramente marcadas) para ver el diseño. */
/* ------------------------------------------------------------------ */

function minutesAgo(m: number) {
  return new Date(Date.now() - m * 60_000).toISOString()
}

function previewData(audience: ChatAudience): { conversations: ChatConversation[]; messages: Record<number, ChatMessage[]> } {
  const me: ChatRole = audience === "client" ? "CLIENT" : "ADMIN"
  const other: ChatRole = me === "CLIENT" ? "ADMIN" : "CLIENT"
  const people =
    audience === "client"
      ? [
          { name: "Tecno Barranquilla", product: "Audífonos inalámbricos Pro" },
          { name: "Cocina & Casa", product: "Sartén antiadherente 28 cm" },
          { name: "Deportes del Caribe", product: null },
        ]
      : [
          { name: "Laura Gómez", product: "Audífonos inalámbricos Pro" },
          { name: "Carlos Ruiz", product: "Teclado mecánico RGB" },
          { name: "Valentina Ortiz", product: null },
        ]
  const scripts: [ChatRole, string, number][][] = [
    [
      [me, "Hola, ¿los audífonos tienen garantía?", 42],
      [other, "¡Hola! Sí, tienen 12 meses de garantía directa con nosotros.", 40],
      [me, "Perfecto. ¿Hacen envíos a Soledad?", 39],
      [other, "Claro, llegan en 24 horas y el envío es gratis desde $99.000 🙌", 3],
    ],
    [
      [me, "Buenas tardes, ¿la sartén sirve para estufa de inducción?", 60 * 5],
      [other, "Buenas tardes. Sí, tiene fondo apto para inducción.", 60 * 4],
      [me, "Gracias, la pido hoy.", 60 * 4 - 2],
    ],
    [
      [other, "¡Gracias por tu compra! Tu pedido ya salió.", 60 * 26],
      [me, "Genial, muchas gracias.", 60 * 25],
    ],
  ]
  const messages: Record<number, ChatMessage[]> = {}
  const conversations = people.map((p, i) => {
    const id = -(i + 1)
    messages[id] = scripts[i].map(([role, body, ago], j) => ({
      id: i * 100 + j + 1,
      conversationId: id,
      senderRole: role,
      body,
      createdAt: minutesAgo(ago),
      readAt: i === 0 && j === scripts[i].length - 1 ? null : minutesAgo(ago - 1),
    }))
    const last = messages[id][messages[id].length - 1]
    return {
      id,
      clientId: 1,
      clientName: audience === "client" ? "Tú" : p.name,
      adminId: 1,
      businessName: audience === "client" ? p.name : "Mi tienda",
      productName: p.product,
      lastMessage: { body: last.body, senderRole: last.senderRole, createdAt: last.createdAt },
      unreadCount: i === 0 ? 1 : 0,
      updatedAt: last.createdAt,
    } satisfies ChatConversation
  })
  return { conversations, messages }
}

/* ------------------------------------------------------------------ */
/* SSE del chat (GET /api/chat/stream, con Bearer por el rewrite /api). */
/* El backend acepta varias conexiones por usuario, así que la página   */
/* de mensajes y el contador del encabezado abren cada uno la suya.     */
/* ------------------------------------------------------------------ */

type StreamRole = "admin" | "customer"

function connectChatStream(
  role: StreamRole,
  handlers: {
    onEvent: (type: string, payload: Record<string, unknown>) => void
    onConnectedChange?: (connected: boolean) => void
    /** Se llama justo antes de cada reconexión (no en la primera). */
    onReconnect?: () => void
  }
): () => void {
  let active = true
  let controller = new AbortController()
  let reconnect: ReturnType<typeof setTimeout> | undefined
  let retryCount = 0

  const connect = async () => {
    const user = getStoredUser(role)
    if (!user?.token) return
    try {
      const res = await fetch(CHAT_STREAM_PATH, {
        signal: controller.signal,
        cache: "no-store",
        headers: { Authorization: `Bearer ${user.token}`, Accept: "text/event-stream" },
      })
      if (!res.ok) {
        if (res.status === 401 && (await refreshSession(user.token))) {
          if (active) reconnect = setTimeout(connect, 0)
          return
        }
        if ([401, 403, 404, 501].includes(res.status)) return
        throw new Error(`SSE HTTP ${res.status}`)
      }
      retryCount = 0
      handlers.onConnectedChange?.(true)
      const reader = res.body?.getReader()
      if (!reader) throw new Error("SSE sin cuerpo")
      const decoder = new TextDecoder()
      let buffer = ""
      while (active) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const parts = buffer.replace(/\r\n/g, "\n").split("\n\n")
        buffer = parts.pop() || ""
        for (const part of parts) {
          let eventName = ""
          let data = ""
          for (const line of part.split("\n")) {
            if (line.startsWith("event:")) eventName = line.slice(6).trim()
            else if (line.startsWith("data:")) data += line.slice(5).trim()
          }
          if (!data) continue
          try {
            const payload = JSON.parse(data) as Record<string, unknown>
            handlers.onEvent(String(payload.type ?? eventName ?? "").toUpperCase(), payload)
          } catch {
            // No es JSON: se ignora.
          }
        }
      }
      throw new Error("SSE cerrado")
    } catch (err) {
      handlers.onConnectedChange?.(false)
      if (!active || (err as Error)?.name === "AbortError") return
      controller = new AbortController()
      const delay = Math.min(30_000, 2_000 * 2 ** retryCount)
      retryCount += 1
      reconnect = setTimeout(() => {
        handlers.onReconnect?.()
        connect()
      }, delay)
    }
  }

  connect()
  return () => {
    active = false
    controller.abort()
    if (reconnect) clearTimeout(reconnect)
    handlers.onConnectedChange?.(false)
  }
}

/* ------------------------------------------------------------------ */

function sortConversations(list: ChatConversation[]) {
  return [...list].sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt))
}

function emitUnreadChanged() {
  window.dispatchEvent(new Event(CHAT_UNREAD_EVENT))
}

/**
 * Estado completo del chat: lista de conversaciones, mensajes de la abierta, envío optimista,
 * "escribiendo…", leídos y tiempo real por SSE (GET /api/chat/stream). Si el backend aún no tiene el módulo, entra en modo vista previa.
 */
export function useChat(audience: ChatAudience) {
  const role = audience === "admin" ? "admin" : "customer"
  const myRole: ChatRole = audience === "admin" ? "ADMIN" : "CLIENT"

  const [conversations, setConversations] = useState<ChatConversation[]>([])
  const [messages, setMessages] = useState<Record<number, ChatMessage[]>>({})
  const [activeId, setActiveId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const [connected, setConnected] = useState(false)
  const [typing, setTyping] = useState<Record<number, number>>({})

  const activeIdRef = useRef<number | null>(null)
  activeIdRef.current = activeId
  const previewRef = useRef(false)
  previewRef.current = preview
  const lastTypingSentRef = useRef(0)
  const tempIdRef = useRef(-1_000_000)
  /** Último id confirmado por conversación (para ?afterId= al reconectar). */
  const latestIdsRef = useRef<Record<number, number>>({})
  latestIdsRef.current = Object.fromEntries(
    Object.entries(messages).map(([id, list]) => [id, list.reduce((max, m) => (m.id > max ? m.id : max), 0)])
  )

  const enterPreview = useCallback(() => {
    const demo = previewData(audience)
    setPreview(true)
    setConversations(demo.conversations)
    setMessages(demo.messages)
    setError(null)
  }, [audience])

  /* ---------- carga inicial ---------- */
  const loadConversations = useCallback(async () => {
    setLoading(true)
    try {
      const list = await fetchConversations()
      setConversations(sortConversations(list))
      setPreview(false)
      setError(null)
    } catch (err) {
      if (err instanceof ChatUnavailableError) enterPreview()
      else setError(err instanceof Error ? err.message : "No se pudieron cargar los chats")
    } finally {
      setLoading(false)
    }
  }, [enterPreview])

  useEffect(() => {
    void loadConversations()
  }, [loadConversations])

  /* ---------- mensajes de la conversación abierta ---------- */
  const openConversation = useCallback(
    async (id: number | null) => {
      setActiveId(id)
      if (id == null) return
      // Marcar leída en la lista de inmediato.
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)))
      if (previewRef.current) return
      setLoadingMessages(true)
      try {
        const list = await fetchMessages(id)
        setMessages((prev) => ({ ...prev, [id]: list }))
        await markConversationRead(id).catch(() => undefined)
        emitUnreadChanged()
      } catch (err) {
        setError(err instanceof Error ? err.message : "No se pudieron cargar los mensajes")
      } finally {
        setLoadingMessages(false)
      }
    },
    []
  )

  /** Cliente: abrir (o crear) el chat con una tienda, p. ej. desde la ficha de un producto. */
  const openWithStore = useCallback(
    async (adminId: number, productId?: number) => {
      if (previewRef.current) {
        await openConversation(conversations[0]?.id ?? null)
        return
      }
      try {
        const conv = await startConversation(adminId, productId)
        setConversations((prev) => sortConversations([conv, ...prev.filter((c) => c.id !== conv.id)]))
        await openConversation(conv.id)
      } catch (err) {
        if (err instanceof ChatUnavailableError) {
          enterPreview()
          setActiveId(-1)
        } else setError(err instanceof Error ? err.message : "No se pudo abrir el chat")
      }
    },
    [conversations, enterPreview, openConversation]
  )

  /* ---------- aplicar un mensaje (propio confirmado o entrante) ---------- */
  const applyMessage = useCallback(
    (msg: ChatMessage, replaceTempId?: number) => {
      setMessages((prev) => {
        const list = prev[msg.conversationId] ?? []
        // El eco por SSE puede llegar antes que la respuesta del POST: igual hay que quitar el temporal.
        let base = replaceTempId != null ? list.filter((m) => m.id !== replaceTempId) : list
        if (replaceTempId == null && msg.senderRole === myRole) {
          const temp = list.find((m) => m.pending && m.body === msg.body)
          if (temp) base = list.filter((m) => m.id !== temp.id)
        }
        if (base.some((m) => m.id === msg.id)) return base === list ? prev : { ...prev, [msg.conversationId]: base }
        return { ...prev, [msg.conversationId]: [...base, msg].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)) }
      })
      const incoming = msg.senderRole !== myRole
      const isOpen = activeIdRef.current === msg.conversationId && document.visibilityState === "visible"
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === msg.conversationId)
        if (!exists) {
          // Conversación nueva (p. ej. un cliente le escribe por primera vez a la tienda): recargar la lista.
          void loadConversations()
          return prev
        }
        return sortConversations(
          prev.map((c) =>
            c.id === msg.conversationId
              ? {
                  ...c,
                  lastMessage: { body: msg.body, senderRole: msg.senderRole, createdAt: msg.createdAt },
                  updatedAt: msg.createdAt,
                  unreadCount: incoming && !isOpen ? c.unreadCount + 1 : c.unreadCount,
                }
              : c
          )
        )
      })
      if (incoming) {
        setTyping((prev) => {
          if (!(msg.conversationId in prev)) return prev
          const next = { ...prev }
          delete next[msg.conversationId]
          return next
        })
        if (isOpen && !previewRef.current) void markConversationRead(msg.conversationId).catch(() => undefined).finally(emitUnreadChanged)
        else emitUnreadChanged()
      }
    },
    [myRole, loadConversations]
  )

  /* ---------- enviar ---------- */
  const send = useCallback(
    async (conversationId: number, rawBody: string) => {
      const body = rawBody.trim()
      if (!body) return
      const tempId = tempIdRef.current--
      const optimistic: ChatMessage = {
        id: tempId,
        conversationId,
        senderRole: myRole,
        body,
        createdAt: new Date().toISOString(),
        readAt: null,
        pending: true,
      }
      setMessages((prev) => ({ ...prev, [conversationId]: [...(prev[conversationId] ?? []), optimistic] }))
      setConversations((prev) =>
        sortConversations(
          prev.map((c) =>
            c.id === conversationId
              ? { ...c, lastMessage: { body, senderRole: myRole, createdAt: optimistic.createdAt }, updatedAt: optimistic.createdAt }
              : c
          )
        )
      )

      if (previewRef.current) {
        // Vista previa: confirmar en local y simular la respuesta del otro lado.
        setTimeout(() => applyMessage({ ...optimistic, id: Date.now(), pending: false }, tempId), 350)
        setTimeout(() => setTyping((prev) => ({ ...prev, [conversationId]: Date.now() })), 900)
        setTimeout(
          () =>
            applyMessage({
              id: Date.now() + 1,
              conversationId,
              senderRole: myRole === "CLIENT" ? "ADMIN" : "CLIENT",
              body: myRole === "CLIENT" ? "¡Gracias por escribir! Te respondemos en un momento." : "¡Perfecto, gracias!",
              createdAt: new Date().toISOString(),
              readAt: null,
            }),
          2600
        )
        return
      }

      try {
        const saved = await sendMessage(conversationId, body)
        applyMessage({ ...saved, conversationId: saved.conversationId ?? conversationId }, tempId)
      } catch {
        setMessages((prev) => ({
          ...prev,
          [conversationId]: (prev[conversationId] ?? []).map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m)),
        }))
      }
    },
    [applyMessage, myRole]
  )

  /** Reintentar un mensaje que falló. */
  const retry = useCallback(
    (msg: ChatMessage) => {
      setMessages((prev) => ({
        ...prev,
        [msg.conversationId]: (prev[msg.conversationId] ?? []).filter((m) => m.id !== msg.id),
      }))
      void send(msg.conversationId, msg.body)
    },
    [send]
  )

  /** Llamar mientras el usuario escribe (se limita a un aviso cada 2,5 s). */
  const notifyTyping = useCallback((conversationId: number) => {
    if (previewRef.current) return
    const now = Date.now()
    if (now - lastTypingSentRef.current < TYPING_SEND_EVERY_MS) return
    lastTypingSentRef.current = now
    void sendTyping(conversationId)
  }, [])

  /* ---------- tiempo real (SSE) ---------- */
  useEffect(() => {
    if (preview || loading) return
    return connectChatStream(role, {
      onConnectedChange: setConnected,
      onEvent: (type, payload) => {
        if (type === "MESSAGE" && payload.id != null) {
          applyMessage(payload as unknown as ChatMessage)
        } else if (type === "TYPING" && payload.conversationId != null && payload.senderRole !== myRole) {
          setTyping((prev) => ({ ...prev, [Number(payload.conversationId)]: Date.now() }))
        } else if (type === "READ" && payload.conversationId != null && payload.readerRole !== myRole) {
          const readAt = String(payload.readAt ?? new Date().toISOString())
          const convId = Number(payload.conversationId)
          setMessages((prev) => ({
            ...prev,
            [convId]: (prev[convId] ?? []).map((m) => (m.senderRole === myRole && !m.readAt ? { ...m, readAt } : m)),
          }))
        }
      },
      // Al volver, ponerse al día con lo que llegó mientras estaba caído.
      onReconnect: () => {
        const open = activeIdRef.current
        if (open != null) {
          const lastId = latestIdsRef.current[open]
          const catchUp = lastId ? fetchMessagesAfter(open, lastId) : fetchMessages(open)
          catchUp
            .then((list) => {
              list.forEach((m) => applyMessage(m))
              if (list.some((m) => m.senderRole !== myRole) && document.visibilityState === "visible") {
                void markConversationRead(open).catch(() => undefined).finally(emitUnreadChanged)
              }
            })
            .catch(() => undefined)
        }
        fetchConversations().then((list) => setConversations(sortConversations(list))).catch(() => undefined)
      },
    })
  }, [preview, loading, role, myRole, applyMessage])

  // "Escribiendo…" se apaga solo si deja de llegar el aviso.
  useEffect(() => {
    if (Object.keys(typing).length === 0) return
    const t = setInterval(() => {
      const now = Date.now()
      setTyping((prev) => {
        const next = Object.fromEntries(Object.entries(prev).filter(([, at]) => now - at < TYPING_VISIBLE_MS))
        return Object.keys(next).length === Object.keys(prev).length ? prev : next
      })
    }, 1000)
    return () => clearInterval(t)
  }, [typing])

  return {
    myRole,
    conversations,
    messages,
    activeId,
    active: conversations.find((c) => c.id === activeId) ?? null,
    loading,
    loadingMessages,
    error,
    preview,
    connected,
    typing,
    openConversation,
    openWithStore,
    send,
    retry,
    notifyTyping,
    reload: loadConversations,
  }
}

/**
 * Contador de chats sin leer para el icono del encabezado (0 si el backend aún no tiene chat).
 * Se actualiza en vivo con el SSE del chat (MESSAGE/READ), con el evento de ventana al leer y,
 * por si acaso, cada 60 s.
 */
export function useChatUnread(audience: ChatAudience, enabled = true) {
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let stop = false
    let closeStream: (() => void) | undefined
    let reloadTimer: ReturnType<typeof setTimeout> | undefined
    const load = () =>
      fetchChatUnreadCount()
        .then((n) => {
          if (stop) return
          setUnread(n)
          if (!closeStream) {
            const myRole: ChatRole = audience === "admin" ? "ADMIN" : "CLIENT"
            closeStream = connectChatStream(audience === "admin" ? "admin" : "customer", {
              onEvent: (type, payload) => {
                if (type === "MESSAGE" && payload.senderRole === myRole) return
                if (type !== "MESSAGE" && type !== "READ") return
                // Pedir el número real al backend (agrupando ráfagas).
                if (reloadTimer) clearTimeout(reloadTimer)
                reloadTimer = setTimeout(load, 400)
              },
              onReconnect: () => void load(),
            })
          }
        })
        .catch((err) => {
          // Sin módulo de chat en el backend: dejar de preguntar.
          if (err instanceof ChatUnavailableError) stop = true
        })
    load()
    const t = setInterval(() => !stop && load(), 60_000)
    window.addEventListener(CHAT_UNREAD_EVENT, load)
    return () => {
      stop = true
      clearInterval(t)
      if (reloadTimer) clearTimeout(reloadTimer)
      closeStream?.()
      window.removeEventListener(CHAT_UNREAD_EVENT, load)
    }
  }, [audience, enabled])
  return unread
}
