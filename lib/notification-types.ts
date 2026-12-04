import {
  AlertTriangle,
  Ban,
  Bell,
  BriefcaseBusiness,
  CheckCircle2,
  Clock,
  MessageSquareText,
  ShoppingCart,
  Star,
  ThumbsDown,
  ThumbsUp,
  TicketPercent,
  UserPlus,
  Wrench,
  XCircle,
  type LucideIcon,
} from "lucide-react"

/**
 * Tipos que manda el backend (campo `tipo` y nombre del evento SSE).
 * Admin (/api/notification): VENTA_NUEVA, CLIENTE_NUEVO, STOCK_BAJO y, desde V22,
 * RESENA_NUEVA, VENTA_CANCELADA, CUPON_POR_VENCER.
 * Cliente (/api/client-notification, V22): COMPRA_CONFIRMADA, CUPON_ASIGNADO, VENTA_CANCELADA.
 * Contrataciones de profesionales (V28; desde 2026-12-04 el profesional es ADMIN): CONTRATACION_NUEVA,
 * CONTRATACION_ACEPTADA, CONTRATACION_RECHAZADA, CONTRATACION_COMPLETADA,
 * CONTRATACION_CANCELADA, RESENA_RECIBIDA. Tipos desconocidos caen en "Aviso".
 */
export const NOTIFICATION_TYPES: Record<string, { label: string; icon: LucideIcon; tone: string }> = {
  VENTA_NUEVA: { label: "Venta nueva", icon: ShoppingCart, tone: "text-primary bg-primary/10" },
  CLIENTE_NUEVO: { label: "Cliente nuevo", icon: UserPlus, tone: "text-primary bg-primary/10" },
  STOCK_BAJO: { label: "Stock bajo", icon: AlertTriangle, tone: "text-amber-600 bg-amber-500/10" },
  RESENA_NUEVA: { label: "Reseña nueva", icon: MessageSquareText, tone: "text-primary bg-primary/10" },
  VENTA_CANCELADA: { label: "Venta cancelada", icon: Ban, tone: "text-destructive bg-destructive/10" },
  CUPON_POR_VENCER: { label: "Cupón por vencer", icon: Clock, tone: "text-amber-600 bg-amber-500/10" },
  COMPRA_CONFIRMADA: { label: "Compra confirmada", icon: CheckCircle2, tone: "text-primary bg-primary/10" },
  CUPON_ASIGNADO: { label: "Cupón para ti", icon: TicketPercent, tone: "text-primary bg-primary/10" },
  CONTRATACION_NUEVA: { label: "Te contrataron", icon: BriefcaseBusiness, tone: "text-primary bg-primary/10" },
  CONTRATACION_ACEPTADA: { label: "Contratación aceptada", icon: ThumbsUp, tone: "text-primary bg-primary/10" },
  CONTRATACION_RECHAZADA: { label: "Contratación rechazada", icon: ThumbsDown, tone: "text-destructive bg-destructive/10" },
  CONTRATACION_COMPLETADA: { label: "Trabajo completado", icon: Wrench, tone: "text-primary bg-primary/10" },
  CONTRATACION_CANCELADA: { label: "Contratación cancelada", icon: XCircle, tone: "text-destructive bg-destructive/10" },
  RESENA_RECIBIDA: { label: "Reseña recibida", icon: Star, tone: "text-amber-600 bg-amber-500/10" },
}

export function notificationType(tipo: string) {
  return NOTIFICATION_TYPES[tipo?.toUpperCase()] ?? { label: "Aviso", icon: Bell, tone: "text-muted-foreground bg-muted" }
}

/**
 * A dónde lleva una notificación de contrataciones al tocarla (el mensaje no trae el id).
 * Desde 2026-12-04 el profesional es un ADMIN: lo que le llega al profesional (nueva, cancelada
 * por el cliente, reseña) va a /contrataciones-recibidas; lo del cliente, a /portal/contrataciones.
 * Null = solo marcar leída.
 */
export function notificationHref(tipo: string, audience: "admin" | "client" = "client"): string | null {
  if (audience === "admin") {
    switch (tipo) {
      case "CONTRATACION_NUEVA":
      case "CONTRATACION_CANCELADA":
      case "RESENA_RECIBIDA":
        return "/contrataciones-recibidas"
      default:
        return null
    }
  }
  switch (tipo) {
    case "CONTRATACION_ACEPTADA":
    case "CONTRATACION_RECHAZADA":
    case "CONTRATACION_COMPLETADA":
    case "CONTRATACION_CANCELADA":
      return "/portal/contrataciones"
    default:
      return null
  }
}
