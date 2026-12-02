"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { getStoredUser } from "@/lib/services/authService"
import { getPortalFavorites, savePortalFavorites } from "@/lib/portal-store"
import { addFavorite, fetchFavoriteIds, removeFavorite } from "@/lib/services/favoriteService"

/** Hay un cliente con sesión activa (los favoritos del backend son solo para CLIENT). */
function hasCustomerSession(): boolean {
  const active = getStoredUser()
  return Boolean(active?.token && active.role === "customer")
}

/**
 * Favoritos del portal guardados en el backend (/api/favorites).
 * - Con sesión de cliente: carga los ids del servidor y sube una sola vez los que
 *   quedaron en localStorage de versiones anteriores (después los borra).
 * - Sin sesión: sigue usando localStorage como antes.
 * El corazón cambia al instante y se revierte si el servidor falla.
 */
export function useFavorites() {
  const [favorites, setFavorites] = useState<number[]>([])
  const remoteRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    const local = getPortalFavorites()

    if (!hasCustomerSession()) {
      setFavorites(local)
      return
    }

    remoteRef.current = true
    setFavorites(local)
    void (async () => {
      try {
        const remote = await fetchFavoriteIds()
        const pending = local.filter((id) => !remote.includes(id))
        // Migrar los favoritos viejos de localStorage; un producto que ya no existe (404) se ignora.
        const migrated = await Promise.allSettled(pending.map((id) => addFavorite(id)))
        const uploaded = pending.filter((_, i) => migrated[i].status === "fulfilled")
        if (local.length > 0) savePortalFavorites([])
        if (!cancelled) setFavorites([...remote, ...uploaded])
      } catch (error) {
        console.warn("No se pudieron cargar los favoritos del servidor", error)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [])

  const favoritesRef = useRef<number[]>([])
  favoritesRef.current = favorites

  const toggleFavorite = useCallback((id: number) => {
    const wasFav = favoritesRef.current.includes(id)
    const next = wasFav ? favoritesRef.current.filter((f) => f !== id) : [...favoritesRef.current, id]
    favoritesRef.current = next
    setFavorites(next)

    if (!remoteRef.current) {
      savePortalFavorites(next)
      return
    }

    const request = wasFav ? removeFavorite(id) : addFavorite(id)
    request.catch((error) => {
      console.warn("No se pudo actualizar el favorito", error)
      // Revertir solo ese producto.
      setFavorites((current) =>
        wasFav ? (current.includes(id) ? current : [...current, id]) : current.filter((f) => f !== id)
      )
    })
  }, [])

  return { favorites, toggleFavorite }
}
