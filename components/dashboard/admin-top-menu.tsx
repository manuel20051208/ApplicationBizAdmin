"use client"

import { useCallback, useEffect, useId, useRef, useState } from "react"
import Link from "next/link"
import { ChevronDown, LogOut, Moon, Package, Settings, Sun, type LucideIcon } from "lucide-react"
import { useTheme } from "next-themes"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"
import { NotificationBell } from "@/components/notifications/notification-bell"

export interface AdminNavLink {
  title: string
  description?: string
  icon: LucideIcon
  href: string
}

/** Un enlace suelto o un grupo que se despliega al pasar el mouse. */
export type AdminNavEntry =
  | ({ kind: "link" } & AdminNavLink)
  | { kind: "group"; title: string; items: AdminNavLink[] }

const CLOSE_DELAY_MS = 180

/** Anillo de foco visible (teclado) para los controles del menú. */
export const FOCUS_RING =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"

/**
 * Grupo de navegación desplegable (patrón de navegación del sitio, no menú de aplicación: sin
 * role="menu" y los enlaces siguen en el orden de Tab).
 * - Mouse (dispositivos con hover): se abre al entrar y se cierra al salir mientras sea solo
 *   "vista previa"; un clic durante la vista previa lo deja fijo.
 * - Teclado: el foco NO lo abre; Enter/Espacio en el botón lo abre o cierra. Se cierra al salir
 *   el foco del grupo, con Esc o al hacer clic fuera.
 */
export function HoverMenu({
  id,
  openId,
  setOpenId,
  trigger,
  active,
  align = "left",
  children,
}: {
  id: string
  openId: string | null
  setOpenId: (id: string | null) => void
  trigger: React.ReactNode
  active?: boolean
  align?: "left" | "right"
  children: React.ReactNode
}) {
  const panelId = useId()
  const closeTimer = useRef<number | null>(null)
  const preview = useRef(false)
  const open = openId === id

  const cancelClose = () => {
    if (closeTimer.current != null) window.clearTimeout(closeTimer.current)
    closeTimer.current = null
  }

  useEffect(() => cancelClose, [])
  useEffect(() => {
    if (!open) preview.current = false
  }, [open])

  const canHover = (e: React.PointerEvent) =>
    e.pointerType !== "touch" && window.matchMedia("(hover: hover)").matches

  return (
    <div
      className="relative h-full"
      onPointerEnter={(e) => {
        if (!canHover(e)) return
        cancelClose()
        if (!open) {
          preview.current = true
          setOpenId(id)
        }
      }}
      onPointerLeave={(e) => {
        if (!canHover(e) || !preview.current) return
        cancelClose()
        closeTimer.current = window.setTimeout(() => setOpenId(null), CLOSE_DELAY_MS)
      }}
      onBlur={(e) => {
        const next = e.relatedTarget as Node | null
        if (next && !e.currentTarget.contains(next)) setOpenId(null)
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          if (open && preview.current) {
            preview.current = false // fijarlo abierto en vez de cerrarlo
            return
          }
          preview.current = false
          setOpenId(open ? null : id)
        }}
        className={cn(
          "relative flex h-full items-center gap-1 px-3 text-sm transition-colors",
          FOCUS_RING,
          active || open ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          active && "font-medium"
        )}
      >
        {trigger}
        <ChevronDown
          aria-hidden
          className={cn("size-3.5 transition-transform duration-150 motion-reduce:transition-none", open && "rotate-180")}
        />
        {active && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary" />}
      </button>

      {/* pt-1 deja un puente para que el mouse no "caiga" entre el botón y el panel.
          invisible = fuera del orden de Tab y del árbol de accesibilidad mientras está cerrado. */}
      <div
        id={panelId}
        className={cn(
          "absolute top-full z-[80] pt-1 transition-[opacity,translate] duration-150 motion-reduce:transition-none",
          align === "right" ? "right-0" : "left-0",
          open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-1 opacity-0"
        )}
      >
        <div className="w-72 rounded-lg border border-border bg-popover p-1.5 shadow-lg">{children}</div>
      </div>
    </div>
  )
}

export function MenuLink({
  item,
  active,
  onHover,
  onNavigate,
}: {
  item: AdminNavLink
  active: boolean
  onHover: (href: string) => void
  onNavigate: () => void
}) {
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      data-speculation="prerender"
      aria-current={active ? "page" : undefined}
      onMouseEnter={() => onHover(item.href)}
      onClick={onNavigate}
      className={cn(
        "flex items-start gap-3 rounded-md px-2.5 py-2 transition-colors",
        FOCUS_RING,
        active ? "bg-primary/10" : "hover:bg-muted"
      )}
    >
      <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", active ? "text-primary" : "text-muted-foreground")} />
      <span className="min-w-0">
        <span className={cn("block text-sm", active ? "font-medium text-primary" : "text-foreground")}>{item.title}</span>
        {item.description && <span className="block text-xs text-muted-foreground">{item.description}</span>}
      </span>
    </Link>
  )
}

/**
 * Menú del admin para PC: barra fija arriba, siempre visible. Las secciones van agrupadas por
 * tipo y cada grupo se despliega solo al pasar el mouse. El grupo de la página actual queda
 * subrayado y muestra a su lado la sección elegida. En móvil no se muestra (barra inferior).
 */
export function AdminTopMenu({
  entries,
  pathname,
  businessName,
  fullName,
  avatarUrl,
  onHover,
  onLogout,
  showBell = true,
}: {
  showBell?: boolean
  entries: AdminNavEntry[]
  pathname: string
  businessName: string
  fullName: string
  avatarUrl: string
  onHover: (href: string) => void
  onLogout: () => void
}) {
  const { resolvedTheme, setTheme } = useTheme()
  const [openId, setOpenId] = useState<string | null>(null)
  const close = useCallback(() => setOpenId(null), [])

  const headerRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null)
    }
    const onPointerDown = (e: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) setOpenId(null)
    }
    window.addEventListener("keydown", onKey)
    document.addEventListener("pointerdown", onPointerDown)
    return () => {
      window.removeEventListener("keydown", onKey)
      document.removeEventListener("pointerdown", onPointerDown)
    }
  }, [])

  return (
    <header ref={headerRef} className="fixed inset-x-0 top-0 z-[70] hidden border-b border-border bg-background/95 backdrop-blur md:block">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-6 px-6">
        <Link href="/" className={cn("flex min-w-0 items-center gap-2.5 rounded-md", FOCUS_RING)} onClick={close}>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary">
            <Package className="size-4 text-primary-foreground" />
          </span>
          <span className="truncate text-sm font-semibold text-foreground">{businessName}</span>
        </Link>

        <nav aria-label="Navegación principal" className="flex h-full flex-1 items-center">
          {entries.map((entry) => {
            if (entry.kind === "link") {
              const active = pathname === entry.href
              return (
                <Link
                  key={entry.href}
                  href={entry.href}
                  data-speculation="prerender"
                  aria-current={active ? "page" : undefined}
                  onMouseEnter={() => {
                    onHover(entry.href)
                    setOpenId(null)
                  }}
                  className={cn(
                    "relative flex h-full items-center px-3 text-sm transition-colors",
                    FOCUS_RING,
                    active ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {entry.title}
                  {active && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary" />}
                </Link>
              )
            }
            const current = entry.items.find((item) => item.href === pathname)
            return (
              <HoverMenu
                key={entry.title}
                id={entry.title}
                openId={openId}
                setOpenId={setOpenId}
                active={Boolean(current)}
                trigger={
                  <>
                    {entry.title}
                    {current && <span className="font-normal text-muted-foreground">· {current.title}</span>}
                  </>
                }
              >
                <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {entry.title}
                </p>
                {entry.items.map((item) => (
                  <MenuLink key={item.href} item={item} active={pathname === item.href} onHover={onHover} onNavigate={close} />
                ))}
              </HoverMenu>
            )
          })}
        </nav>

        <div className="flex h-full items-center gap-1">
          {showBell && <NotificationBell audience="admin" />}
          <button
            type="button"
            aria-label="Cambiar tema"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className={cn("relative flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground", FOCUS_RING)}
          >
            <Sun className="size-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
            <Moon className="absolute size-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
          </button>

          <HoverMenu
            id="cuenta"
            openId={openId}
            setOpenId={setOpenId}
            active={pathname === "/configuracion"}
            align="right"
            trigger={
              <span className="flex items-center gap-2">
                <Avatar className="size-7">
                  <AvatarImage src={avatarUrl || "/placeholder-user.jpg"} alt={fullName} />
                  <AvatarFallback className="bg-primary/20 text-xs uppercase text-primary">
                    {fullName.substring(0, 2)}
                  </AvatarFallback>
                </Avatar>
                <span className="max-w-40 truncate">{fullName}</span>
              </span>
            }
          >
            <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Cuenta</p>
            <MenuLink
              item={{ title: "Configuración", description: "Perfil, negocio, ubicación y color", icon: Settings, href: "/configuracion" }}
              active={pathname === "/configuracion"}
              onHover={onHover}
              onNavigate={close}
            />
            <button
              type="button"
              onClick={onLogout}
              className={cn("flex w-full items-start gap-3 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-muted", FOCUS_RING)}
            >
              <LogOut className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span className="text-sm text-foreground">Cerrar sesión</span>
            </button>
          </HoverMenu>
        </div>
      </div>
    </header>
  )
}
