"use client"

import { useCallback, useEffect, useState } from "react"
import { CalendarClock, Loader2, MapPin, MessageSquareText, Star } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatCurrency, toDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  acceptHire,
  cancelHire,
  completeHire,
  fetchIncomingHires,
  fetchMyHires,
  rejectHire,
  reviewHire,
  type Hire,
  type HireStatus,
} from "@/lib/services/hireService"

const PAGE_SIZE = 10

export type HiresTab = "enviadas" | "recibidas"

const STATUS: Record<HireStatus, { label: string; tone: string }> = {
  PENDING: { label: "Pendiente", tone: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  ACCEPTED: { label: "Aceptada", tone: "bg-primary/10 text-primary" },
  COMPLETED: { label: "Completada", tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  REJECTED: { label: "Rechazada", tone: "bg-destructive/10 text-destructive" },
  CANCELLED: { label: "Cancelada", tone: "bg-muted text-muted-foreground" },
}

const FILTERS: { value: HireStatus | "ALL"; label: string }[] = [
  { value: "ALL", label: "Todas" },
  { value: "PENDING", label: "Pendientes" },
  { value: "ACCEPTED", label: "Aceptadas" },
  { value: "COMPLETED", label: "Completadas" },
  { value: "REJECTED", label: "Rechazadas" },
  { value: "CANCELLED", label: "Canceladas" },
]

type ActionKind = "accept" | "reject" | "complete" | "cancel" | "review"

function formatDateTime(value: unknown, withTime = true): string {
  const date = toDate(value)
  if (!date) return ""
  return date.toLocaleString("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  })
}

function cancelledByLabel(hire: Hire, tab: HiresTab): string {
  const by = (hire.cancelledBy || "").toUpperCase()
  if (!by) return "Cancelada"
  const byClient = by.includes("CLIENT")
  const byMe = tab === "enviadas" ? byClient : !byClient
  return byMe ? "La cancelaste tú" : tab === "enviadas" ? "La canceló el profesional" : "La canceló el cliente"
}

/**
 * Contrataciones. Desde 2026-12-04 la tienda es solo para consumidores:
 * - `mode="client"` (portal): las que hice como cliente.
 * - `mode="professional"` (admin con módulo SERVICIOS): las que me llegaron.
 */
export function MyHires({ mode = "client" }: { mode?: "client" | "professional" }) {
  const tab: HiresTab = mode === "professional" ? "recibidas" : "enviadas"

  const [status, setStatus] = useState<HireStatus | "ALL">("ALL")
  const [hires, setHires] = useState<Hire[]>([])
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [action, setAction] = useState<{ kind: ActionKind; hire: Hire } | null>(null)
  const [note, setNote] = useState("")
  const [price, setPrice] = useState("")
  const [rating, setRating] = useState(0)
  const [saving, setSaving] = useState(false)

  const load = useCallback(
    async (targetPage: number) => {
      setLoading(true)
      setError(null)
      try {
        const filter = status === "ALL" ? undefined : status
        const data =
          tab === "recibidas"
            ? await fetchIncomingHires(filter, targetPage, PAGE_SIZE)
            : await fetchMyHires(filter, targetPage, PAGE_SIZE)
        setHires(Array.isArray(data.content) ? data.content : [])
        setPage(data.number ?? targetPage)
        setTotalPages(data.totalPages || 1)
      } catch (err) {
        setError(err instanceof Error ? err.message : "No se pudieron cargar las contrataciones")
      } finally {
        setLoading(false)
      }
    },
    [tab, status]
  )

  useEffect(() => {
    void load(0)
  }, [load])

  const openAction = (kind: ActionKind, hire: Hire) => {
    setAction({ kind, hire })
    setNote("")
    setPrice(hire.agreedPrice != null ? String(hire.agreedPrice) : "")
    setRating(0)
  }

  const closeAction = () => {
    if (!saving) setAction(null)
  }

  const submitAction = async () => {
    if (!action || saving) return
    const { kind, hire } = action
    const trimmed = note.trim()
    if (kind === "review" && (rating < 1 || rating > 5)) {
      toast.error("Elige de 1 a 5 estrellas")
      return
    }
    let agreedPrice: number | undefined
    if (kind === "accept" && price.trim()) {
      agreedPrice = Number(price.replace(/[^\d]/g, ""))
      if (!Number.isFinite(agreedPrice) || agreedPrice <= 0) {
        toast.error("Escribe un precio válido o déjalo vacío")
        return
      }
    }

    setSaving(true)
    try {
      if (kind === "accept") {
        await acceptHire(hire.id, { agreedPrice, note: trimmed || undefined })
        toast.success("Contratación aceptada. Le avisamos al cliente.")
      } else if (kind === "reject") {
        await rejectHire(hire.id, { note: trimmed || undefined })
        toast.success("Contratación rechazada")
      } else if (kind === "complete") {
        await completeHire(hire.id)
        toast.success("Trabajo marcado como completado")
      } else if (kind === "cancel") {
        await cancelHire(hire.id, { note: trimmed || undefined })
        toast.success("Contratación cancelada")
      } else {
        await reviewHire(hire.id, { rating, comment: trimmed || undefined })
        toast.success("¡Gracias por tu reseña!")
      }
      setAction(null)
      await load(page)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo completar la acción")
    } finally {
      setSaving(false)
    }
  }

  const dialogCopy: Record<ActionKind, { title: string; description: string; confirm: string }> = {
    accept: {
      title: "Aceptar contratación",
      description: "Puedes acordar un precio y dejarle una nota al cliente (opcional).",
      confirm: "Aceptar",
    },
    reject: {
      title: "Rechazar contratación",
      description: "Cuéntale al cliente por qué no puedes tomar el trabajo (opcional).",
      confirm: "Rechazar",
    },
    complete: {
      title: "¿Marcar el trabajo como completado?",
      description: "El cliente recibirá un aviso para calificar tu servicio.",
      confirm: "Marcar completado",
    },
    cancel: {
      title: "Cancelar contratación",
      description: "La otra persona recibirá un aviso. Puedes dejar el motivo (opcional).",
      confirm: "Cancelar contratación",
    },
    review: {
      title: "Calificar el servicio",
      description: "Tu reseña ayuda a otros clientes a elegir con confianza.",
      confirm: "Publicar reseña",
    },
  }

  const copy = action ? dialogCopy[action.kind] : null
  const destructive = action?.kind === "reject" || action?.kind === "cancel"

  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-bold text-foreground">{tab === "enviadas" ? "Mis contrataciones" : "Contrataciones recibidas"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {tab === "enviadas"
          ? "Los profesionales que contrataste y en qué va cada trabajo."
          : "Las solicitudes que te llegaron de clientes que quieren contratar tus servicios."}
      </p>

      <div className="mt-5 flex flex-wrap gap-2" aria-label="Filtrar por estado">
        {FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            aria-pressed={status === filter.value}
            onClick={() => setStatus(filter.value)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              status === filter.value
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:text-foreground"
            )}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {loading ? (
          <div className="space-y-4">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-32 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
        ) : error ? (
          <div>
            <p className="text-sm text-foreground">No se pudieron cargar las contrataciones.</p>
            <p className="mt-1 break-words text-xs text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => void load(page)}>
              Reintentar
            </Button>
          </div>
        ) : hires.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {status !== "ALL"
              ? "No hay contrataciones con este estado."
              : tab === "enviadas"
                ? "Todavía no has contratado a ningún profesional."
                : "Todavía no te han llegado solicitudes."}
          </p>
        ) : (
          <>
            <ul className="space-y-4">
              {hires.map((hire) => {
                const meta = STATUS[hire.status] ?? STATUS.PENDING
                const otherName =
                  tab === "enviadas"
                    ? hire.professionalName || "Profesional"
                    : hire.clientName || "Cliente"
                const scheduled = formatDateTime(hire.scheduledFor)
                const open = hire.status === "PENDING" || hire.status === "ACCEPTED"
                return (
                  <li key={hire.id} className="rounded-xl border border-border bg-card p-4">
                    <div className="flex items-start gap-3">
                      <Avatar className="size-10">
                        {tab === "enviadas" && hire.professionalPhoto ? (
                          <AvatarImage src={hire.professionalPhoto} alt="" referrerPolicy="no-referrer" />
                        ) : null}
                        <AvatarFallback className="bg-primary/15 text-xs font-bold uppercase text-primary">
                          {otherName.substring(0, 2)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-foreground">{otherName}</p>
                          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", meta.tone)}>
                            {hire.status === "CANCELLED" ? cancelledByLabel(hire, tab) : meta.label}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {hire.serviceTitle || "Servicio general"} · Solicitada el {formatDateTime(hire.createdAt, false)}
                        </p>
                      </div>
                    </div>

                    <p className="mt-3 whitespace-pre-wrap break-words text-sm text-foreground">{hire.description}</p>

                    <div className="mt-3 flex flex-col gap-1.5 text-xs text-muted-foreground sm:flex-row sm:flex-wrap sm:gap-x-5">
                      {scheduled && (
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarClock className="size-3.5" aria-hidden /> {scheduled}
                        </span>
                      )}
                      {hire.address && (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="size-3.5" aria-hidden /> {hire.address}
                        </span>
                      )}
                      {hire.discountPercent != null ? (
                        // Con cupón (V31): "Precio acordado $100 · Cupón X −10% · Total $90".
                        <span className="text-foreground">
                          {hire.agreedPrice != null && <>Precio acordado {formatCurrency(hire.agreedPrice)} · </>}
                          <span className="font-medium text-primary">
                            Cupón {hire.cuponCode} −{Number(hire.discountPercent)}%
                          </span>
                          {hire.finalPrice != null ? (
                            <span className="font-semibold"> · Total {formatCurrency(hire.finalPrice)}</span>
                          ) : (
                            <span className="text-muted-foreground"> · se aplica al fijar el precio</span>
                          )}
                        </span>
                      ) : (
                        hire.agreedPrice != null && (
                          <span className="font-medium text-foreground">
                            Precio acordado: {formatCurrency(hire.agreedPrice)}
                          </span>
                        )
                      )}
                    </div>

                    {hire.responseNote && (
                      <p className="mt-3 flex gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-foreground">
                        <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                        <span className="whitespace-pre-wrap break-words">{hire.responseNote}</span>
                      </p>
                    )}

                    {(open || (tab === "enviadas" && hire.status === "COMPLETED")) && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {tab === "recibidas" && hire.status === "PENDING" && (
                          <>
                            <Button size="sm" onClick={() => openAction("accept", hire)}>
                              Aceptar
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => openAction("reject", hire)}>
                              Rechazar
                            </Button>
                          </>
                        )}
                        {tab === "recibidas" && hire.status === "ACCEPTED" && (
                          <Button size="sm" onClick={() => openAction("complete", hire)}>
                            Marcar completado
                          </Button>
                        )}
                        {tab === "enviadas" && hire.status === "COMPLETED" && (
                          hire.reviewed ? (
                            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden /> Ya calificaste este servicio
                            </span>
                          ) : (
                            <Button size="sm" className="gap-1.5" onClick={() => openAction("review", hire)}>
                              <Star className="size-4" aria-hidden /> Calificar
                            </Button>
                          )
                        )}
                        {open && !(tab === "recibidas" && hire.status === "PENDING") && (
                          <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => openAction("cancel", hire)}>
                            Cancelar
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>

            {totalPages > 1 && (
              <div className="mt-8 flex items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">
                  Página {page + 1} de {totalPages}
                </span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 0 || loading} onClick={() => void load(page - 1)}>
                    Anterior
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page + 1 >= totalPages || loading}
                    onClick={() => void load(page + 1)}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <Dialog open={action != null} onOpenChange={(value) => { if (!value) closeAction() }}>
        <DialogContent>
          {copy && action && (
            <>
              <DialogHeader>
                <DialogTitle>{copy.title}</DialogTitle>
                <DialogDescription>{copy.description}</DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                {action.kind === "review" && (
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`${star} estrella${star !== 1 ? "s" : ""}`}
                        aria-pressed={rating === star}
                        disabled={saving}
                      >
                        <Star
                          className={`size-7 ${star <= rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"}`}
                        />
                      </button>
                    ))}
                    {rating > 0 && <span className="ml-2 text-xs font-semibold text-foreground">{rating}/5</span>}
                  </div>
                )}

                {action.kind === "accept" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="hire-price">Precio acordado (COP, opcional)</Label>
                    <Input
                      id="hire-price"
                      inputMode="numeric"
                      value={price}
                      onChange={(event) => setPrice(event.target.value)}
                      placeholder="Ej. 80000"
                      disabled={saving}
                    />
                    {action.hire.discountPercent != null && (
                      <p className="text-[11px] text-muted-foreground">
                        El cliente usó el cupón <span className="font-medium text-foreground">{action.hire.cuponCode}</span> (−
                        {Number(action.hire.discountPercent)}%).
                        {(() => {
                          const value = Number(price.replace(/[^\d]/g, ""))
                          return value > 0
                            ? ` Total para el cliente: ${formatCurrency(Math.round(value * (100 - Number(action.hire.discountPercent))) / 100)}.`
                            : " Escribe el precio sin descuento; el total se calcula solo."
                        })()}
                      </p>
                    )}
                  </div>
                )}

                {action.kind !== "complete" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="hire-note">
                      {action.kind === "review" ? "Comentario (opcional)" : "Nota (opcional)"}
                    </Label>
                    <Textarea
                      id="hire-note"
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      rows={4}
                      maxLength={1000}
                      disabled={saving}
                      className="text-sm"
                    />
                    <p className="text-right text-[10px] text-muted-foreground">{note.length}/1000</p>
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={closeAction} disabled={saving}>
                  Volver
                </Button>
                <Button
                  onClick={() => void submitAction()}
                  disabled={saving}
                  className={cn("gap-2", destructive && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}
                >
                  {saving && <Loader2 className="size-4 animate-spin" />}
                  {copy.confirm}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
