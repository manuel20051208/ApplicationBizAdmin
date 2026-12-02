import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar"
import { AppSidebar } from "@/components/dashboard/app-sidebar"
import { DashboardContent } from "@/components/dashboard/dashboard-content"
import { GoogleCallbackAdmin } from "@/components/auth/GoogleCallbackAdmin"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; code?: string; photo?: string }>
}) {
  const params = await searchParams
  const cookieStore = await cookies()
  const sessionCookie = cookieStore.get("biz-admin-token")

  // Permitir acceso si viene con token de Google OAuth2 en la URL
  const hasOAuthToken = Boolean(params.token || params.code)

  if (!sessionCookie && !hasOAuthToken) {
    redirect("/login")
  }

  return (
    <GoogleCallbackAdmin>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          
          <main className="flex flex-1 flex-col">
            <DashboardContent />
          </main>
        </SidebarInset>
      </SidebarProvider>
    </GoogleCallbackAdmin>
  )
}
