import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { TableCell, TableRow } from "@/components/ui/table"

type TableEmptyStateProps = {
  colSpan: number
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
}

/** Fila que ocupa toda la tabla cuando no hay nada que mostrar: ícono, título, explicación y una acción opcional. */
export function TableEmptyState({ colSpan, icon: Icon, title, description, action }: TableEmptyStateProps) {
  return (
    <TableRow className="border-border hover:bg-transparent">
      <TableCell colSpan={colSpan} className="py-14">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-muted">
            <Icon className="size-6 text-muted-foreground" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <p className="font-semibold text-foreground">{title}</p>
            <p className="mx-auto max-w-sm whitespace-normal text-sm text-muted-foreground">{description}</p>
          </div>
          {action}
        </div>
      </TableCell>
    </TableRow>
  )
}
