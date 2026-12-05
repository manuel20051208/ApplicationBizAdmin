"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  Briefcase,
  CalendarClock,
  Clock,
  MapPin,
  MessageSquareText,
  Phone,
  Star,
  UserX,
} from "lucide-react"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { formatCurrency, toDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { getProfilePhotoUrl } from "@/lib/services/adminService"
import {
  ProfessionalApiError,
  PRICE_UNIT_LABEL,
  TRUST_BADGE_LABEL,
  fetchProfessional,
  fetchProfessionalReviews,
  fetchProfessionalTrust,
  type ProfessionalProfile as ProfessionalProfileData,
  type ProfessionalReview,
  type Trust,
} from "@/lib/services/professionalService"
import { HireDialog } from "@/components/portal/hire-dialog"

const REVIEWS_PAGE_SIZE = 10

function rateLabel(rate: number | null | undefined): string {
  if (rate == null || !Number.isFinite(rate)) return "—"
  return `${Math.round(rate * 100)}%`
}

function responseLabel(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes)) return "—"
  const total = Math.max(1, Math.round(minutes))
  if (total < 60) return `${total} min`
  const hours = Math.floor(total / 60)
  const rest = total % 60
  return rest ? `${hours} h ${rest} min` : `${hours} h`
}

function formatReviewDate(value: unknown): string {
  const date = toDate(value)
  if (!date) return ""
  return date.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" })
}

function Stars({ value, className = "size-3.5" }: { value: number; className?: string }) {
  return (
    <div className="flex" aria-hidden>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={cn(className, star <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30")}
        />
      ))}
    </div>
  )
}

function ProfileSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Cargando el perfil del profesional">
      <div className="h-4 w-28 animate-pulse rounded bg-muted" />
      <div className="rounded-xl border border-border bg-card p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="size-20 shrink-0 animate-pulse rounded-full bg-muted sm:size-24" />
          <div className="flex-1 space-y-3">
            <div className="h-6 w-2/3 animate-pulse rounded bg-muted" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
            <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
            <div className="h-9 w-52 animate-pulse rounded bg-muted" />
          </div>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <div className="h-40 animate-pulse rounded-xl bg-muted" />
          <div className="h-52 animate-pulse rounded-xl bg-muted" />
          <div className="h-64 animate-pulse rounded-xl bg-muted" />
        </div>
        <div className="space-y-4">
          <div className="h-64 animate-pulse rounded-xl bg-muted" />
          <div className="h-40 animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    </div>
  )
}

/** Ficha pública del profesional: encabezado, confianza, servicios y reseñas. */
export function ProfessionalProfile({ profileId }: { profileId: number }) {
  const router = useRouter()

  const [profile, setProfile] = useState<ProfessionalProfileData | null>(null)
  const [trust, setTrust] = useState<Trust | null>(null)
  const [reviews, setReviews] = useState<ProfessionalReview[]>([])
  const [reviewsPage, setReviewsPage] = useState(0)
  const [reviewsTotalPages, setReviewsTotalPages] = useState(0)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)

  const [reviewsLoading, setReviewsLoading] = useState(false)
  const [reviewsError, setReviewsError] = useState<string | null>(null)

  const [hireOpen, setHireOpen] = useState(false)
  const [hireServiceId, setHireServiceId] = useState<number | null>(null)

  const load = useCallback(async () => {
    if (!Number.isSafeInteger(profileId) || profileId <= 0) {
      setLoading(false)
      setNotFound(true)
      return
    }
    setLoading(true)
    setError(null)
    setNotFound(false)
    try {
      const [data, trustData, reviewPage] = await Promise.all([
        fetchProfessional(profileId),
        fetchProfessionalTrust(profileId),
        fetchProfessionalReviews(profileId, 0, REVIEWS_PAGE_SIZE),
      ])
      setProfile(data)
      setTrust(trustData)
      setReviews(Array.isArray(reviewPage.content) ? reviewPage.content : [])
      setReviewsPage(reviewPage.number ?? 0)
      setReviewsTotalPages(reviewPage.totalPages ?? 0)
      setReviewsError(null)
    } catch (err) {
      if (err instanceof ProfessionalApiError && err.status === 404) {
        setNotFound(true)
      } else {
        setError(err instanceof Error ? err.message : "No se pudo cargar el profesional")
      }
    } finally {
      setLoading(false)
    }
  }, [profileId])

  useEffect(() => {
    void load()
  }, [load])

  const loadReviews = useCallback(
    async (page: number) => {
      setReviewsLoading(true)
      setReviewsError(null)
      try {
        const data = await fetchProfessionalReviews(profileId, page, REVIEWS_PAGE_SIZE)
        setReviews(Array.isArray(data.content) ? data.content : [])
        setReviewsPage(data.number ?? page)
        setReviewsTotalPages(data.totalPages ?? 0)
      } catch (err) {
        setReviewsError(err instanceof Error ? err.message : "No se pudieron cargar las reseñas")
      } finally {
        setReviewsLoading(false)
      }
    },
    [profileId]
  )

  const openHire = (serviceId: number | null = null) => {
    setHireServiceId(serviceId)
    setHireOpen(true)
  }

  if (loading) return <ProfileSkeleton />

  if (notFound) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="flex size-20 items-center justify-center rounded-2xl bg-muted">
          <UserX className="size-10 text-muted-foreground/50" aria-hidden />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-foreground">Este profesional ya no está disponible</h1>
        <p className="mt-1 text-sm text-muted-foreground">Es posible que haya desactivado su perfil.</p>
        <Button className="mt-6 gap-2" onClick={() => router.push("/portal")}>
          <ArrowLeft className="size-4" aria-hidden />
          Volver al portal
        </Button>
      </div>
    )
  }

  if (error || !profile) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="flex size-20 items-center justify-center rounded-2xl bg-muted">
          <UserX className="size-10 text-muted-foreground/50" aria-hidden />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-foreground">No se pudo cargar el profesional</h1>
        {error && <p className="mt-1 max-w-md break-words text-xs text-muted-foreground">{error}</p>}
        <Button className="mt-6" variant="outline" onClick={() => void load()}>
          Reintentar
        </Button>
      </div>
    )
  }

  const distributionMax = trust
    ? Math.max(1, ...[1, 2, 3, 4, 5].map((star) => trust.ratingDistribution?.[String(star)] ?? 0))
    : 1
  const ratingAverage = trust?.ratingAverage ?? null
  const ratingCount = trust?.ratingCount ?? 0
  const trustScore = Math.min(100, Math.max(0, trust?.trustScore ?? 0))
  const initials = profile.displayName.trim().slice(0, 2).toUpperCase()

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => router.push("/portal")}
        className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Volver al portal
      </button>

      {/* Encabezado */}
      <section aria-labelledby="professional-name" className="rounded-xl border border-border bg-card p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <Avatar className="size-20 shrink-0 sm:size-24">
            {profile.photo ? (
              <AvatarImage src={getProfilePhotoUrl(profile.photo)} alt="" referrerPolicy="no-referrer" />
            ) : null}
            <AvatarFallback className="bg-primary/15 text-2xl font-bold uppercase text-primary">
              {initials || "?"}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 id="professional-name" className="text-2xl font-bold text-foreground">
                {profile.displayName}
              </h1>
              <Badge variant={profile.available ? "default" : "secondary"}>
                {profile.available ? "Disponible" : "No disponible"}
              </Badge>
            </div>

            <p className="mt-1 text-sm text-pretty text-muted-foreground">{profile.headline}</p>

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{profile.category}</span>
              {profile.yearsExperience != null && (
                <span>
                  {profile.yearsExperience} {profile.yearsExperience === 1 ? "año" : "años"} de experiencia
                </span>
              )}
              {ratingAverage != null && ratingCount > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <Stars value={ratingAverage} />
                  <span className="font-semibold text-foreground">{ratingAverage.toFixed(1)}</span>
                  <span>({ratingCount} {ratingCount === 1 ? "reseña" : "reseñas"})</span>
                </span>
              )}
            </div>

            <div className="mt-3 flex flex-col gap-1 text-xs text-muted-foreground">
              <span className="text-sm font-semibold text-foreground">
                {profile.hourlyRate != null
                  ? `${formatCurrency(profile.hourlyRate)} por hora`
                  : "Tarifa por hora no publicada"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0" aria-hidden />
                {profile.address || "Sin dirección publicada"}
                <span className="text-foreground/60">· atiende en {profile.serviceRadiusKm} km a la redonda</span>
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {profile.phone && (
                <Button asChild variant="outline" className="gap-1.5">
                  <a href={`tel:${profile.phone}`}>
                    <Phone className="size-4" aria-hidden />
                    Llamar
                  </a>
                </Button>
              )}
              <Button className="gap-1.5" onClick={() => openHire()}>
                <Briefcase className="size-4" aria-hidden />
                Contratar
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="space-y-4">
          {/* Bio y habilidades */}
          {(profile.bio || profile.skills.length > 0) && (
            <section aria-labelledby="professional-about" className="rounded-xl border border-border bg-card p-4">
              <h2 id="professional-about" className="text-base font-semibold text-foreground">
                Sobre {profile.displayName.split(" ")[0]}
              </h2>
              {profile.bio && (
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
                  {profile.bio}
                </p>
              )}
              {profile.skills.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {profile.skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Servicios */}
          <section aria-labelledby="professional-services" className="rounded-xl border border-border bg-card p-4">
            <h2 id="professional-services" className="text-base font-semibold text-foreground">
              Servicios
            </h2>
            {profile.services.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Todavía no ha publicado servicios.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {profile.services.map((service) => (
                  <li key={service.id} className="rounded-lg border border-border p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-foreground">{service.title}</p>
                        {service.description && (
                          <p className="mt-1 text-xs text-pretty text-muted-foreground">{service.description}</p>
                        )}
                        {service.priceFrom != null && (
                          <p className="mt-2 text-sm font-medium text-foreground">
                            desde {formatCurrency(service.priceFrom)}
                            {service.priceUnit ? (
                              <span className="font-normal text-muted-foreground"> {PRICE_UNIT_LABEL[service.priceUnit]}</span>
                            ) : null}
                          </p>
                        )}
                      </div>
                      <Button size="sm" variant="outline" onClick={() => openHire(service.id)}>
                        Contratar este servicio
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Reseñas */}
          <section aria-labelledby="professional-reviews" className="rounded-xl border border-border bg-card p-4">
            <h2 id="professional-reviews" className="text-base font-semibold text-foreground">
              Reseñas
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Solo de trabajos completados en la app.
            </p>

            <div className="mt-4">
              {reviewsLoading ? (
                <div className="space-y-5">
                  {[0, 1, 2].map((item) => (
                    <div key={item} className="space-y-2">
                      <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                      <div className="h-3 w-24 animate-pulse rounded bg-muted" />
                      <div className="h-4 w-full animate-pulse rounded bg-muted" />
                    </div>
                  ))}
                </div>
              ) : reviewsError ? (
                <div>
                  <p className="text-sm text-foreground">No se pudieron cargar las reseñas.</p>
                  <p className="mt-1 break-words text-xs text-muted-foreground">{reviewsError}</p>
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => void loadReviews(reviewsPage)}>
                    Reintentar
                  </Button>
                </div>
              ) : reviews.length === 0 ? (
                <p className="text-sm text-muted-foreground">Este profesional aún no tiene reseñas.</p>
              ) : (
                <>
                  <ul className="space-y-6">
                    {reviews.map((review) => (
                      <li key={review.id}>
                        <div className="flex items-start gap-3">
                          <Avatar className="size-8">
                            {review.clientPhoto ? (
                              <AvatarImage src={getProfilePhotoUrl(review.clientPhoto)} alt="" referrerPolicy="no-referrer" />
                            ) : null}
                            <AvatarFallback className="bg-muted text-[10px] font-semibold uppercase text-muted-foreground">
                              {(review.clientName || "Cliente").slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                              <p className="text-sm font-semibold text-foreground">
                                {review.clientName || "Cliente"}
                              </p>
                              <span className="text-xs text-muted-foreground">{formatReviewDate(review.createdAt)}</span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              <Stars value={review.rating} />
                              {review.serviceTitle && (
                                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                  <MessageSquareText className="size-3" aria-hidden />
                                  {review.serviceTitle}
                                </span>
                              )}
                            </div>
                            {review.comment && (
                              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                                {review.comment}
                              </p>
                            )}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {reviewsTotalPages > 1 && (
                    <div className="mt-6 flex items-center justify-between gap-3">
                      <span className="text-xs text-muted-foreground">
                        Página {reviewsPage + 1} de {reviewsTotalPages}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={reviewsPage <= 0 || reviewsLoading}
                          onClick={() => void loadReviews(reviewsPage - 1)}
                        >
                          Anterior
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={reviewsPage + 1 >= reviewsTotalPages || reviewsLoading}
                          onClick={() => void loadReviews(reviewsPage + 1)}
                        >
                          Siguiente
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        </div>

        {/* Confianza */}
        <aside className="space-y-4 lg:sticky lg:top-20">
          <section aria-labelledby="professional-trust" className="rounded-xl border border-border bg-card p-4">
            <h2 id="professional-trust" className="text-base font-semibold text-foreground">
              Confianza
            </h2>

            <div className="mt-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Puntaje de confianza</span>
                <span className="text-sm font-bold text-foreground tabular-nums">{trustScore}/100</span>
              </div>
              <div
                role="progressbar"
                aria-label="Puntaje de confianza"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={trustScore}
                className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"
              >
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${trustScore}%` }} />
              </div>
            </div>

            <Separator className="my-4" />

            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold text-foreground tabular-nums">
                {ratingAverage != null ? ratingAverage.toFixed(1) : "—"}
              </span>
              <div>
                <Stars value={ratingAverage ?? 0} className="size-4" />
                <p className="text-[11px] text-muted-foreground">
                  {ratingCount} {ratingCount === 1 ? "reseña" : "reseñas"}
                </p>
              </div>
            </div>

            <div className="mt-3 space-y-1.5">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = trust?.ratingDistribution?.[String(star)] ?? 0
                return (
                  <div key={star} className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span className="w-3 shrink-0 text-right tabular-nums">{star}</span>
                    <Star className="size-3 shrink-0 fill-amber-400 text-amber-400" aria-hidden />
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-amber-400"
                        style={{ width: `${(count / distributionMax) * 100}%` }}
                      />
                    </div>
                    <span className="w-6 shrink-0 text-right tabular-nums">{count}</span>
                  </div>
                )
              })}
            </div>

            <Separator className="my-4" />

            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="flex items-center gap-1 text-muted-foreground">
                  <Briefcase className="size-3.5" aria-hidden />
                  Trabajos
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                  {trust?.completedJobs ?? 0}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-muted-foreground">
                  <Clock className="size-3.5" aria-hidden />
                  Respuesta
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                  {responseLabel(trust?.medianResponseMinutes)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Aceptación</dt>
                <dd className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                  {rateLabel(trust?.acceptanceRate)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Finalización</dt>
                <dd className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                  {rateLabel(trust?.completionRate)}
                </dd>
              </div>
            </dl>

            {trust && trust.badges.length > 0 && (
              <>
                <Separator className="my-4" />
                <div className="flex flex-wrap gap-1.5">
                  {trust.badges.map((badge) => (
                    <Badge key={badge} variant="secondary" className="font-normal">
                      {TRUST_BADGE_LABEL[badge]}
                    </Badge>
                  ))}
                </div>
              </>
            )}

            {trust?.memberSince && (
              <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <CalendarClock className="size-3.5" aria-hidden />
                En la app desde {formatReviewDate(trust.memberSince)}
              </p>
            )}
          </section>

          <section aria-labelledby="professional-hire-cta" className="rounded-xl border border-border bg-card p-4">
            <h2 id="professional-hire-cta" className="text-sm font-semibold text-foreground">
              ¿Necesitas ayuda?
            </h2>
            <p className="mt-1 text-xs text-pretty text-muted-foreground">
              Cuéntale qué necesitas y coordina el trabajo por la app.
            </p>
            <Button className="mt-3 w-full gap-1.5" onClick={() => openHire()}>
              <Briefcase className="size-4" aria-hidden />
              Contratar
            </Button>
          </section>
        </aside>
      </div>

      <HireDialog
        open={hireOpen}
        onOpenChange={setHireOpen}
        profileId={profile.id}
        professionalName={profile.displayName}
        services={profile.services}
        initialServiceId={hireServiceId}
        ownerId={profile.adminId}
      />
    </div>
  )
}
