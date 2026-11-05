"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Image from "next/image"
import { useRouter, useParams } from "next/navigation"
import {
  ArrowLeft, FileText, Heart, ImageIcon, Loader2, Minus, Pencil, Plus,
  ShoppingCart, Sparkles, Star, Store, TrendingDown, Truck, Trash2,
  CheckCircle2,
} from "lucide-react"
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
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel"
import { fetchActiveProductsWithImages, fetchProducts, fetchProductById, fetchProductsByCategory, fetchProductImages, getImageUrl, type Product, type ProductImage } from "@/lib/services/productService"
import { fetchStoreDescription, getProfilePhotoUrl, type StoreDescription } from "@/lib/services/adminService"
import {
  getPortalFavorites,
  savePortalFavorites,
  type CartItem,
} from "@/lib/portal-store"
import { useCart } from "@/lib/cart-store"
import { ImageZoom } from "@/components/portal/image-zoom"
import { OfferCountdown } from "@/components/portal/offer-countdown"
import {
  getOfferForProduct,
  getOfferDeadline,
  getBuyersCount,
  getAvatarForProduct,
} from "@/lib/social-proof"
import {
  createProductReview,
  deleteProductReview,
  fetchMyReviews,
  fetchProductReviewSummary,
  fetchProductReviews,
  updateProductReview,
  type ProductReview,
  type ProductReviewSummary,
} from "@/lib/services/reviewService"
import { getStoredUser } from "@/lib/services/authService"
import { formatCurrency } from "@/lib/format"

interface ProductWithImages extends Product {
  loadedImages: ProductImage[]
}

/** Tamaño de página del listado de reseñas en el detalle. */
const REVIEWS_PAGE_SIZE = 5

export default function ProductoPage() {
  const router = useRouter()
  const params = useParams<{ id: string }>()
  const productId = Number(params?.id)

  const [product, setProduct] = useState<ProductWithImages | null>(null)
  const [catalog, setCatalog] = useState<ProductWithImages[]>([])
  const [loading, setLoading] = useState(true)
  const [favorites, setFavorites] = useState<number[]>([])
  const { cart, setCart } = useCart()
  const [qty, setQty] = useState(1)
  const [detailCarouselApi, setDetailCarouselApi] = useState<CarouselApi | null>(null)
  const [storeInfo, setStoreInfo] = useState<StoreDescription | null>(null)

  // Reseñas reales del backend (/api/product-reviews)
  const [reviews, setReviews] = useState<ProductReview[]>([])
  const [reviewSummary, setReviewSummary] = useState<ProductReviewSummary | null>(null)
  const [reviewPage, setReviewPage] = useState(0)
  const [reviewTotalPages, setReviewTotalPages] = useState(0)
  const [reviewsLoading, setReviewsLoading] = useState(true)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [myReview, setMyReview] = useState<ProductReview | null>(null)
  const [reviewSaving, setReviewSaving] = useState(false)
  const [clientId, setClientId] = useState<number | null>(null)
  const [canReview, setCanReview] = useState(false)

  const isFav = favorites.includes(productId)
  const cartQty = cart.find((i) => i.productId === productId)?.quantity ?? 0
  const offer = product ? (getOfferForProduct(product.id, product.price) ?? null) : null
  const buyers = product ? getBuyersCount(product.id) : 0
  const avgRating = reviewSummary?.averageStars ?? 0
  const totalReviews = reviewSummary?.totalReviews ?? reviews.length

  // Relacionados: consulta aparte y ligera (solo esa categoría). No bloquea el detalle.
  const loadSimilarProducts = useCallback(async (category?: string) => {
    if (!category) return
    try {
      const data = await fetchProductsByCategory(category)
      if (!Array.isArray(data)) return

      const list = data.map((p) => ({
        ...p,
        loadedImages: p.images || [],
      }))
      setCatalog(list)

      // Algunos endpoints de categoría no incluyen imágenes; se piden solo
      // para los 4 relacionados que se van a mostrar.
      const missing = list.filter((p) => p.loadedImages.length === 0).slice(0, 4)
      if (missing.length === 0) return

      const loaded = await Promise.all(
        missing.map(async (p) => {
          try {
            return { id: p.id, images: await fetchProductImages(p.id) }
          } catch {
            return { id: p.id, images: [] as ProductImage[] }
          }
        })
      )
      setCatalog((prev) =>
        prev.map((p) => {
          const match = loaded.find((r) => r.id === p.id)
          return match ? { ...p, loadedImages: match.images } : p
        })
      )
    } catch {
      // Los relacionados son opcionales: nunca bloquean el producto.
    }
  }, [])

  const loadProduct = useCallback(async () => {
    try {
      // 1) Consultar solo el producto pedido (una fila) en vez de bajar el
      // catálogo completo antes de pintar el detalle.
      let found: Product | null = null
      try {
        const byId = await fetchProductById(productId)
        found = Array.isArray(byId)
          ? byId.find((p) => p.id === productId) ?? byId[0] ?? null
          : null
      } catch {
        found = null
      }

      // Respaldo: si el endpoint puntual no responde, usar el listado.
      if (!found) {
        let data: Product[] | null = null
        try {
          data = await fetchProducts(100)
        } catch {
          data = null
        }
        if (!Array.isArray(data) || data.length === 0) {
          data = await fetchActiveProductsWithImages()
        }
        found = data?.find((p) => p.id === productId) ?? null
      }

      if (!found) {
        setProduct(null)
        return
      }

      let loadedImages: ProductImage[] = found.images || []
      if (loadedImages.length === 0) {
        try {
          loadedImages = await fetchProductImages(productId)
        } catch {
          loadedImages = []
        }
      }
      setProduct({ ...found, loadedImages })
      setLoading(false)

      // 2) Lo secundario se carga después: relacionados y datos de la tienda.
      void loadSimilarProducts(found.category)
      const adminId = found.userAdminId
      if (adminId) {
        fetchStoreDescription(adminId).then(setStoreInfo).catch(() => setStoreInfo(null))
      }
    } catch (err) {
      console.error("Error al cargar producto:", err)
    } finally {
      setLoading(false)
    }
  }, [productId, loadSimilarProducts])

  // Listado paginado de reseñas del producto.
  const loadReviews = useCallback(
    async (page: number) => {
      if (!Number.isFinite(productId)) return
      setReviewsLoading(true)
      setReviewError(null)
      try {
        const pageData = await fetchProductReviews(productId, page, REVIEWS_PAGE_SIZE)
        setReviews(Array.isArray(pageData.content) ? pageData.content : [])
        setReviewPage(pageData.number ?? page)
        setReviewTotalPages(pageData.totalPages ?? 0)
      } catch (err) {
        console.error("Error al cargar reseñas:", err)
        setReviewError(
          err instanceof Error ? err.message : "No se pudieron cargar las reseñas"
        )
      } finally {
        setReviewsLoading(false)
      }
    },
    [productId]
  )

  // Promedio y total de reseñas (se refresca al crear/editar/borrar).
  const loadSummary = useCallback(async () => {
    if (!Number.isFinite(productId)) return
    try {
      setReviewSummary(await fetchProductReviewSummary(productId))
    } catch {
      // El listado sigue siendo útil aunque falle el resumen.
    }
  }, [productId])

  // Reseña del cliente autenticado para este producto (para editar/borrar sin duplicar).
  const loadMyReview = useCallback(async () => {
    try {
      const mine = await fetchMyReviews(0, 50)
      const list = Array.isArray(mine.content) ? mine.content : []
      setMyReview(list.find((review) => review.productId === productId) ?? null)
    } catch {
      // Sin sesión CLIENT (por ejemplo, una cuenta admin) no aplica.
      setMyReview(null)
    }
  }, [productId])

  useEffect(() => {
    if (Number.isFinite(productId)) loadProduct()
  }, [loadProduct, productId])

  useEffect(() => {
    if (product) {
      setFavorites(getPortalFavorites())
    }
  }, [product])

  useEffect(() => {
    if (!Number.isFinite(productId)) return
    const customer = getStoredUser("customer")
    setClientId(customer?.id ?? null)
    setCanReview(Boolean(customer?.token))
    setReviewPage(0)
    void loadReviews(0)
    void loadSummary()
    void loadMyReview()
  }, [productId, loadReviews, loadSummary, loadMyReview])

  // Embla reInit al cargar el carrusel
  useEffect(() => {
    if (!product || !detailCarouselApi) return
    const id = requestAnimationFrame(() => detailCarouselApi.reInit())
    return () => cancelAnimationFrame(id)
  }, [product?.id, detailCarouselApi])

  const similarProducts = useMemo<ProductWithImages[]>(() => {
    if (!product) return []
    return catalog
      .filter((p) => p.id !== product.id && p.category === product.category)
      .slice(0, 4)
  }, [product, catalog])

  const toggleFavorite = (id: number) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id]
      savePortalFavorites(next)
      return next
    })
  }

  const addToCart = () => {
    if (!product || product.stock <= 0) return
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id)
      let next: CartItem[]
      if (existing) {
        const sum = Math.min(product.stock, existing.quantity + qty)
        next = prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: sum } : i
        )
      } else {
        next = [...prev, { productId: product.id, quantity: Math.min(product.stock, qty) }]
      }
      return next
    })
    toast.success("Agregado al carrito", { description: `${product.name} × ${qty}` })
  }

  const handleCreateReview = async (rating: number, text: string): Promise<boolean> => {
    if (reviewSaving) return false
    setReviewSaving(true)
    try {
      await createProductReview({ productId, stars: rating, reviews: text })
      toast.success("Gracias por tu reseña")
      setReviewPage(0)
      await Promise.all([loadReviews(0), loadSummary(), loadMyReview()])
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo publicar la reseña")
      return false
    } finally {
      setReviewSaving(false)
    }
  }

  const handleUpdateReview = async (
    reviewId: number,
    rating: number,
    text: string
  ): Promise<boolean> => {
    if (reviewSaving) return false
    setReviewSaving(true)
    try {
      await updateProductReview(reviewId, { stars: rating, reviews: text })
      toast.success("Reseña actualizada")
      await Promise.all([loadReviews(reviewPage), loadSummary(), loadMyReview()])
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo actualizar la reseña")
      return false
    } finally {
      setReviewSaving(false)
    }
  }

  const handleDeleteReview = async (reviewId: number): Promise<boolean> => {
    if (reviewSaving) return false
    setReviewSaving(true)
    try {
      await deleteProductReview(reviewId)
      toast.success("Reseña eliminada")
      const targetPage = reviews.length === 1 && reviewPage > 0 ? reviewPage - 1 : reviewPage
      setReviewPage(targetPage)
      await Promise.all([loadReviews(targetPage), loadSummary(), loadMyReview()])
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar la reseña")
      return false
    } finally {
      setReviewSaving(false)
    }
  }

  if (loading) return <DetailSkeleton />

  if (!product) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <PackageEmpty />
        <h2 className="mt-4 text-lg font-semibold text-foreground">Producto no encontrado</h2>
        <p className="mt-1 text-sm text-muted-foreground">Es posible que ya no esté disponible.</p>
        <Button className="mt-6 gap-2" onClick={() => router.push("/portal")}>
          <ArrowLeft className="size-4" />
          Volver a la tienda
        </Button>
      </div>
    )
  }

  const inStock = product.stock > 0
  const sortedImages = [...product.loadedImages].sort((a, b) => a.displayOrder - b.displayOrder)

  return (
    <div className="space-y-6">
      {/* Volver */}
      <button
        onClick={() => router.push("/portal")}
        className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Volver a la tienda
      </button>

      {/* Detalle principal */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(20rem,46%)_minmax(0,1fr)]">
        {/* Imágenes */}
        <Card className="border border-border bg-card overflow-hidden">
          <CardContent className="flex min-h-[min(60vw,26rem)] flex-col gap-3 bg-muted/40 p-3 sm:p-4">
            <div className="relative flex min-h-[min(52vw,22rem)] flex-1 items-center justify-center overflow-hidden rounded-xl bg-muted">
              {sortedImages.length > 0 ? (
                <Carousel
                  key={`detail-${product.id}`}
                  setApi={(api) => setDetailCarouselApi(api ?? null)}
                  className="h-full w-full"
                  opts={{ loop: sortedImages.length > 1 }}
                >
                  <CarouselContent className="h-full">
                    {sortedImages.map((img, idx) => (
                      <CarouselItem key={img.id} className="relative h-[min(52vw,22rem)] w-full basis-full">
                        {img?.url || img?.filePath ? (
                          <ImageZoom
                            src={getImageUrl(img, 1200)}
                            alt={`${product.name} - ${img.displayOrder}`}
                            sizes="(max-width: 1024px) 96vw, 46vw"
                            priority={idx === 0}
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center">
                            <ImageIcon className="size-14 text-muted-foreground/40" />
                          </div>
                        )}
                      </CarouselItem>
                    ))}
                  </CarouselContent>
                  {sortedImages.length > 1 && (
                    <>
                      <CarouselPrevious className="left-2 top-1/2 z-20 size-9 border-border bg-background/95 shadow-md hover:bg-background disabled:opacity-40" />
                      <CarouselNext className="right-2 top-1/2 z-20 size-9 border-border bg-background/95 shadow-md hover:bg-background disabled:opacity-40" />
                    </>
                  )}
                </Carousel>
              ) : (
                <div className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
                  <ImageIcon className="size-16 opacity-50" />
                  <span className="text-xs">Sin imagen disponible</span>
                </div>
              )}

              {/* Badge oferta */}
              {offer && (
                <div className="absolute left-3 top-3 z-20 rounded-lg bg-destructive px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-destructive-foreground shadow-sm">
                  <span className="inline-flex items-center gap-1">
                    <TrendingDown className="size-3" />
                    -{offer.discountPct}%
                  </span>
                </div>
              )}
            </div>

            {/* Miniaturas */}
            {sortedImages.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                {sortedImages.slice(0, 5).map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => detailCarouselApi?.scrollTo(idx, true)}
                    className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 border-border transition-colors hover:border-primary/60"
                  >
                    {img?.url || img?.filePath ? (
                      <Image
                        src={getImageUrl(img, 160)}
                        alt={`${product.name} ${idx + 1}`}
                        fill
                        className="object-cover"
                        sizes="56px"
                      />
                    ) : null}
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Info */}
        <div className="flex flex-col gap-4">
          <div>
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-primary">
              {product.category}
            </span>
            <div className="flex items-start justify-between gap-3">
              <h1 className="text-2xl font-bold leading-snug text-foreground">{product.name}</h1>
              <button
                type="button"
                onClick={() => toggleFavorite(product.id)}
                aria-label="Agregar a favoritos"
                className={`flex size-9 shrink-0 items-center justify-center rounded-full transition-all ${isFav ? "bg-destructive/20" : "bg-muted/80"}`}
              >
                <Heart
                  className={`size-4.5 ${isFav ? "" : "text-muted-foreground"}`}
                  style={{
                    color: isFav ? "var(--foreground)" : undefined,
                    fill: isFav ? "var(--foreground)" : "none",
                  }}
                />
              </button>
            </div>

            {/* Rating */}
            {avgRating > 0 && (
              <div className="mt-1.5 flex items-center gap-2">
                <div className="flex">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`size-3.5 ${star <= Math.round(avgRating) ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"}`}
                    />
                  ))}
                </div>
                <span className="text-xs font-semibold text-foreground">{avgRating.toFixed(1)}</span>
                <span className="text-xs text-muted-foreground">
                  ({totalReviews} {totalReviews === 1 ? "reseña" : "reseñas"})
                </span>
              </div>
            )}

            {/* Precio */}
            <div className="mt-2 flex items-end gap-2">
              <p className="text-3xl font-bold text-foreground">{formatCurrency(product.price)}</p>
              {offer && (
                <span className="text-sm font-medium text-muted-foreground line-through">
                  {formatCurrency(offer.originalPrice)}
                </span>
              )}
            </div>

            {/* Oferta + countdown */}
            {offer && (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-3 py-1 text-xs font-semibold text-destructive">
                <TrendingDown className="size-3.5" />
                Oferta -{offer.discountPct}% · Termina en{" "}
                <OfferCountdown deadline={getOfferDeadline()} />
              </div>
            )}

            {/* Stock */}
            <div className="mt-2 flex items-center gap-1.5">
              {inStock ? (
                <>
                  <CheckCircle2 className="size-4 text-green-500" />
                  <span className="text-sm font-medium text-primary">
                    En stock ({product.stock} disponibles)
                  </span>
                </>
              ) : (
                <span className="text-sm font-medium text-destructive">Sin stock</span>
              )}
            </div>

            {/* Social proof */}
            {buyers > 0 && (
              <div className="mt-2 flex items-center gap-2">
                <div className="flex -space-x-1.5">
                  {[0, 1, 2].map((i) => {
                    const avatar = getAvatarForProduct(product.id, i)
                    return (
                      <div
                        key={i}
                        className={`flex size-5 items-center justify-center rounded-full border-2 border-background ${avatar.bg}`}
                      >
                        <span className={`text-[7px] font-bold ${avatar.text}`}>
                          {avatar.initials}
                        </span>
                      </div>
                    )
                  })}
                </div>
                <span className="text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">{buyers}</span> personas compraron esto
                </span>
              </div>
            )}
          </div>

          {/* Descripción */}
          {product.description?.trim() ? (
            <div>
              <h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <FileText className="size-4 shrink-0 text-primary" />
                Descripción
              </h3>
              <p className="whitespace-pre-wrap rounded-xl border border-border bg-muted/20 p-3 text-sm leading-relaxed text-muted-foreground">
                {product.description}
              </p>
            </div>
          ) : null}

          {/* Proveedor */}
          <div className="flex items-center gap-3 rounded-xl border border-border bg-secondary/30 p-3 text-xs text-muted-foreground">
            {storeInfo?.photo ? (
              <div className="relative size-10 shrink-0 overflow-hidden rounded-full border border-border">
                <Image
                  src={getProfilePhotoUrl(storeInfo.photo)}
                  alt={storeInfo.businessName}
                  fill
                  className="object-cover"
                />
              </div>
            ) : (
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Store className="size-5" />
              </div>
            )}
            <div className="flex min-w-0 flex-col justify-center">
              <span className="truncate font-semibold text-foreground">
                {storeInfo?.businessName || "Distribuidor Autorizado"}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px]">
                <span className="size-1.5 rounded-full bg-green-500" />
                Vendedor verificado
              </span>
            </div>
          </div>

          {/* Acciones */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/20 p-3">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-9"
                disabled={qty <= 1}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
              >
                <Minus className="size-4" />
              </Button>
              <span className="min-w-[2rem] text-center text-lg font-bold text-foreground">{qty}</span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-9"
                disabled={!inStock || qty >= product.stock}
                onClick={() => setQty((q) => Math.min(product.stock, q + 1))}
              >
                <Plus className="size-4" />
              </Button>
            </div>

            <Button
              className="flex-1 gap-2"
              disabled={!inStock}
              onClick={addToCart}
            >
              <ShoppingCart className="size-4" />
              {!inStock ? "Agotado" : cartQty > 0 ? `En carrito (${cartQty})` : "Agregar al carrito"}
            </Button>
          </div>

          {/* Envío */}
          <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
            <Truck className="size-4" />
            Envío disponible · gratis en pedidos +$99
          </div>
        </div>
      </div>

      {/* Productos similares */}
      {similarProducts.length > 0 && (
        <div>
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Sparkles className="size-4 shrink-0 text-primary" />
            Productos similares
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {similarProducts.map((sp) => {
              const spImg = [...(sp.loadedImages || [])].sort((a, b) => a.displayOrder - b.displayOrder)[0]
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => router.push(`/portal/producto/${sp.id}`)}
                  className="group flex flex-col gap-2 rounded-xl border border-border bg-card p-3 text-left hover:border-primary/40"
                >
                  <div className="relative h-28 w-full overflow-hidden rounded-lg bg-muted">
                    {spImg?.url || spImg?.filePath ? (
                      <Image
                        src={getImageUrl(spImg, 400)}
                        alt={sp.name}
                        fill
                        className="object-contain p-1"
                        sizes="(max-width: 640px) 50vw, 25vw"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <ImageIcon className="size-6 text-muted-foreground/50" />
                      </div>
                    )}
                  </div>
                  <span className="line-clamp-2 text-xs font-medium leading-tight text-foreground">
                    {sp.name}
                  </span>
                  <span className="text-sm font-bold text-primary">{formatCurrency(sp.price)}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Reseñas */}
      <ReviewsSection
        key={productId}
        reviews={reviews}
        avgRating={avgRating}
        totalReviews={totalReviews}
        page={reviewPage}
        totalPages={reviewTotalPages}
        loading={reviewsLoading}
        error={reviewError}
        myReview={myReview}
        currentClientId={clientId}
        canReview={canReview}
        saving={reviewSaving}
        onPageChange={(next) => void loadReviews(next)}
        onRetry={() => {
          void loadReviews(reviewPage)
          void loadSummary()
        }}
        onCreate={handleCreateReview}
        onUpdate={handleUpdateReview}
        onDelete={handleDeleteReview}
      />
    </div>
  )
}

// ── Subcomponentes ──────────────────────────────────────────────

const REVIEW_AVATAR_BGS = [
  "bg-pink-500/20 text-pink-600",
  "bg-sky-500/20 text-sky-600",
  "bg-amber-500/20 text-amber-600",
  "bg-violet-500/20 text-violet-600",
  "bg-emerald-500/20 text-emerald-600",
  "bg-rose-500/20 text-rose-600",
  "bg-indigo-500/20 text-indigo-600",
  "bg-teal-500/20 text-teal-600",
]

function reviewInitials(name: string | null): string {
  const parts = (name || "Cliente").trim().split(/\s+/).slice(0, 2)
  return parts.map((word) => word[0]?.toUpperCase() ?? "").join("") || "CL"
}

function reviewAvatarBg(seed: number): string {
  return REVIEW_AVATAR_BGS[Math.abs(seed) % REVIEW_AVATAR_BGS.length]
}

function formatReviewDate(value: string | null): string {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" })
}

function ReviewStars({ stars, className = "size-3.5" }: { stars: number; className?: string }) {
  return (
    <div className="flex">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${className} ${star <= stars ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"}`}
        />
      ))}
    </div>
  )
}

function ReviewsSection({
  reviews,
  avgRating,
  totalReviews,
  page,
  totalPages,
  loading,
  error,
  myReview,
  currentClientId,
  canReview,
  saving,
  onPageChange,
  onRetry,
  onCreate,
  onUpdate,
  onDelete,
}: {
  reviews: ProductReview[]
  avgRating: number
  totalReviews: number
  page: number
  totalPages: number
  loading: boolean
  error: string | null
  myReview: ProductReview | null
  currentClientId: number | null
  canReview: boolean
  saving: boolean
  onPageChange: (page: number) => void
  onRetry: () => void
  onCreate: (rating: number, text: string) => Promise<boolean>
  onUpdate: (reviewId: number, rating: number, text: string) => Promise<boolean>
  onDelete: (reviewId: number) => Promise<boolean>
}) {
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [text, setText] = useState("")
  const [editingReview, setEditingReview] = useState<ProductReview | null>(null)
  const [reviewToDelete, setReviewToDelete] = useState<ProductReview | null>(null)

  const startEditing = (review: ProductReview) => {
    setEditingReview(review)
    setRating(review.stars)
    setHover(0)
    setText(review.reviews)
  }

  const cancelEditing = () => {
    setEditingReview(null)
    setRating(0)
    setHover(0)
    setText("")
  }

  const submit = async () => {
    if (saving) return
    if (rating < 1 || rating > 5) {
      toast.error("Selecciona una calificación (1-5 estrellas)")
      return
    }
    const trimmed = text.trim()
    if (trimmed.length < 3) {
      toast.error("Escribe un comentario")
      return
    }
    if (trimmed.length > 1000) {
      toast.error("El comentario no puede superar 1000 caracteres")
      return
    }

    const ok = editingReview
      ? await onUpdate(editingReview.id, rating, trimmed)
      : await onCreate(rating, trimmed)

    if (ok) {
      setEditingReview(null)
      setRating(0)
      setHover(0)
      setText("")
    }
  }

  const confirmDelete = async () => {
    if (!reviewToDelete || saving) return
    const deletingId = reviewToDelete.id
    const ok = await onDelete(deletingId)
    if (!ok) return
    if (myReview?.id === deletingId || editingReview?.id === deletingId) cancelEditing()
    setReviewToDelete(null)
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-lg font-bold text-foreground">
          <Star className="size-5 text-amber-400" />
          Reseñas
          {totalReviews > 0 && (
            <span className="text-sm font-semibold text-muted-foreground">
              · {avgRating.toFixed(1)} / 5 ({totalReviews}{" "}
              {totalReviews === 1 ? "reseña" : "reseñas"})
            </span>
          )}
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_380px]">
        {/* Lista */}
        <div className="space-y-3">
          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-24 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : error ? (
            <div className="flex flex-col items-center rounded-xl border border-dashed border-destructive/40 p-8 text-center">
              <p className="text-sm font-medium text-destructive">No se pudieron cargar las reseñas</p>
              <p className="mt-1 break-words text-xs text-muted-foreground">{error}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
                Reintentar
              </Button>
            </div>
          ) : reviews.length === 0 ? (
            <div className="flex flex-col items-center rounded-xl border border-dashed border-border p-8 text-center">
              <Star className="mb-2 size-8 text-muted-foreground/40" />
              <p className="text-sm font-medium text-foreground">Aún no hay reseñas</p>
              <p className="mt-1 text-xs text-muted-foreground">Sé el primero en comentar este producto.</p>
            </div>
          ) : (
            <>
              {reviews.map((review) => {
                const mine =
                  (currentClientId != null && review.clientId === currentClientId) ||
                  myReview?.id === review.id
                const edited =
                  Boolean(review.updatedAt) && review.updatedAt !== review.createdAt
                return (
                  <div
                    key={review.id}
                    className={`rounded-xl border p-4 ${mine ? "border-primary/40 bg-primary/5" : "border-border bg-card"}`}
                  >
                    <div className="mb-2 flex items-center gap-3">
                      <div className={`flex size-9 shrink-0 items-center justify-center rounded-full ${reviewAvatarBg(review.clientId)}`}>
                        <span className="text-xs font-bold">{reviewInitials(review.clientName)}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                          {review.clientName || "Cliente"}
                          {mine && (
                            <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-primary">
                              Tú
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatReviewDate(review.createdAt)}
                          {edited ? " · editada" : ""}
                        </p>
                      </div>
                      <ReviewStars stars={review.stars} />
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{review.reviews}</p>
                    {mine && (
                      <div className="mt-2 flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 gap-1.5 px-2 text-xs"
                          disabled={saving}
                          onClick={() => startEditing(review)}
                        >
                          <Pencil className="size-3.5" />
                          Editar
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 gap-1.5 px-2 text-xs text-destructive hover:text-destructive"
                          disabled={saving}
                          onClick={() => setReviewToDelete(review)}
                        >
                          <Trash2 className="size-3.5" />
                          Eliminar
                        </Button>
                      </div>
                    )}
                  </div>
                )
              })}

              {totalPages > 1 && (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-muted-foreground">
                    Página {page + 1} de {totalPages}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 0 || loading}
                      onClick={() => onPageChange(page - 1)}
                    >
                      Anterior
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page + 1 >= totalPages || loading}
                      onClick={() => onPageChange(page + 1)}
                    >
                      Siguiente
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Formulario / mi reseña */}
        <div className="h-fit rounded-xl border border-border bg-card p-4 lg:sticky lg:top-[88px]">
          {!canReview ? (
            <>
              <h3 className="text-sm font-bold text-foreground">Deja tu reseña</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Inicia sesión como cliente para calificar este producto.
              </p>
            </>
          ) : myReview && !editingReview ? (
            <>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-foreground">Tu reseña</h3>
                <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-primary">
                  Publicada
                </span>
              </div>
              <div className="mb-2 flex items-center gap-2">
                <ReviewStars stars={myReview.stars} className="size-4" />
                <span className="text-xs font-semibold text-foreground">{myReview.stars}/5</span>
              </div>
              <p className="mb-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {myReview.reviews}
              </p>
              <p className="mb-3 text-[11px] text-muted-foreground">
                {formatReviewDate(myReview.createdAt)}
                {myReview.updatedAt && myReview.updatedAt !== myReview.createdAt
                  ? " · editada"
                  : ""}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 gap-1.5"
                  disabled={saving}
                  onClick={() => startEditing(myReview)}
                >
                  <Pencil className="size-3.5" />
                  Editar
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-destructive hover:text-destructive"
                  disabled={saving}
                  onClick={() => setReviewToDelete(myReview)}
                >
                  <Trash2 className="size-3.5" />
                  Eliminar
                </Button>
              </div>
            </>
          ) : (
            <>
              <h3 className="text-sm font-bold text-foreground">
                {editingReview ? "Edita tu reseña" : "Deja tu reseña"}
              </h3>
              <p className="mb-3 text-xs text-muted-foreground">
                Cuéntanos qué te pareció el producto.
              </p>

              <div className="mb-3 flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHover(star)}
                    onMouseLeave={() => setHover(0)}
                    onClick={() => setRating(star)}
                    aria-label={`${star} estrella${star !== 1 ? "s" : ""}`}
                  >
                    <Star
                      className={`size-6 ${
                        (hover || rating) >= star
                          ? "fill-amber-400 text-amber-400"
                          : "text-muted-foreground/40"
                      }`}
                    />
                  </button>
                ))}
                {rating > 0 && (
                  <span className="ml-2 text-xs font-semibold text-foreground">{rating}/5</span>
                )}
              </div>

              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Escribe tu comentario..."
                rows={4}
                maxLength={1000}
                className="mb-1 text-sm"
                disabled={saving}
              />
              <p className="mb-3 text-right text-[10px] text-muted-foreground">
                {text.length}/1000
              </p>

              <Button className="w-full gap-2" onClick={submit} disabled={saving}>
                {saving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Star className="size-4" />
                )}
                {editingReview ? "Actualizar reseña" : "Publicar reseña"}
              </Button>

              {editingReview && (
                <Button
                  variant="outline"
                  className="mt-2 w-full"
                  onClick={cancelEditing}
                  disabled={saving}
                >
                  Cancelar
                </Button>
              )}
            </>
          )}
        </div>
      </div>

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
              Esta acción no se puede deshacer. La reseña dejará de aparecer en el producto.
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

function PackageEmpty() {
  return (
    <div className="flex size-20 items-center justify-center rounded-2xl bg-muted">
      <ImageIcon className="size-10 text-muted-foreground/40" />
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-4 w-32 rounded bg-muted animate-pulse" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(20rem,46%)_minmax(0,1fr)]">
        <div className="h-[min(60vw,26rem)] rounded-2xl bg-muted animate-pulse" />
        <div className="space-y-3">
          <div className="h-3 w-24 rounded bg-muted animate-pulse" />
          <div className="h-6 w-3/4 rounded bg-muted animate-pulse" />
          <div className="h-9 w-40 rounded bg-muted animate-pulse" />
          <div className="h-4 w-1/2 rounded bg-muted animate-pulse" />
          <div className="h-28 w-full rounded-xl bg-muted animate-pulse" />
          <div className="h-12 w-full rounded-xl bg-muted animate-pulse" />
        </div>
      </div>
    </div>
  )
}
