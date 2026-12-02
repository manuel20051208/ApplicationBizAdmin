"use client"

import { useEffect, useState } from "react"
import { saveAuthSession } from "@/lib/auth/session"
import { normalizeGooglePhotoUrl } from "@/lib/config"
import { toast } from "sonner"
import { hasOAuthReturnParams, resolveOAuthLogin } from "@/lib/auth/oauth"

/**
 * Parsea el payload del JWT soportando UTF-8 y padding.
 */
function parseJwtPayload(token: string): Record<string, unknown> {
  try {
    const parts = token.split(".")
    if (parts.length < 2) return {}
    let base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/")
    while (base64.length % 4 !== 0) base64 += "="
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    )
    return JSON.parse(jsonPayload)
  } catch (e) {
    console.error("Error al parsear JWT payload:", e)
    return {}
  }
}

/**
 * GoogleCallbackAdmin
 *
 * Intercepta ?code= (o el ?token= viejo) en la URL tras el flujo OAuth2 de Google (admin).
 * Guarda la sesión en localStorage + Cookies, limpia la URL silenciosamente
 * y muestra el Dashboard de inmediato sin recargas bruscas.
 */
export function GoogleCallbackAdmin({ children }: { children?: React.ReactNode }) {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (!hasOAuthReturnParams(params)) {
      setReady(true)
      return
    }

    let cancelled = false
    ;(async () => {
    // ?code= se canjea por el token (POST /api/auth/oauth2/exchange); ?token= queda de respaldo.
    const login = await resolveOAuthLogin(params)
    if (cancelled) return
    if (!login) {
      window.history.replaceState({}, "", window.location.pathname)
      toast.error("No se pudo iniciar sesión con Google. Intenta de nuevo.")
      window.location.replace("/login")
      return
    }
    const token = login.token

    const photoParam = params.get("photo") ?? params.get("picture") ?? ""
    const nameParam = params.get("name") ?? params.get("fullName") ?? ""

    const payload = parseJwtPayload(token)

    const email = (payload.email as string) || (payload.sub as string) || ""
    const fullName =
      nameParam ||
      (payload.fullName as string) ||
      (payload.name as string) ||
      (payload.nombre as string) ||
      ""

    const id: number | null =
      typeof payload.id === "number" ? payload.id
        : typeof payload.userId === "number" ? payload.userId
          : null

    const photo =
      normalizeGooglePhotoUrl(photoParam) ||
      normalizeGooglePhotoUrl(payload.profilePhotoUrl as string) ||
      normalizeGooglePhotoUrl(payload.photo as string) ||
      normalizeGooglePhotoUrl(payload.picture as string) ||
      ""

    const accountType = (payload.accountType as string) || "ADMIN"

    // 1. Guardar la sesión completa en localStorage y cookie
    saveAuthSession(
      {
        id: id ?? undefined,
        token,
        refreshToken: login.refreshToken,
        email,
        fullName,
        profilePhoto: photo || undefined,
        photo: photo || undefined,
        fotoPerfil: photo || undefined,
        accountType,
        colorTypes: typeof payload.colorTypes === "string" ? payload.colorTypes : undefined,
      },
      "admin",
      { name: fullName, email }
    )

    toast.success(`¡Bienvenido${fullName ? `, ${fullName}` : ""}!`)

    // 2. Limpiar la URL sin recargar la página (remueve ?token= y ?photo= de la barra de direcciones)
    window.history.replaceState({}, "", window.location.pathname)

    // 3. Montar el Dashboard inmediatamente
    setReady(true)
    })()

    return () => {
      cancelled = true
    }
  }, [])

  if (!ready) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Iniciando sesión con Google...</p>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
