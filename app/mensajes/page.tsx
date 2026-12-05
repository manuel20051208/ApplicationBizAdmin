import { Suspense } from "react"
import { AppSidebar } from "@/components/dashboard/app-sidebar"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { ChatInbox } from "@/components/chat/chat-inbox"

export const metadata = { title: "Mensajes · BizAdmin" }

/** Chat de la tienda con sus clientes (contrato en docs/mensajeria.md). */
export default function AdminMessagesPage() {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <main className="flex-1 p-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6">
          <Suspense>
            <ChatInbox audience="admin" />
          </Suspense>
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
