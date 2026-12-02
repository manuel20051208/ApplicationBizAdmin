import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Lista de ajustes: filas separadas por una línea fina dentro de un solo borde
 * (en vez de una caja por dato), para que las tarjetas de configuración se vean livianas.
 * Es un contenedor de consulta (`@container`): cada fila decide su forma por el ancho
 * de la tarjeta y no por el de la ventana.
 */
export function SettingsList({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <ul className={cn("@container divide-y divide-border rounded-xl border border-border", className)}>
      {children}
    </ul>
  )
}

interface SettingRowProps {
  icon: LucideIcon
  label: string
  /** Dato actual (nombre, correo…). Si falta se muestra `placeholder` atenuado. */
  value?: ReactNode
  placeholder?: string
  /** Texto de ayuda bajo la etiqueta cuando la fila es una acción y no un dato. */
  description?: ReactNode
  /** Botones o insignias de la derecha. */
  action?: ReactNode
}

/** Fila de ajuste: ícono + etiqueta/valor a la izquierda y acción a la derecha (debajo si no cabe). */
export function SettingRow({ icon: Icon, label, value, placeholder = "Sin agregar", description, action }: SettingRowProps) {
  const hasValue = value !== undefined && value !== null && value !== ""
  return (
    <li className="flex flex-col gap-3 p-4 @md:flex-row @md:items-center @md:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          {description !== undefined ? (
            <p className="text-sm text-pretty">{description}</p>
          ) : hasValue ? (
            <p className="font-medium [overflow-wrap:anywhere]">{value}</p>
          ) : (
            <p className="text-sm italic text-muted-foreground">{placeholder}</p>
          )}
        </div>
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2 @md:justify-end">{action}</div>}
    </li>
  )
}
