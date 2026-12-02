"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Heart, Loader2, Package } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { formatCurrency } from "@/lib/format"
import { getImageUrl } from "@/lib/services/productService"
import { fetchMyFavorites, removeFavorite, type FavoritePage } from "@/lib/services/favoriteService"

const PAGE_SIZE = 12
const HEART_RED = "hsl(0, 70%, 55%)"

/** Pestaña "Favoritos" del portal: lista paginada desde GET /api/favorites/my. */
export function MyFavorites() {
  const [data, setData] = useState<FavoritePage | null>(null)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (target: number) => {
    setLoading(true)
    setError(null)
    try {
      setData(await fetchMyFavorites(target, PAGE_SIZE))
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar tus favoritos")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(page)
  }, [load, page])

  const handleRemove = async (productId: number) => {
    try {
      await removeFavorite(productId)
      // Si era el último de la página, volver a la anterior.
      if (data && data.content.length === 1 && page > 0) setPage(page - 1)
      else void load(page)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo quitar el favorito")
    }
  }

  return (
    <Card className="border border-border bg-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg text-foreground">
          <Heart className="size-5 text-primary" aria-hidden />
          Favoritos
        </CardTitle>
        <CardDescription>
          Los productos que marcaste con el corazón, guardados en tu cuenta.
          {data && data.totalElements > 0 ? ` (${data.totalElements})` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading && !data ? (
          <div className="flex justify-center py-8">
            <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Cargando" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <p role="alert" className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void load(page)}>Reintentar</Button>
          </div>
        ) : !data || data.content.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-muted">
              <Heart className="size-7 text-muted-foreground" aria-hidden />
            </div>
            <p className="text-sm text-muted-foreground">
              Aún no tienes favoritos. Toca el corazón de un producto en la tienda.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link href="/portal">Ir a la tienda</Link>
            </Button>
          </div>
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {data.content.map((fav) => {
                const unavailable = !fav.active || fav.stock <= 0
                return (
                  <li key={fav.productId} className="flex items-center gap-3 rounded-xl border border-border p-3">
                    <Link href={`/portal/producto/${fav.productId}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                        {fav.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={getImageUrl(fav.imageUrl, 160)} alt="" className="size-full object-cover" loading="lazy" />
                        ) : (
                          <Package className="size-6 text-muted-foreground" aria-hidden />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{fav.name}</p>
                        <p className="text-xs text-muted-foreground">{fav.category}</p>
                        <p className="text-sm font-semibold text-foreground">{formatCurrency(fav.price)}</p>
                        {unavailable && (
                          <p className="text-xs text-destructive">{fav.active ? "Agotado" : "Ya no está disponible"}</p>
                        )}
                      </div>
                    </Link>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar ${fav.name} de favoritos`}
                      onClick={() => void handleRemove(fav.productId)}
                    >
                      <Heart className="size-4" style={{ color: HEART_RED, fill: HEART_RED }} aria-hidden />
                    </Button>
                  </li>
                )
              })}
            </ul>
            {data.totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between">
                <Button variant="outline" size="sm" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>
                  Anterior
                </Button>
                <span className="text-xs text-muted-foreground">
                  Página {page + 1} de {data.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page + 1 >= data.totalPages || loading}
                  onClick={() => setPage(page + 1)}
                >
                  Siguiente
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
