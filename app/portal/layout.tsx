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
    <div className="min-h-screen bg-background">
      <GoogleCallbackClient>
        <CartProvider>
          <PortalHeader />
          <main className="mx-auto max-w-[1440px] overflow-x-hidden p-3 pb-40 sm:p-6 sm:pb-40 md:pb-28">
            {children}
          </main>
        </CartProvider>
      </GoogleCallbackClient>
    </div>
  )
}
