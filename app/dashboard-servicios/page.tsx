"use client"

import { AppSidebar } from "@/components/dashboard/app-sidebar"
import { ServicesDashboard } from "@/components/dashboard/services-dashboard"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

export default function DashboardServiciosPage() {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <main className="flex-1 space-y-6 p-3 pb-24 sm:p-6 sm:pb-6">
          <ServicesDashboard />
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
