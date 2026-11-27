"use client"

import { useState } from "react"
import Image from "next/image"
import { BadgePercent, Minus, Plus, ShoppingCart, Trash2, ImageIcon, Truck, X } from "lucide-react"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { getImageUrl, type Product, type ProductImage } from "@/lib/services/productService"
import { FREE_SHIPPING_THRESHOLD, SHIPPING_FEE } from "@/lib/portal-store"
import type { CartItem } from "@/lib/portal-store"
import type { CouponAssignment } from "@/lib/services/couponService"
import { ClientCouponList } from "@/components/portal/client-coupon-list"
import { toast } from "sonner"

interface CartSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  cart: CartItem[]
  products: Product[]
  getProductImages: (productId: number) => ProductImage[]
  onUpdateQuantity: (productId: number, quantity: number) => void
  onRemove: (productId: number) => void
  formatCurrency: (amount: number) => string
  couponCode: string | null
  /** Mensaje del backend si rechazó el cupón al comprar. */
  couponError?: string | null
  onCouponChange: (code: string | null) => void
  clientCoupons: CouponAssignment[]
}

export function CartSheet({
  open,
  onOpenChange,
  cart,
  products,
  getProductImages,
  onUpdateQuantity,
  onRemove,
  formatCurrency,
  couponCode,
  couponError = null,
  onCouponChange,
  clientCoupons,
}: CartSheetProps) {
  const [couponInput, setCouponInput] = useState("")
  const lines = cart
    .map((item) => {
      const product = products.find((p) => p.id === item.productId)
      if (!product) return null
      return { item, product }
    })
    .filter(Boolean) as { item: CartItem; product: Product }[]

  const subtotal = lines.reduce((sum, { item, product }) => sum + product.price * item.quantity, 0)
  const totalItems = lines.reduce((sum, { item }) => sum + item.quantity, 0)
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE
  const total = subtotal + shipping

  const applyCoupon = (raw?: string) => {
    const code = (raw ?? couponInput).trim().toUpperCase()
    if (!code) return
    onCouponChange(code)
    setCouponInput("")
    toast.success(`Cupón ${code} seleccionado`)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="mx-auto max-h-[85vh] max-w-lg rounded-t-2xl px-0">
        <SheetHeader className="px-6 pb-2 text-left">
          <SheetTitle className="flex items-center gap-2">
            <ShoppingCart className="size-5 text-primary" />
            Tu carrito
          </SheetTitle>
          <SheetDescription>
            {totalItems === 0
              ? "Agrega productos desde la tienda"
              : `${totalItems} artículo${totalItems !== 1 ? "s" : ""} · ${formatCurrency(subtotal)}`}
          </SheetDescription>
        </SheetHeader>

        {lines.length > 0 && (
          <div className="border-b border-border px-6 py-3">
            {total >= FREE_SHIPPING_THRESHOLD ? (
              <p className="flex items-center gap-2 text-xs font-semibold text-green-600">
                <Truck className="size-4" />
                ¡Envío gratis aplicado!
              </p>
            ) : (
              <>
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Truck className="size-4 shrink-0 text-primary" />
                  <span>
                    Te faltan{" "}
                    <span className="font-bold text-foreground">
                      {formatCurrency(FREE_SHIPPING_THRESHOLD - total)}
                    </span>{" "}
                    para envío gratis
                  </span>
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-500"
                    style={{ width: `${Math.min(100, (total / FREE_SHIPPING_THRESHOLD) * 100)}%` }}
                  />
                </div>
              </>
            )}
          </div>
        )}

        <ScrollArea className="max-h-[50vh] px-6">
          {lines.length === 0 ? (
            <div className="flex flex-col items-center rounded-2xl border border-border bg-card py-10 text-center text-muted-foreground">
              <div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-muted">
                <ShoppingCart className="size-7 opacity-40" />
              </div>
              <p className="text-sm font-medium text-foreground">Carrito vacío</p>
              <p className="mt-1 text-xs">Los productos que agregues aparecerán aquí.</p>
            </div>
          ) : (
            <ul className="space-y-4 pb-4">
              {lines.map(({ item, product }) => {
                const images = getProductImages(product.id)
                const thumb = images[0]
                return (
                  <li key={product.id} className="flex gap-3">
                    <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {thumb && (thumb.url || thumb.filePath) ? (
                        <Image
                          src={getImageUrl(thumb, 128)}
                          alt={product.name}
                          fill
                          className="object-contain p-1"
                          sizes="64px"
                        />
                      ) : (
                        <div className="flex size-full items-center justify-center">
                          <ImageIcon className="size-6 text-muted-foreground/50" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold text-foreground">
                        {product.name}
                      </p>
                      <p className="text-sm font-bold text-primary">
                        {formatCurrency(product.price)}
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="size-7"
                          onClick={() =>
                            onUpdateQuantity(product.id, Math.max(0, item.quantity - 1))
                          }
                        >
                          <Minus className="size-3" />
                        </Button>
                        <span className="min-w-[1.5rem] text-center text-sm font-medium">
                          {item.quantity}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="size-7"
                          disabled={item.quantity >= product.stock}
                          onClick={() => onUpdateQuantity(product.id, item.quantity + 1)}
                        >
                          <Plus className="size-3" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7 text-destructive hover:text-destructive"
                          onClick={() => onRemove(product.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold text-foreground">
                        {formatCurrency(product.price * item.quantity)}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </ScrollArea>

        {lines.length > 0 && (
          <>
            <div className="border-t border-border px-6 py-3">
              {couponCode ? (
                <div className={`flex items-center justify-between rounded-xl border px-3 ${couponError ? "border-destructive/40 bg-destructive/5" : "border-primary/30 bg-primary/5"} py-2`}>
                  <div className="flex items-center gap-2">
                    <BadgePercent className="size-4 shrink-0 text-primary" />
                    <div>
                      <p className="text-xs font-bold text-foreground">{couponCode}</p>
                      {couponError ? (
                        <p role="alert" className="text-[11px] text-destructive">{couponError}</p>
                      ) : (
                        <p className="text-[10px] text-muted-foreground">Se validará al comprar</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Quitar cupón"
                    className="rounded-full p-1 text-muted-foreground hover:text-destructive"
                    onClick={() => onCouponChange(null)}
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    <Input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && applyCoupon()}
                      placeholder="Escribe un código de cupón"
                      className="h-9 flex-1 text-xs"
                    />
                    <Button variant="secondary" size="sm" className="h-9" onClick={() => applyCoupon()}>
                      Aplicar
                    </Button>
                  </div>
                  <ClientCouponList
                    coupons={clientCoupons}
                    activeCode={couponCode}
                    onApply={(code) => applyCoupon(code)}
                  />
                </>
              )}
            </div>

            <Separator />
            <div className="space-y-1.5 px-6 py-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-medium">{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Envío</span>
                <span className={shipping === 0 ? "font-medium text-green-600" : "font-medium"}>
                  {shipping === 0 ? "Gratis" : formatCurrency(shipping)}
                </span>
              </div>
              <Separator className="my-2" />
              <div className="flex items-center justify-between">
                <span className="font-semibold">Total</span>
                <span className="text-lg font-bold text-foreground">{formatCurrency(total)}</span>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
