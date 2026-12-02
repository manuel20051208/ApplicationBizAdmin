"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { getStoredUser } from "@/lib/auth/session"
import { fetchClient, refreshSession } from "@/lib/api/httpClient"

/** Notificación tal como la guarda el backend. */
export interface Notification {
  id: number
  /** Ver lib/notification-types.ts (VENTA_NUEVA, COMPRA_CONFIRMADA, ...). */
  tipo: string
  mensaje: string
  leida: boolean
  timestamp: string
}

export type NotificationAudience = "admin" | "client"

const API_BASE: Record<NotificationAudience, string> = {
  admin: "api/notification",
  client: "api/client-notification",
}

const PAGE_SIZE = 30

/**
 * Campanita conectada al backend (historial + SSE en vivo):
 * - admin → /api/notification; cliente → /api/client-notification (V22).
 * - GET ?limit= trae las más nuevas; GET /unread-count el contador; PATCH /{id}/read y /read-all.
 * - GET /stream (SSE con Authorization) empuja cada notificación nueva; al reconectar se pide
 *   ?sinceId= para no perder las que llegaron mientras estaba caído.
 */
export function useNotifications(audience: NotificationAudience) {
  const base = API_BASE[audience]
  const role = audience === "admin" ? "admin" : "customer"
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const lastIdRef = useRef<number | null>(null)

  const merge = useCallback((incoming: Notification[]) => {
    if (incoming.length === 0) return
    setNotifications((prev) => {
      const known = new Set(prev.map((n) => n.id))
      const fresh = incoming.filter((n) => !known.has(n.id))
      if (fresh.length === 0) return prev
      return [...fresh, ...prev].sort((a, b) => b.id - a.id).slice(0, 100)
    })
    const maxId = Math.max(...incoming.map((n) => n.id))
    if (lastIdRef.current == null || maxId > lastIdRef.current) lastIdRef.current = maxId
  }, [])

  const refreshUnread = useCallback(async () => {
    try {
      const res = await fetchClient(`${base}/unread-count`)
      if (res.ok) setUnreadCount(Number((await res.json())?.unread) || 0)
    } catch {
      // Sin red: se mantiene el contador actual.
    }
  }, [base])

  const loadRecent = useCallback(async () => {
    try {
      const params = lastIdRef.current != null ? `sinceId=${lastIdRef.current}` : `limit=${PAGE_SIZE}`
      const res = await fetchClient(`${base}?${params}`)
      if (res.ok) merge(((await res.json()) as Notification[]) ?? [])
    } catch {
      // Sin red: se reintenta al reconectar el stream.
    }
    refreshUnread()
  }, [base, merge, refreshUnread])

  // SSE en vivo (fetch + ReadableStream para poder mandar Authorization).
  useEffect(() => {
    if (typeof window === "undefined") return
    let active = true
    let controller = new AbortController()
    let reconnectTimeout: ReturnType<typeof setTimeout> | undefined
    let retryCount = 0

    const connect = async () => {
      const user = getStoredUser(role)
      if (!user?.token) return
      await loadRecent()

      try {
        const response = await fetch(`/${base}/stream`, {
          signal: controller.signal,
          cache: "no-store",
          headers: { Authorization: `Bearer ${user.token}`, Accept: "text/event-stream" },
        })
        if (!response.ok) {
          // 401: token vencido → renovar y reconectar; si no se puede, fetchClient cierra la sesión.
          if (response.status === 401 && (await refreshSession(user.token))) {
            if (active) reconnectTimeout = setTimeout(connect, 0)
            return
          }
          if (response.status === 401 || response.status === 403) return
          throw new Error(`SSE HTTP ${response.status}`)
        }
        retryCount = 0
        const reader = response.body?.getReader()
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
            if (!data) continue // ": ping" de keep-alive
            try {
              const payload = JSON.parse(data)
              if (payload?.id == null) continue
              merge([
                {
                  id: Number(payload.id),
                  tipo: String(payload.tipo || eventName || ""),
                  mensaje: String(payload.mensaje ?? ""),
                  leida: Boolean(payload.leida),
                  timestamp: String(payload.timestamp ?? new Date().toISOString()),
                },
              ])
              if (!payload.leida) setUnreadCount((c) => c + 1)
            } catch {
              // Evento que no es JSON: se ignora.
            }
          }
        }
        throw new Error("SSE cerrado")
      } catch (err) {
        if (!active || (err as Error)?.name === "AbortError") return
        // Reintento con espera creciente (5 s → 60 s máx).
        controller = new AbortController()
        const delay = Math.min(60_000, 5_000 * 2 ** retryCount)
        retryCount += 1
        reconnectTimeout = setTimeout(connect, delay)
      }
    }

    connect()
    return () => {
      active = false
      controller.abort()
      if (reconnectTimeout) clearTimeout(reconnectTimeout)
    }
  }, [base, role, loadRecent, merge])

  const markAsRead = useCallback(
    async (id: number) => {
      const target = notifications.find((n) => n.id === id)
      if (!target || target.leida) return
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, leida: true } : n)))
      setUnreadCount((c) => Math.max(0, c - 1))
      try {
        await fetchClient(`${base}/${id}/read`, { method: "PATCH" })
      } catch {
        refreshUnread()
      }
    },
    [base, notifications, refreshUnread]
  )

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, leida: true })))
    setUnreadCount(0)
    try {
      await fetchClient(`${base}/read-all`, { method: "PATCH" })
    } catch {
      refreshUnread()
    }
  }, [base, refreshUnread])

  return { notifications, unreadCount, markAsRead, markAllAsRead }
}
