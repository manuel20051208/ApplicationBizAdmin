import {
  AlertTriangle,
  Ban,
  Bell,
  CheckCircle2,
  Clock,
  MessageSquareText,
  ShoppingCart,
  TicketPercent,
  UserPlus,
  type LucideIcon,
} from "lucide-react"

/**
 * Tipos que manda el backend (campo `tipo` y nombre del evento SSE).
 * Admin (/api/notification): VENTA_NUEVA, CLIENTE_NUEVO, STOCK_BAJO y, desde V22,
 * RESENA_NUEVA, VENTA_CANCELADA, CUPON_POR_VENCER.
 * Cliente (/api/client-notification, V22): COMPRA_CONFIRMADA, CUPON_ASIGNADO, VENTA_CANCELADA.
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
}

export function notificationType(tipo: string) {
  return NOTIFICATION_TYPES[tipo?.toUpperCase()] ?? { label: "Aviso", icon: Bell, tone: "text-muted-foreground bg-muted" }
}
