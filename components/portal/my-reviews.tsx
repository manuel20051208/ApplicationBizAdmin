"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Loader2, Pencil, ShoppingBag, Star, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  deleteProductReview,
  fetchMyReviews,
  updateProductReview,
  type ProductReview,
} from "@/lib/services/reviewService"

const PAGE_SIZE = 10

function formatDate(value: string | null): string {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" })
}

function Stars({ stars, size = "size-4" }: { stars: number; size?: string }) {
  return (
    <div className="flex">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${size} ${star <= stars ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"}`}
        />
      ))}
    </div>
  )
}

export function MyReviews({ headingLevel = 1 }: { headingLevel?: 1 | 2 }) {
  const Heading = headingLevel === 2 ? "h2" : "h1"
  const [reviews, setReviews] = useState<ProductReview[]>([])
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [totalReviews, setTotalReviews] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [editing, setEditing] = useState<ProductReview | null>(null)
  const [editStars, setEditStars] = useState(0)
  const [editText, setEditText] = useState("")
  const [saving, setSaving] = useState(false)

  const [reviewToDelete, setReviewToDelete] = useState<ProductReview | null>(null)

  const load = useCallback(async (targetPage: number) => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchMyReviews(targetPage, PAGE_SIZE)
      setReviews(Array.isArray(data.content) ? data.content : [])
      setPage(data.number ?? targetPage)
      setTotalPages(data.totalPages || 1)
      setTotalReviews(data.totalElements ?? 0)
    } catch (err) {
      console.error("Error al cargar mis reseñas:", err)
      setError(err instanceof Error ? err.message : "No se pudieron cargar tus reseñas")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(0)
  }, [load])

  const openEdit = (review: ProductReview) => {
    setEditing(review)
    setEditStars(review.stars)
    setEditText(review.reviews)
  }

  const closeEdit = () => {
    if (saving) return
    setEditing(null)
    setEditStars(0)
    setEditText("")
  }

  const saveEdit = async () => {
    if (!editing || saving) return
    if (editStars < 1 || editStars > 5) {
      toast.error("Selecciona una calificación (1-5 estrellas)")
      return
    }
    const trimmed = editText.trim()
    if (trimmed.length < 3) {
      toast.error("Escribe un comentario")
      return
    }
    if (trimmed.length > 1000) {
      toast.error("El comentario no puede superar 1000 caracteres")
      return
    }

    setSaving(true)
    try {
      await updateProductReview(editing.id, { stars: editStars, reviews: trimmed })
      toast.success("Reseña actualizada")
      setEditing(null)
      setEditStars(0)
      setEditText("")
      await load(page)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo actualizar la reseña")
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!reviewToDelete || saving) return
    setSaving(true)
    try {
      await deleteProductReview(reviewToDelete.id)
      toast.success("Reseña eliminada")
      setReviewToDelete(null)
      const targetPage = reviews.length === 1 && page > 0 ? page - 1 : page
      await load(targetPage)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar la reseña")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading className="flex items-center gap-2 text-xl font-bold text-foreground">
            <Star className="size-5 text-amber-400" />
            Mis reseñas
          </Heading>
          <p className="mt-1 text-sm text-muted-foreground">
            Edita o elimina las reseñas que publicaste. Solo puedes reseñar productos que hayas comprado.
          </p>
        </div>
        {!loading && !error && (
          <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
            {totalReviews} {totalReviews === 1 ? "reseña" : "reseñas"}
          </span>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="h-40 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-destructive/40 p-8 text-center">
          <p className="text-sm font-medium text-destructive">No se pudieron cargar tus reseñas</p>
          <p className="mt-1 break-words text-xs text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void load(page)}>
            Reintentar
          </Button>
        </div>
      ) : reviews.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-border p-10 text-center">
          <Star className="mb-2 size-9 text-muted-foreground/40" />
          <p className="text-sm font-medium text-foreground">Todavía no has escrito reseñas</p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">
            Compra un producto y cuéntanos qué te pareció desde su página de detalle.
          </p>
          <Button asChild className="mt-4 gap-2">
            <Link href="/portal">
              <ShoppingBag className="size-4" />
              Ir a la tienda
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {reviews.map((review) => {
              const edited = Boolean(review.updatedAt) && review.updatedAt !== review.createdAt
              return (
                <Card key={review.id} className="border-border bg-card">
                  <CardContent className="flex h-full flex-col gap-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/portal/producto/${review.productId}`}
                        className="min-w-0 text-sm font-semibold text-foreground hover:text-primary hover:underline"
                      >
                        {review.productName || `Producto #${review.productId}`}
                      </Link>
                      <Stars stars={review.stars} />
                    </div>

                    <p className="flex-1 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                      {review.reviews}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-muted-foreground">
                        {formatDate(review.createdAt)}
                        {edited ? " · editada" : ""}
                      </span>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 gap-1.5 px-2 text-xs"
                          onClick={() => openEdit(review)}
                        >
                          <Pencil className="size-3.5" />
                          Editar
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 gap-1.5 px-2 text-xs text-destructive hover:text-destructive"
                          onClick={() => setReviewToDelete(review)}
                        >
                          <Trash2 className="size-3.5" />
                          Eliminar
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">
                Página {page + 1} de {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 0 || loading}
                  onClick={() => void load(page - 1)}
                >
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

      {/* Editar reseña */}
      <Dialog open={editing != null} onOpenChange={(open) => { if (!open) closeEdit() }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar reseña</DialogTitle>
            <DialogDescription>
              {editing?.productName || "Producto seleccionado"}. Los cambios se guardan al instante.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setEditStars(star)}
                  aria-label={`${star} estrella${star !== 1 ? "s" : ""}`}
                  disabled={saving}
                >
                  <Star
                    className={`size-7 ${star <= editStars ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"}`}
                  />
                </button>
              ))}
              {editStars > 0 && (
                <span className="ml-2 text-xs font-semibold text-foreground">{editStars}/5</span>
              )}
            </div>

            <Textarea
              value={editText}
              onChange={(event) => setEditText(event.target.value)}
              rows={5}
              maxLength={1000}
              disabled={saving}
              placeholder="Escribe tu comentario..."
              className="text-sm"
            />
            <p className="text-right text-[10px] text-muted-foreground">{editText.length}/1000</p>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={closeEdit} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={() => void saveEdit()} disabled={saving} className="gap-2">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Star className="size-4" />}
              Guardar cambios
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Eliminar reseña */}
      <AlertDialog
        open={reviewToDelete != null}
        onOpenChange={(open) => {
          if (!open && !saving) setReviewToDelete(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="size-5" />
              ¿Eliminar tu reseña?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {reviewToDelete?.productName || "Este producto"} dejará de tener tu comentario. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={saving}
              onClick={(event) => {
                event.preventDefault()
                void confirmDelete()
              }}
            >
              {saving ? "Eliminando..." : "Eliminar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
