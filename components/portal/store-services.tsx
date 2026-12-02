"use client"

import { useEffect, useMemo, useState } from "react"
import { BadgePercent, Wrench } from "lucide-react"
import { formatCurrency } from "@/lib/format"
import {
  fetchMyServiceCouponAssignments,
  fetchServiceCatalog,
  type ServiceCouponAssignment,
  type ServiceOffered,
} from "@/lib/services/serviceOfferedService"

interface StoreServicesProps {
  adminId: number
  storeName: string
}

/** Servicios de una tienda (catálogo público) con los cupones de servicio que el cliente tiene para ella. */
export function StoreServices({ adminId, storeName }: StoreServicesProps) {
  const [services, setServices] = useState<ServiceOffered[]>([])
  const [coupons, setCoupons] = useState<ServiceCouponAssignment[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    Promise.allSettled([fetchServiceCatalog(adminId), fetchMyServiceCouponAssignments()]).then(([catalog, mine]) => {
      if (cancelled) return
      setServices(catalog.status === "fulfilled" ? catalog.value : [])
      setCoupons(mine.status === "fulfilled" ? mine.value : [])
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [adminId])

  // Mejor cupón vigente por servicio.
  const couponByService = useMemo(() => {
    const map = new Map<number, ServiceCouponAssignment>()
    const now = Date.now()
    for (const row of coupons) {
      const expires = new Date(row.cuponDateLimit).getTime()
      if (Number.isFinite(expires) && expires <= now) continue
      const current = map.get(row.serviceId)
      if (!current || row.discount > current.discount) map.set(row.serviceId, row)
    }
    return map
  }, [coupons])

  if (loading) return <div className="mb-6 h-28 animate-pulse rounded-xl bg-muted" />
  if (services.length === 0) return null

  return (
    <section aria-labelledby="store-services-title" className="mb-6 space-y-3">
      <h2 id="store-services-title" className="flex items-center gap-2 text-lg font-semibold">
        <Wrench className="size-5 text-primary" aria-hidden="true" />
        Servicios de {storeName}
      </h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {services.map((service) => {
          const coupon = couponByService.get(service.id)
          return (
            <div key={service.id} className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-semibold">{service.nameOfService}</h3>
                <p className="shrink-0 font-bold">{formatCurrency(service.valueOfService)}</p>
              </div>
              {service.descriptionOfService && (
                <p className="line-clamp-3 text-sm text-muted-foreground">{service.descriptionOfService}</p>
              )}
              {coupon && (
                <p className="mt-auto inline-flex w-fit items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                  <BadgePercent className="size-3.5" aria-hidden="true" />
                  Tienes el cupón <span className="font-mono">{coupon.cuponCode}</span> (−{coupon.discount}%)
                </p>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
