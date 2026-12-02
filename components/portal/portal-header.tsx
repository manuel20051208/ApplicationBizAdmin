"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Search, ShoppingBag, Package, Receipt, Settings, LogOut, User, Sun, Moon, Truck } from "lucide-react"
import { useTheme } from "next-themes"
import { useEffect, useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { getStoredUser, logout, updateStoredUser } from "@/lib/services/authService"
import { isProfileStorageChange } from "@/lib/auth/session"
import { accentIdFromColorType, useAccentColor } from "@/components/accent-color-provider"
import { fetchClientProfile, fetchClientProfilePhotoBlobUrl } from "@/lib/services/clientService"
import { normalizeGooglePhotoUrl, optimizeCloudinaryUrl } from "@/lib/config"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { NotificationBell } from "@/components/notifications/notification-bell"

export function PortalHeader() {
  const pathname = usePathname()
  const router = useRouter()
  const { resolvedTheme, setTheme } = useTheme()
  const { setAccent } = useAccentColor()
  const [mounted, setMounted] = useState(false)
  const [clientName, setClientName] = useState("Cliente")
  const [avatarUrl, setAvatarUrl] = useState("")
  const [storeSearch, setStoreSearch] = useState("")
  const currentHeaderBlobUrlRef = useRef<string | null>(null)

  const loadUserData = async () => {
    const userData = getStoredUser("customer") ?? getStoredUser()
    let photoPath = userData?.profilePhoto || userData?.fotoPerfil || userData?.photo

    if (userData?.fullName && userData.fullName !== "No especificado") {
      setClientName(userData.fullName)
    }

    // El login puede no incluir todos los datos del cliente. El perfil autenticado
    // es la fuente completa y también deja los datos listos para la siguiente carga.
    try {
      const profile = await fetchClientProfile()
      const profileName = profile.fullName?.trim()

      if (profileName) {
        setClientName(profileName)
        updateStoredUser("customer", {
          fullName: profileName,
          email: profile.email,
          phone: profile.phone ?? undefined,
          address: profile.address ?? undefined,
          photo: profile.photo ?? undefined,
        })
      }

      // El color de acento es el que devuelve la API en el perfil del cliente.
      if (profile.colorTypes) {
        setAccent(accentIdFromColorType(profile.colorTypes))
        updateStoredUser("customer", { colorTypes: profile.colorTypes })
      }

      if (profile.photo) {
        photoPath = profile.photo
      }
    } catch (err) {
      console.warn("No se pudo cargar el perfil del cliente para el encabezado:", err)
    }

    if (userData || photoPath) {

      if (currentHeaderBlobUrlRef.current) {
        URL.revokeObjectURL(currentHeaderBlobUrlRef.current)
        currentHeaderBlobUrlRef.current = null
      }

      // Si tiene foto de Google (empieza con http/https), la usamos directamente
      if (photoPath?.startsWith("http://") || photoPath?.startsWith("https://")) {
        setAvatarUrl(optimizeCloudinaryUrl(normalizeGooglePhotoUrl(photoPath)))
        return
      }

      try {
        const blobUrl = await fetchClientProfilePhotoBlobUrl()
        if (blobUrl) {
          currentHeaderBlobUrlRef.current = blobUrl
          setAvatarUrl(blobUrl)
          return
        }
      } catch (err) {
        console.error("Error al cargar foto de perfil en header del portal:", err)
      }

      setAvatarUrl("")
    }
  }

  useEffect(() => {
    setMounted(true)
    loadUserData()

    const handleProfileUpdate = () => {
      loadUserData()
    }

    // Solo recargar si otra pestaña cambió el perfil (no por cada toque de actividad).
    const handleStorage = (event: StorageEvent) => {
      if (isProfileStorageChange(event)) loadUserData()
    }

    window.addEventListener("user-profile-updated", handleProfileUpdate)
    window.addEventListener("storage", handleStorage)

    return () => {
      window.removeEventListener("user-profile-updated", handleProfileUpdate)
      window.removeEventListener("storage", handleStorage)

      if (currentHeaderBlobUrlRef.current) {
        URL.revokeObjectURL(currentHeaderBlobUrlRef.current)
        currentHeaderBlobUrlRef.current = null
      }
    }
  }, [])

  const handleLogout = () => {
    logout()
    window.location.replace("/login")
  }

  const handleStoreSearch = (value: string) => {
    setStoreSearch(value)
    window.dispatchEvent(new CustomEvent("portal-store-search", { detail: value }))
  }

  const navItems = [
    { label: "Tienda", href: "/portal", icon: Package },
    { label: "Segunda mano", href: "/portal/segunda-mano", icon: Package },
    { label: "Mis Compras", href: "/portal/compras", icon: Receipt },
    { label: "En proceso", href: "/portal/ventas-proceso", icon: Truck },
    { label: "Configuración", href: "/portal/configuracion", icon: Settings },
  ]

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-card">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:h-16 sm:px-6">
        {/* Logo */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Link href="/portal" data-speculation="prerender" className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary">
              <ShoppingBag className="size-5 text-primary-foreground" />
            </div>
            <span className="hidden text-lg font-bold tracking-tight text-foreground sm:inline">BizShop</span>
          </Link>
          {pathname === "/portal" && (
            <div className="relative w-[min(9.5rem,36vw)] sm:w-64 md:w-40 xl:w-52 2xl:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={storeSearch}
                onChange={(event) => handleStoreSearch(event.target.value)}
                placeholder="Buscar productos..."
                aria-label="Buscar productos"
                className="h-8 rounded-lg border-border bg-background/70 pl-8 pr-2 text-xs"
              />
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="hidden md:flex items-center gap-1">
          {navItems.map((item) => {
            const isActive = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
                data-speculation={item.href === "/portal" ? "prerender" : "prefetch"}
                className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors xl:px-3 ${isActive
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  }`}
              >
                <item.icon className="size-4" />
                <span className="hidden xl:inline">{item.label}</span>
              </Link>
            )
          })}
        </nav>

        {/* Right side */}
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          {/* Campanita del cliente (V22: compra confirmada, cupón asignado, venta cancelada) */}
          <NotificationBell audience="client" />
          {/* Theme toggle */}
          {mounted && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              className="text-muted-foreground hover:text-foreground"
            >
              <Sun className="size-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute size-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
            </Button>
          )}

          <div className="flex min-w-0 items-center gap-2 rounded-full bg-muted px-1.5 py-1.5 sm:px-3">
            <Avatar className="size-7">
              <AvatarImage src={avatarUrl} alt={clientName} referrerPolicy="no-referrer" />
              <AvatarFallback className="bg-primary/20 text-primary text-[10px] font-bold uppercase">
                {(clientName || "CL").substring(0, 2)}
              </AvatarFallback>
            </Avatar>
            <span className="hidden max-w-[10rem] truncate text-sm font-medium text-foreground 2xl:inline">{clientName}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            aria-label="Cerrar sesión"
            className="gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <LogOut className="size-4" />
            <span className="hidden sm:inline md:hidden xl:inline">Salir</span>
          </Button>
        </div>
      </div>

      {/* Mobile navigation */}
      <nav
        aria-label="Navegación principal móvil"
        className="fixed inset-x-0 bottom-0 z-[60] flex h-16 items-center justify-around border-t border-border bg-card/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.2)] backdrop-blur-xl md:hidden"
      >
        {navItems.map((item) => {
          const isActive = pathname === item.href
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              data-speculation={item.href === "/portal" ? "prerender" : "prefetch"}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[10px] font-medium transition-colors ${isActive
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
                  }`}
              >
              <item.icon className={`size-5 ${isActive ? "drop-shadow-[0_0_6px_hsl(var(--primary))]" : ""}`} />
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          )
        })}
      </nav>
    </header>
  )
}
