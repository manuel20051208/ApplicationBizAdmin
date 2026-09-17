"use client"

import { createContext, useContext, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from "react"
import type { CartItem } from "@/lib/portal-store"

interface CartContextValue {
  cart: CartItem[]
  setCart: Dispatch<SetStateAction<CartItem[]>>
  mergeIntoCart: (items: CartItem[]) => void
  clearCart: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([])

  const mergeIntoCart = (items: CartItem[]) => {
    setCart((prev) => {
      const next = [...prev]
      for (const item of items) {
        const existing = next.find((i) => i.productId === item.productId)
        if (existing) existing.quantity += item.quantity
        else next.push({ ...item })
      }
      return next
    })
  }

  const clearCart = () => setCart([])

  const value = useMemo(
    () => ({ cart, setCart, mergeIntoCart, clearCart }),
    [cart],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error("useCart debe usarse dentro de CartProvider")
  return ctx
}