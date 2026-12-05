"use client"

import { AppSidebar } from "@/components/dashboard/app-sidebar"
import { MyHires } from "@/components/portal/my-hires"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

/** Contrataciones que le llegan al admin como profesional (módulo SERVICIOS). */
export default function ContratacionesRecibidasPage() {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <main className="flex-1 space-y-6 p-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6">
          <MyHires mode="professional" />
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
