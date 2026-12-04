"use client"

import { MyHires } from "@/components/portal/my-hires"

/** Contrataciones del consumidor (la tienda es solo para consumidores; las recibidas viven en el admin). */
export default function ContratacionesPage() {
  return <MyHires mode="client" />
}
