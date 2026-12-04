"use client"

import { useEffect, useState, useCallback, useRef } from "react"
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
  Wrench,
  BriefcaseBusiness,
  BadgeCheck,
  ChartLine,
} from "lucide-react"
import { useTheme } from "next-themes"

import { AdminTopMenu, type AdminNavEntry } from "./admin-top-menu"
import { NotificationBell } from "@/components/notifications/notification-bell"
import { getStoredUser, logout, updateStoredUser } from "@/lib/services/authService"
import { isProfileStorageChange } from "@/lib/auth/session"
import {
  BUSINESS_MODULES_EVENT,
  businessModulesOf,
  fetchAdminProfile,
  getProfilePhotoUrl,
  type BusinessModules,
} from "@/lib/services/adminService"

import { warmCache, CACHE_KEYS, CACHE_TTL } from "@/lib/api/apiCache"
import { fetchSalesItems } from "@/lib/services/saleService"
import { fetchClientsSummary } from "@/lib/services/clientService"
import { fetchAllProducts } from "@/lib/services/productService"
import { fetchDashboardData } from "@/lib/services/adminService"
import { accentIdFromColorType, useAccentColor } from "@/components/accent-color-provider"

type NavItem = { title: string; icon: typeof LayoutDashboard; href: string }

/** Secciones de la TIENDA (módulo tienda). */
const STORE_NAV: NavItem[] = [
  { title: "Dashboard", icon: LayoutDashboard, href: "/" },
  { title: "Inventario", icon: Package, href: "/inventario" },
  { title: "Segunda mano", icon: PackageOpen, href: "/segunda-mano" },
  { title: "Ventas", icon: ShoppingCart, href: "/ventas" },
  { title: "Clientes", icon: Users, href: "/clientes" },
  { title: "Cupones", icon: TicketPercent, href: "/cupones" },
]

/** Secciones de SERVICIOS como profesional (módulo servicios, decisión 2026-12-04). */
const SERVICES_NAV: NavItem[] = [
  { title: "Dashboard servicios", icon: ChartLine, href: "/dashboard-servicios" },
  { title: "Contrataciones", icon: BriefcaseBusiness, href: "/contrataciones-recibidas" },
  { title: "Perfil de servicios", icon: BadgeCheck, href: "/perfil-profesional" },
]

/**
 * "Servicios y cupones" (/servicios, tabla services_offered): desde V29 es la MISMA tabla que las
 * ofertas del profesional, así que sirve a los dos módulos. Va una sola vez en el menú.
 */
const OFFERED_SERVICES: NavItem = { title: "Servicios y cupones", icon: Wrench, href: "/servicios" }

/** Lista plana para la barra móvil, según los módulos activos. */
function mobileNavFor(modules: BusinessModules): NavItem[] {
  return [
    ...(modules.storeEnabled ? STORE_NAV : []),
    ...(modules.servicesEnabled ? SERVICES_NAV : []),
    OFFERED_SERVICES,
  ]
}

/** Menú de PC agrupado por tipo, según los módulos activos (tienda, servicios o ambos). */
function topMenuFor(modules: BusinessModules): AdminNavEntry[] {
  const entries: AdminNavEntry[] = []
  if (modules.storeEnabled) {
    entries.push(
      { kind: "link", title: "Dashboard", icon: LayoutDashboard, href: "/" },
      {
        kind: "group",
        title: "Catálogo",
        items: [
          { title: "Inventario", description: "Productos nuevos, stock e imágenes", icon: Package, href: "/inventario" },
          { title: "Segunda mano", description: "Publicaciones de productos usados", icon: PackageOpen, href: "/segunda-mano" },
          // Si también maneja servicios, este enlace va en el grupo Servicios (no se repite).
          ...(modules.servicesEnabled
            ? []
            : [{ title: "Servicios y cupones", description: "Servicios que ofreces, precios y cupones", icon: Wrench, href: "/servicios" }]),
        ],
      },
      {
        kind: "group",
        title: "Negocio",
        items: [
          { title: "Ventas", description: "Historial de ventas nuevas y de segunda mano", icon: ShoppingCart, href: "/ventas" },
          { title: "Clientes", description: "Resumen de compras por cliente", icon: Users, href: "/clientes" },
          { title: "Cupones", description: "Descuentos públicos o exclusivos", icon: TicketPercent, href: "/cupones" },
        ],
      }
    )
  }
  if (modules.servicesEnabled) {
    entries.push({
      kind: "group",
      title: "Servicios",
      items: [
        { title: "Dashboard de servicios", description: "Ingresos, solicitudes y confianza", icon: ChartLine, href: "/dashboard-servicios" },
        { title: "Contrataciones recibidas", description: "Acepta, rechaza o completa trabajos", icon: BriefcaseBusiness, href: "/contrataciones-recibidas" },
        { title: "Perfil de servicios", description: "Tu ficha, zona y disponibilidad", icon: BadgeCheck, href: "/perfil-profesional" },
        { title: "Servicios y cupones", description: "Servicios que ofreces, precios y cupones", icon: Wrench, href: "/servicios" },
      ],
    })
  }
  return entries
}

export function AppSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { resolvedTheme, setTheme } = useTheme()
  const { setAccent } = useAccentColor()
  const [mounted, setMounted] = useState(false)
  // Una sola campanita montada (una conexión SSE): la de la barra de PC o la flotante del móvil.
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null)
  useEffect(() => {
    const mql = window.matchMedia("(min-width: 768px)")
    const update = () => setIsDesktop(mql.matches)
    update()
    mql.addEventListener("change", update)
    return () => mql.removeEventListener("change", update)
  }, [])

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
  // Módulos del negocio: primero lo cacheado (sin parpadeo), luego lo que diga la API.
  const [modules, setModules] = useState<BusinessModules>({ storeEnabled: true, servicesEnabled: false })
  const [modulesKnown, setModulesKnown] = useState(false)
  useEffect(() => {
    const stored = getStoredUser("admin")
    // Lo cacheado solo pinta el menú; para redirigir se espera lo que diga la API (puede haber cambiado).
    if (stored && (stored.storeEnabled != null || stored.servicesEnabled != null)) {
      setModules(businessModulesOf(stored))
    }
    const onModules = (event: Event) => {
      const next = (event as CustomEvent<BusinessModules>).detail
      if (!next) return
      setModules(next)
      setModulesKnown(true)
      updateStoredUser("admin", next)
    }
    window.addEventListener(BUSINESS_MODULES_EVENT, onModules)
    return () => window.removeEventListener(BUSINESS_MODULES_EVENT, onModules)
  }, [])
  const topMenuEntries = topMenuFor(modules)
  const navItems = mobileNavFor(modules)

  // Si el admin entra a una sección de un módulo apagado, llevarlo al inicio del módulo que sí tiene.
  useEffect(() => {
    if (!modulesKnown) return
    const inStore = STORE_NAV.some((item) => item.href === pathname)
    const inServices = SERVICES_NAV.some((item) => item.href === pathname)
    if (inStore && !modules.storeEnabled) router.replace("/dashboard-servicios")
    else if (inServices && !modules.servicesEnabled) router.replace("/")
  }, [modulesKnown, modules, pathname, router])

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
        const freshModules = businessModulesOf(profile)
        setModules(freshModules)
        setModulesKnown(true)

        updateStoredUser("admin", {
          fullName: freshName,
          email: profile.email || userData?.email,
          phone: profile.phone ?? userData?.phone,
          businessName: freshBusiness || undefined,
          photo: freshPhoto || undefined,
          profilePhotoUrl: freshPhoto || undefined,
          profilePhoto: freshPhoto || undefined,
          colorTypes: profile.colorTypes || userData?.colorTypes,
          ...freshModules,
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

  // Barra móvil deslizable: al entrar a una sección, dejarla a la vista.
  const mobileNavRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const active = mobileNavRef.current?.querySelector<HTMLElement>("[data-active]")
    active?.scrollIntoView({ block: "nearest", inline: "center" })
  }, [pathname])

  const handleLogout = () => {
    logout()
    // Recarga la ruta para que proxy.ts vea la cookie eliminada inmediatamente.
    window.location.replace("/login")
  }

  return (
    <>
      {/* PC: barra superior fija con grupos desplegables. Móvil: barra inferior (abajo). */}
      <AdminTopMenu
        entries={topMenuEntries}
        pathname={pathname}
        businessName={businessName}
        fullName={fullName}
        avatarUrl={avatarUrl}
        onHover={handleLinkHover}
        onLogout={handleLogout}
        showBell={isDesktop === true}
      />

      <div className="fixed right-3 top-2 z-[60] flex items-center gap-2 md:hidden">
        {isDesktop === false && (
          <NotificationBell
            audience="admin"
            className="size-10 rounded-full border border-border bg-background/90 shadow-lg backdrop-blur-xl"
          />
        )}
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

      {/* Móvil: barra inferior que se desliza de lado (sin apiñar las 7 secciones). */}
      <nav
        ref={mobileNavRef}
        aria-label="Navegación principal móvil"
        className="mobile-nav-scroll fixed inset-x-0 bottom-0 z-50 flex h-16 snap-x snap-mandatory items-center overflow-x-auto overscroll-x-contain border-t border-border bg-background/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.25)] backdrop-blur-xl md:hidden"
      >
        {[...navItems, { title: "Configuración", icon: Settings, href: "/configuracion" }].map((item) => {
          const isActive = pathname === item.href
          return (
            <Link
              key={item.title}
              href={item.href}
              data-active={isActive || undefined}
              data-speculation={item.href === "/configuracion" ? "prefetch" : "prerender"}
              onMouseEnter={() => handleLinkHover(item.href)}
              className={`flex w-[5.25rem] shrink-0 snap-start flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-colors ${isActive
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

