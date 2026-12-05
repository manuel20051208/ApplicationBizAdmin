"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ShoppingBag, Store, Recycle, Receipt, Settings, LogOut, Sun, Moon, Truck, BriefcaseBusiness, Wrench, Star, MessageCircle } from "lucide-react"
import { useTheme } from "next-themes"
import { useEffect, useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { getStoredUser, logout, updateStoredUser } from "@/lib/services/authService"
import { isProfileStorageChange } from "@/lib/auth/session"
import { accentIdFromColorType, useAccentColor } from "@/components/accent-color-provider"
import { fetchClientProfile, fetchClientProfilePhotoBlobUrl } from "@/lib/services/clientService"
import { normalizeGooglePhotoUrl, optimizeCloudinaryUrl } from "@/lib/config"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { ProductSearch } from "@/components/portal/product-search"
import { NotificationBell } from "@/components/notifications/notification-bell"
import { useChatUnread } from "@/hooks/use-chat"
import { HoverMenu, MenuLink, type AdminNavLink } from "@/components/dashboard/admin-top-menu"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export function PortalHeader() {
  const pathname = usePathname()
  const router = useRouter()
  const { resolvedTheme, setTheme } = useTheme()
  const { setAccent } = useAccentColor()
  const [mounted, setMounted] = useState(false)
  const [clientName, setClientName] = useState("Cliente")
  const [avatarUrl, setAvatarUrl] = useState("")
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

  // Barra inferior del celular (`short` cabe sin cortarse). En escritorio se usa navGroups.
  const navItems = [
    { label: "Tienda", short: "Tienda", href: "/portal", icon: Store },
    { label: "Segunda mano", short: "2ª mano", href: "/portal/segunda-mano", icon: Recycle },
    { label: "Mis Compras", short: "Compras", href: "/portal/compras", icon: Receipt },
    { label: "En proceso", short: "En camino", href: "/portal/ventas-proceso", icon: Truck },
    { label: "Configuración", short: "Cuenta", href: "/portal/configuracion", icon: Settings },
  ]
  // Menú de escritorio agrupado por categorías, con el mismo desplegable del admin (admin-top-menu).
  const navGroups: { title: string; items: AdminNavLink[] }[] = [
    {
      title: "Tienda",
      items: [
        { title: "Productos", description: "El catálogo de las tiendas", icon: Store, href: "/portal" },
        { title: "Segunda mano", description: "Artículos usados", icon: Recycle, href: "/portal/segunda-mano" },
      ],
    },
    {
      title: "Mis pedidos",
      items: [
        { title: "Mis compras", description: "Historial y facturas", icon: Receipt, href: "/portal/compras" },
        { title: "En proceso", description: "Pedidos en camino", icon: Truck, href: "/portal/ventas-proceso" },
        { title: "Mis reseñas", description: "Lo que opinaste de tus compras", icon: Star, href: "/portal/resenas" },
      ],
    },
    {
      title: "Profesionales",
      items: [
        { title: "Buscar profesionales", description: "Quién te ayuda cerca", icon: Wrench, href: "/portal/profesionales" },
        { title: "Mis contrataciones", description: "Los profesionales que contrataste", icon: BriefcaseBusiness, href: "/portal/contrataciones" },
      ],
    },
  ]
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const desktopNavRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenGroup(null)
    }
    const onPointerDown = (e: PointerEvent) => {
      if (desktopNavRef.current && !desktopNavRef.current.contains(e.target as Node)) setOpenGroup(null)
    }
    window.addEventListener("keydown", onKey)
    document.addEventListener("pointerdown", onPointerDown)
    return () => {
      window.removeEventListener("keydown", onKey)
      document.removeEventListener("pointerdown", onPointerDown)
    }
  }, [])
  /** Grupo activo: la ficha /portal/profesionales/[id] cuenta como "Buscar profesionales". */
  const isActiveHref = (href: string) =>
    pathname === href || (href === "/portal/profesionales" && pathname.startsWith("/portal/profesionales/"))

  const chatUnread = useChatUnread("client")
  const isDark = resolvedTheme === "dark"
  const toggleTheme = () => setTheme(isDark ? "light" : "dark")

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-card pt-[env(safe-area-inset-top)]">
      {/* Sin backdrop-filter en el header: crearía un bloque contenedor y la barra fija de abajo (hija del header) quedaría pegada arriba. */}
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:h-16 sm:px-6">
        {/* Logo + buscador (en el celular el buscador ocupa todo el ancho libre) */}
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3 md:flex-none">
          <Link href="/portal" data-speculation="prerender" className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary">
              <ShoppingBag className="size-5 text-primary-foreground" />
            </div>
            {/* En tablet (md) se esconde el nombre para que quepan los grupos del menú. */}
            <span className={`${pathname === "/portal" ? "hidden sm:inline" : ""} text-lg font-bold tracking-tight text-foreground md:hidden lg:inline`}>BizShop</span>
          </Link>
          {pathname === "/portal" && (
            <ProductSearch className="min-w-0 flex-1 sm:w-64 sm:flex-none md:w-36 lg:w-40 xl:w-52 2xl:w-64" />
          )}
        </div>

        {/* Navegación de escritorio: grupos que se despliegan al pasar el mouse (como en el admin) */}
        <nav ref={desktopNavRef} aria-label="Navegación principal" className="hidden h-full items-center md:flex">
          {navGroups.map((group) => {
            const current = group.items.find((item) => isActiveHref(item.href))
            return (
              <HoverMenu
                key={group.title}
                id={group.title}
                openId={openGroup}
                setOpenId={setOpenGroup}
                active={Boolean(current)}
                trigger={
                  <span className="whitespace-nowrap">
                    {group.title}
                    {current && <span className="hidden font-normal text-muted-foreground xl:inline"> · {current.title}</span>}
                  </span>
                }
              >
                <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {group.title}
                </p>
                {group.items.map((item) => (
                  <MenuLink
                    key={item.href}
                    item={item}
                    active={isActiveHref(item.href)}
                    onHover={(href) => router.prefetch(href)}
                    onNavigate={() => setOpenGroup(null)}
                  />
                ))}
              </HoverMenu>
            )
          })}
        </nav>

        {/* Right side */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          {/* Mensajes con las tiendas (chat; ver docs/mensajeria.md) */}
          <Link
            href="/portal/mensajes"
            aria-label={chatUnread > 0 ? `Mensajes, ${chatUnread} sin leer` : "Mensajes"}
            className={`relative flex size-10 items-center justify-center rounded-full transition-colors hover:bg-muted ${pathname === "/portal/mensajes" ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
          >
            <MessageCircle className="size-5" aria-hidden="true" />
            {chatUnread > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                {chatUnread > 9 ? "9+" : chatUnread}
              </span>
            )}
          </Link>
          {/* Campanita del cliente (V22: compra confirmada, cupón asignado, venta cancelada) */}
          <NotificationBell audience="client" />
          {/* Tema y salir: sueltos en escritorio; en el celular viven en el menú del avatar */}
          {mounted && (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={isDark ? "Usar tema claro" : "Usar tema oscuro"}
              className="hidden text-muted-foreground hover:text-foreground md:inline-flex"
            >
              <Sun className="size-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" aria-hidden="true" />
              <Moon className="absolute size-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" aria-hidden="true" />
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`Cuenta de ${clientName}`}
                className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-0 md:bg-muted md:px-1.5 md:py-1.5 2xl:px-3"
              >
                <Avatar className="size-8 md:size-7">
                  <AvatarImage src={avatarUrl} alt="" referrerPolicy="no-referrer" />
                  <AvatarFallback className="bg-primary/20 text-[10px] font-bold uppercase text-primary">
                    {(clientName || "CL").substring(0, 2)}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden max-w-[10rem] truncate text-sm font-medium text-foreground 2xl:inline">{clientName}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="truncate font-semibold">{clientName}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild className="min-h-11 gap-3 md:hidden">
                <Link href="/portal/profesionales">
                  <Wrench className="size-4" aria-hidden="true" />
                  Profesionales cerca
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild className="min-h-11 gap-3 md:hidden">
                <Link href="/portal/contrataciones">
                  <BriefcaseBusiness className="size-4" aria-hidden="true" />
                  Mis contrataciones
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild className="min-h-11 gap-3">
                <Link href="/portal/configuracion">
                  <Settings className="size-4" aria-hidden="true" />
                  Configuración
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem className="min-h-11 gap-3" onSelect={toggleTheme}>
                {isDark ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
                {isDark ? "Tema claro" : "Tema oscuro"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="min-h-11 gap-3" onSelect={handleLogout}>
                <LogOut className="size-4" aria-hidden="true" />
                Cerrar sesión
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            aria-label="Cerrar sesión"
            className="hidden gap-1.5 text-sm text-muted-foreground hover:text-foreground md:inline-flex"
          >
            <LogOut className="size-4" aria-hidden="true" />
            <span className="hidden xl:inline">Salir</span>
          </Button>
        </div>
      </div>

      {/* Barra inferior del celular: una fila, etiquetas cortas y pastilla en la pestaña activa
          (no solo color). Respeta la zona segura del iPhone. */}
      <nav
        aria-label="Navegación principal móvil"
        className="fixed inset-x-0 bottom-0 z-[60] border-t border-border bg-card/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <ul className="mx-auto flex max-w-md items-stretch justify-around px-1">
          {navItems.map((item) => {
            const isActive = pathname === item.href
            return (
              <li key={item.href} className="min-w-0 flex-1">
                <Link
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  data-speculation={item.href === "/portal" ? "prerender" : "prefetch"}
                  className={`group flex min-h-16 w-full flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none ${isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  <span
                    className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors group-focus-visible:ring-2 group-focus-visible:ring-ring ${isActive ? "bg-primary/15 text-primary" : "group-active:bg-muted"}`}
                  >
                    <item.icon className="size-5" strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
                  </span>
                  <span className={`max-w-full truncate ${isActive ? "font-semibold" : ""}`}>{item.short}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </header>
  )
}
