"use client"

import { useEffect, useMemo, useState } from "react"
import dynamic from "next/dynamic"
import { BadgePercent, CheckCircle2, Minus, Plus, ShoppingBag } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { formatCurrency } from "@/lib/format"
import { getStoredUser } from "@/lib/services/authService"
import { fetchMyShCouponAssignments, type ShCouponAssignment } from "@/lib/services/couponService"
import {
  isCouponPurchaseError,
  PurchaseError,
  purchaseSecondHand,
  type ShPurchaseResponseDTO,
} from "@/lib/services/saleService"
import type { ShProduct } from "@/lib/services/shProductService"

const LinkCardDialog = dynamic(
  () => import("@/components/portal/link-card-dialog").then((m) => m.LinkCardDialog),
  { ssr: false },
)

interface ShBuyPanelProps {
  product: ShProduct
  /** Se llama después de una compra exitosa (para recargar stock). */
  onPurchased?: () => void
}

function isUsable(coupon: ShCouponAssignment) {
  const expires = new Date(coupon.cuponDateLimit).getTime()
  if (Number.isFinite(expires) && expires <= Date.now()) return false
  return coupon.remainingUsage !== 0
}

/** Compra directa de una publicación de segunda mano: cantidad, cupón SH opcional y pago con la tarjeta activa. */
export function ShBuyPanel({ product, onPurchased }: ShBuyPanelProps) {
  const [quantity, setQuantity] = useState(1)
  const [coupons, setCoupons] = useState<ShCouponAssignment[]>([])
  const [couponCode, setCouponCode] = useState("")
  const [couponError, setCouponError] = useState<string | null>(null)
  const [buying, setBuying] = useState(false)
  const [linkCardOpen, setLinkCardOpen] = useState(false)
  const [result, setResult] = useState<ShPurchaseResponseDTO | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchMyShCouponAssignments()
      .then((rows) => { if (!cancelled) setCoupons(rows) })
      .catch(() => { if (!cancelled) setCoupons([]) })
    return () => { cancelled = true }
  }, [])

  // Cupones asignados que aplican a esta publicación (una fila por producto).
  const productCoupons = useMemo(() => {
    const byCode = new Map<string, ShCouponAssignment>()
    for (const row of coupons) {
      if (row.productId !== product.id || !isUsable(row)) continue
      byCode.set(row.cuponCode.toUpperCase(), row)
    }
    return Array.from(byCode.values())
  }, [coupons, product.id])

  const maxQty = Math.max(product.stock, 0)
  const subtotal = product.price * quantity
  const selected = productCoupons.find((c) => c.cuponCode.toUpperCase() === couponCode.trim().toUpperCase())
  const estimatedDiscount = selected ? Math.min(subtotal, (subtotal * selected.discount) / 100) : 0

  const handleBuy = async () => {
    const clientId = Number(getStoredUser("customer")?.id)
    if (!Number.isFinite(clientId) || clientId <= 0) {
      toast.error("Inicia sesión como cliente para comprar.")
      return
    }
    setBuying(true)
    setCouponError(null)
    try {
      const response = await purchaseSecondHand({
        clientId,
        cuponCode: couponCode || null,
        items: [{ productId: product.id, quantity }],
      })
      setResult(response)
      toast.success("¡Compra realizada!")
      onPurchased?.()
    } catch (error) {
      if (isCouponPurchaseError(error)) {
        setCouponError(error.message)
      } else if (error instanceof PurchaseError && (error.status === 402 || /tarjeta activa/i.test(error.message))) {
        toast.info("Vincula una tarjeta para completar la compra.")
        setLinkCardOpen(true)
      } else {
        toast.error(error instanceof Error ? error.message : "No se pudo completar la compra.")
      }
    } finally {
      setBuying(false)
    }
  }

  if (result) {
    return (
      <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
        <p className="flex items-center gap-2 font-semibold text-foreground">
          <CheckCircle2 className="size-5 text-primary" aria-hidden="true" />
          Compra realizada
        </p>
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{formatCurrency(result.originalTotal)}</dd></div>
          {result.discountApplied > 0 && (
            <div className="flex justify-between"><dt className="text-muted-foreground">Descuento {result.cuponCode ? `(${result.cuponCode})` : ""}</dt><dd>−{formatCurrency(result.discountApplied)}</dd></div>
          )}
          <div className="flex justify-between font-semibold"><dt>Total pagado</dt><dd>{formatCurrency(result.totalAmount)}</dd></div>
        </dl>
        <p className="text-xs text-muted-foreground">La verás en "Mis compras". Puedes cancelarla dentro de las 24 horas.</p>
      </div>
    )
  }

  if (maxQty === 0) {
    return <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">Esta publicación está agotada.</p>
  }

  return (
    <div className="space-y-4 rounded-xl border border-border p-4">
      <div className="flex items-center justify-between gap-3">
        <Label>Cantidad</Label>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="icon" className="size-8" disabled={quantity <= 1} onClick={() => setQuantity((q) => Math.max(1, q - 1))} aria-label="Quitar uno">
            <Minus className="size-4" />
          </Button>
          <span className="w-8 text-center font-semibold tabular-nums" aria-live="polite">{quantity}</span>
          <Button type="button" variant="outline" size="icon" className="size-8" disabled={quantity >= maxQty} onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))} aria-label="Agregar uno">
            <Plus className="size-4" />
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`sh-coupon-${product.id}`} className="flex items-center gap-1.5">
          <BadgePercent className="size-4 text-primary" aria-hidden="true" />
          Cupón (opcional)
        </Label>
        {productCoupons.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {productCoupons.map((coupon) => {
              const active = coupon.cuponCode.toUpperCase() === couponCode.trim().toUpperCase()
              return (
                <button
                  key={coupon.cuponCode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => { setCouponCode(active ? "" : coupon.cuponCode.toUpperCase()); setCouponError(null) }}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${active ? "border-primary bg-primary text-primary-foreground" : "border-primary/30 text-primary hover:bg-primary/10"}`}
                >
                  {coupon.cuponCode} · −{coupon.discount}%
                </button>
              )
            })}
          </div>
        )}
        <Input
          id={`sh-coupon-${product.id}`}
          value={couponCode}
          onChange={(event) => { setCouponCode(event.target.value.toUpperCase()); setCouponError(null) }}
          placeholder="Escribe un código"
          className="font-mono uppercase"
          aria-invalid={couponError ? true : undefined}
        />
        {couponError && <p className="text-xs text-destructive" role="alert">{couponError}</p>}
      </div>

      <div className="space-y-1 border-t border-border pt-3 text-sm">
        <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
        {estimatedDiscount > 0 && (
          <div className="flex justify-between text-primary"><span>Descuento estimado</span><span>−{formatCurrency(estimatedDiscount)}</span></div>
        )}
        <div className="flex justify-between font-semibold"><span>Total</span><span>{formatCurrency(subtotal - estimatedDiscount)}</span></div>
      </div>

      <Button type="button" className="w-full gap-2" disabled={buying} onClick={() => void handleBuy()}>
        <ShoppingBag className="size-4" aria-hidden="true" />
        {buying ? "Procesando..." : "Comprar ahora"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">Se cobra a tu tarjeta activa.</p>

      <LinkCardDialog open={linkCardOpen} onOpenChange={setLinkCardOpen} onLinked={() => setLinkCardOpen(false)} />
    </div>
  )
}
