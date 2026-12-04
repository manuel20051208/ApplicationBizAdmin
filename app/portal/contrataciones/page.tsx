"use client"

import { Suspense } from "react"
import { MyHires } from "@/components/portal/my-hires"

export default function ContratacionesPage() {
  // useSearchParams (pestaña ?tab=recibidas) necesita un límite de Suspense.
  return (
    <Suspense fallback={null}>
      <MyHires />
    </Suspense>
  )
}
