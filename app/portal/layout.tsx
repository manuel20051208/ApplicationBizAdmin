"use client"

import { PortalHeader } from "@/components/portal/portal-header"
import { GoogleCallbackClient } from "@/components/auth/GoogleCallbackClient"
import { CartProvider } from "@/lib/cart-store"

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="portal-shell min-h-dvh bg-background">
      <GoogleCallbackClient>
        <CartProvider>
          <PortalHeader />
          <main className="mx-auto max-w-[1440px] overflow-x-hidden p-3 pb-[calc(10rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(10rem+env(safe-area-inset-bottom))] md:pb-28">
            {children}
          </main>
        </CartProvider>
      </GoogleCallbackClient>
    </div>
  )
}
