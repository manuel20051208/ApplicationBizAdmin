"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Bell } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useNotifications, type NotificationAudience } from "@/hooks/use-notifications"
import { notificationHref, notificationType } from "@/lib/notification-types"
import { cn } from "@/lib/utils"

function timeAgo(iso: string) {
  const date = new Date(iso)
  const diff = (Date.now() - date.getTime()) / 1000
  if (Number.isNaN(diff)) return ""
  if (diff < 60) return "ahora"
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`
  if (diff < 7 * 86400) return `hace ${Math.floor(diff / 86400)} d`
  return date.toLocaleDateString("es-CO", { day: "numeric", month: "short" })
}

/** Campanita con contador y lista (admin o cliente). */
export function NotificationBell({ audience, className }: { audience: NotificationAudience; className?: string }) {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications(audience)
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const label = unreadCount > 0 ? `Notificaciones, ${unreadCount} sin leer` : "Notificaciones"

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn(
            "relative flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
            "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
            className
          )}
        >
          <Bell aria-hidden className="size-4" />
          {unreadCount > 0 && (
            <span
              aria-hidden
              className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-primary-foreground"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="z-[90] w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="text-sm font-semibold text-foreground">Notificaciones</p>
          {unreadCount > 0 && (
            <button type="button" onClick={markAllAsRead} className="text-xs font-medium text-primary hover:underline">
              Marcar todas como leídas
            </button>
          )}
        </div>
        {notifications.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">No tienes notificaciones.</p>
        ) : (
          <ul className="max-h-96 overflow-y-auto py-1">
            {notifications.map((n) => {
              const type = notificationType(n.tipo)
              const Icon = type.icon
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      markAsRead(n.id)
                      const href = audience === "client" ? notificationHref(n.tipo) : null
                      if (href) {
                        setOpen(false)
                        router.push(href)
                      }
                    }}
                    className={cn(
                      "flex w-full items-start gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted",
                      !n.leida && "bg-primary/5"
                    )}
                  >
                    <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full", type.tone)}>
                      <Icon aria-hidden className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">{type.label}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{timeAgo(n.timestamp)}</span>
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{n.mensaje}</span>
                    </span>
                    {!n.leida && (
                      <>
                        <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-primary" />
                        <span className="sr-only">Sin leer</span>
                      </>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  )
}
