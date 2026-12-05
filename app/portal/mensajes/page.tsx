import { Suspense } from "react"
import { ChatInbox } from "@/components/chat/chat-inbox"

export const metadata = { title: "Mensajes · BizShop" }

/** Chat del cliente con las tiendas. `?tienda=ID&producto=ID` abre (o crea) el chat con esa tienda. */
export default function PortalMessagesPage() {
  return (
    <Suspense>
      <ChatInbox audience="client" />
    </Suspense>
  )
}
