/**
 * Tipo de venta que devuelve el backend (migración V16) en /api/sales-items/* y
 * /api/client/user-payments. Las ventas de segunda mano tienen su propia tabla,
 * así que sus ids pueden repetirse con los de las ventas normales.
 */
export type SaleType = "NEW" | "SECOND_HAND"

export function isSecondHand(saleType?: string | null): boolean {
  return saleType === "SECOND_HAND"
}

/** Clave única de una fila: `${saleType}-${id}` (los ids chocan entre NEW y SECOND_HAND). */
export function saleKey(saleType: string | null | undefined, id: number | string | null | undefined): string {
  return `${isSecondHand(saleType) ? "SECOND_HAND" : "NEW"}-${id ?? ""}`
}

export function saleTypeLabel(saleType?: string | null): string {
  return isSecondHand(saleType) ? "Segunda mano" : "Nuevo"
}

/** Código visible de la venta: VEN-001 para normales, SH-001 para segunda mano. */
export function saleCode(saleType: string | null | undefined, id: number | string): string {
  return `${isSecondHand(saleType) ? "SH" : "VEN"}-${String(id).padStart(3, "0")}`
}
