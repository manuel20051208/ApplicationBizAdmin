"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  LayoutDashboard,
  Package,
  PackageOpen,
  ShoppingCart,
  Users,
  Settings,
  LogOut,
  Moon,
  Sun,
  TicketPercent,
} from "lucide-react"
import { useTheme } from "next-themes"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { getStoredUser, logout, updateStoredUser } from "@/lib/services/authService"
import { isProfileStorageChange } from "@/lib/auth/session"
import { fetchAdminProfile, getProfilePhotoUrl } from "@/lib/services/adminService"

import { warmCache, CACHE_KEYS, CACHE_TTL } from "@/lib/api/apiCache"
import { fetchSalesItems } from "@/lib/services/saleService"
import { fetchClientsSummary } from "@/lib/services/clientService"
import { fetchAllProducts } from "@/lib/services/productService"
import { fetchDashboardData } from "@/lib/services/adminService"
import { accentIdFromColorType, useAccentColor } from "@/components/accent-color-provider"

const navItems = [
  {
    title: "Dashboard",
    icon: LayoutDashboard,
    href: "/",
  },
  {
    title: "Inventario",
    icon: Package,
    href: "/inventario",
  },
  {
    title: "Segunda mano",
    icon: PackageOpen,
    href: "/segunda-mano",
  },
  {
    title: "Ventas",
    icon: ShoppingCart,
    href: "/ventas",
  },
  {
    title: "Clientes",
    icon: Users,
    href: "/clientes",
  },
  {
    title: "Cupones",
    icon: TicketPercent,
    href: "/cupones",
  },
]

export function AppSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { resolvedTheme, setTheme } = useTheme()
  const { setAccent } = useAccentColor()
  const [mounted, setMounted] = useState(false)

  const handleLinkHover = useCallback((href: string) => {
    // 1. Next.js router prefetch
    router.prefetch(href)

    // 2. Pre-warm API cache
    const userData = getStoredUser("admin")
    const adminId = userData?.id

    if (href === "/") {
      warmCache(CACHE_KEYS.DASHBOARD, () => fetchDashboardData(), CACHE_TTL.DASHBOARD)
    } else if (href === "/inventario") {
      warmCache(CACHE_KEYS.PRODUCTOS(50), () => fetchAllProducts(50), CACHE_TTL.PRODUCTOS)
    } else if (href === "/segunda-mano") {
      router.prefetch(href)
    } else if (href === "/ventas" && adminId) {
      warmCache(CACHE_KEYS.VENTAS(50), () => fetchSalesItems(50), CACHE_TTL.VENTAS)
    } else if (href === "/clientes" && adminId) {
      warmCache(CACHE_KEYS.CLIENTES(adminId), () => fetchClientsSummary(), CACHE_TTL.CLIENTES)
    }
  }, [router])
  // Leer datos del usuario desde localStorage
  const [businessName, setBusinessName] = useState("Mi Negocio")
  const [fullName, setFullName] = useState("Administrador")
  const [avatarUrl, setAvatarUrl] = useState("")

  const loadUserData = useCallback(async () => {
    // 1. Leer inmediatamente desde localStorage
    const userData = getStoredUser("admin")
    if (userData) {
      if (userData.businessName && userData.businessName !== "No especificado") {
        setBusinessName(userData.businessName)
      }
      if (userData.fullName && userData.fullName !== "No especificado") {
        setFullName(userData.fullName)
      }
      const photoPath = userData.photo || userData.profilePhotoUrl || userData.profilePhoto || userData.fotoPerfil
      if (photoPath) {
        setAvatarUrl(getProfilePhotoUrl(photoPath))
      }
    }

    // 2. Refrescar datos desde la API de Spring Boot al entrar a la app
    try {
      const profile = await fetchAdminProfile()
      if (profile) {
        const freshName = profile.fullName || userData?.fullName || "Administrador"
        const freshBusiness = profile.businessName || userData?.businessName || ""
        const freshPhoto = profile.photo || profile.profilePhotoUrl || profile.profilePhoto || profile.fotoPerfil || ""

        setFullName(freshName)
        if (freshBusiness) setBusinessName(freshBusiness)
        if (freshPhoto) setAvatarUrl(getProfilePhotoUrl(freshPhoto))
        if (profile.colorTypes) setAccent(accentIdFromColorType(profile.colorTypes))

        updateStoredUser({
          fullName: freshName,
          email: profile.email || userData?.email,
          phone: profile.phone ?? userData?.phone,
          businessName: freshBusiness || undefined,
          photo: freshPhoto || undefined,
          profilePhotoUrl: freshPhoto || undefined,
          profilePhoto: freshPhoto || undefined,
          colorTypes: profile.colorTypes || userData?.colorTypes,
        })
      }
    } catch (err) {
      console.warn("[AppSidebar] No se pudo refrescar perfil desde API:", err)
    }
  }, [])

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
    }
  }, [])

  const handleLogout = () => {
    logout()
    // Recarga la ruta para que proxy.ts vea la cookie eliminada inmediatamente.
    window.location.replace("/login")
  }

  return (
    <>
      <Sidebar collapsible="icon">
      <SidebarHeader className="p-4">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-primary">
            <Package className="size-5 text-primary-foreground" />
          </div>
          <div className="flex flex-col group-data-[collapsible=icon]:hidden">
            <span className="text-sm font-semibold text-foreground">{businessName}</span>
            <span className="text-xs text-muted-foreground">Panel de Control</span>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navegación</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname === item.href}
                    tooltip={item.title}
                  >
                    <Link
                      href={item.href}
                      data-speculation={item.href === "/configuracion" ? "prefetch" : "prerender"}
                      onMouseEnter={() => handleLinkHover(item.href)}
                    >
                      <item.icon className="size-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Configuración" isActive={pathname === "/configuracion"}>
              <Link href="/configuracion" data-speculation="prefetch">
                <Settings className="size-4" />
                <span>Configuración</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Cerrar sesión" onClick={handleLogout}>
              <LogOut className="size-4" />
              <span>Cerrar sesión</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Cambiar tema"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            >
              <Sun className="size-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute size-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
              <span>Cambiar tema</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>

        <Link href="/configuracion" data-speculation="prefetch" className="flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-sidebar-accent group-data-[collapsible=icon]:justify-center">
          <Avatar className="size-9">
            <AvatarImage src={avatarUrl || "/placeholder-user.jpg"} alt={fullName} />
            <AvatarFallback className="bg-primary/20 text-primary text-sm uppercase">
              {fullName.substring(0, 2)}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col group-data-[collapsible=icon]:hidden">
            <span className="text-sm font-medium text-foreground">{fullName}</span>
            <span className="text-xs text-muted-foreground">Administrador</span>
          </div>
        </Link>
      </SidebarFooter>
      </Sidebar>

      <div className="fixed right-3 top-2 z-[60] flex items-center gap-2 md:hidden">
        <button
          type="button"
          aria-label={mounted && resolvedTheme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          className="flex size-10 items-center justify-center rounded-full border border-border bg-background/90 text-muted-foreground shadow-lg backdrop-blur-xl transition-colors hover:text-foreground"
        >
{mounted && resolvedTheme === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>
        <button
          type="button"
          aria-label="Cerrar sesión"
          onClick={handleLogout}
          className="flex size-10 items-center justify-center rounded-full border border-border bg-background/90 text-muted-foreground shadow-lg backdrop-blur-xl transition-colors hover:text-foreground"
        >
          <LogOut className="size-5" />
        </button>
      </div>

      <nav
        aria-label="Navegación principal móvil"
        className="fixed inset-x-0 bottom-0 z-50 flex h-16 items-center justify-around border-t border-border bg-background/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.25)] backdrop-blur-xl md:hidden"
      >
        {[...navItems, { title: "Configuración", icon: Settings, href: "/configuracion" }].map((item) => {
          const isActive = pathname === item.href
          return (
            <Link
              key={item.title}
              href={item.href}
              data-speculation={item.href === "/configuracion" ? "prefetch" : "prerender"}
              onMouseEnter={() => handleLinkHover(item.href)}
              className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[10px] font-medium transition-colors ${isActive
                ? "text-primary"
                : "text-muted-foreground hover:text-foreground"
                }`}
            >
              <item.icon className={`size-5 ${isActive ? "drop-shadow-[0_0_6px_hsl(var(--primary))]" : ""}`} />
              <span className="max-w-full truncate">{item.title}</span>
            </Link>
          )
        })}
      </nav>
    </>
  )
}

