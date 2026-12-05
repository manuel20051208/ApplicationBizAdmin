"use client"

import { AppSidebar } from "@/components/dashboard/app-sidebar"
import { MyProfessionalProfile } from "@/components/dashboard/my-professional-profile"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

/** Perfil de servicios del admin (módulo SERVICIOS). */
export default function PerfilProfesionalPage() {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <main className="flex-1 space-y-6 p-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6">
          <MyProfessionalProfile />
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
