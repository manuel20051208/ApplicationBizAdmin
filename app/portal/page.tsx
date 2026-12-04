"use client"

import React, { useState, useEffect, useCallback, useRef } from "react"
import { NearbyStores } from "@/components/portal/nearby-stores"
import Image from "next/image"
import { useRouter } from "next/navigation"
import {
  Package, ArrowRight, Sparkles, ShoppingCart, ChevronLeft, ChevronRight,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { fetchActiveProductsWithImages, fetchProductImages, getImageUrl, type Product, type ProductImage } from "@/lib/services/productService"
import { type CartItem } from "@/lib/portal-store"
import { useFavorites } from "@/hooks/use-favorites"
import { useCart } from "@/lib/cart-store"
import { StoreCheckoutBar } from "@/components/portal/store-checkout-bar"
import { formatCurrency } from "@/lib/format"
import { StoreServices } from "@/components/portal/store-services"
import { ProductCard } from "@/components/portal/product-card"
import { CatalogFilters } from "@/components/portal/catalog-filters"

type PublicationType = "all" | "new" | "used" | "service"

function getPublicationType(product: Product): Exclude<PublicationType, "all"> {
  const raw = [product.listingType, product.productType, product.condition, product.type]
    .find(Boolean)
    ?.toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

  if (raw?.includes("serv")) return "service"
  if (raw?.includes("used") || raw?.includes("segunda") || raw?.includes("usado")) return "used"
  return "new"
}

// Producto con imágenes cargadas para la tienda
interface StoreProduct extends Product {
  loadedImages: ProductImage[];
  imageLoading: boolean;
  provider?: any;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let index = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const i = index++
      results[i] = await fn(items[i], i)
    }
  })
  await Promise.all(workers)
  return results
}

/** Cada cuánto cambia el banner de destacados (igual a la duración de `.featured-progress` en globals.css). */
const FEATURED_INTERVAL_MS = 6000

export default function TiendaPage() {
  return <TiendaPageContent />
}

function TiendaPageContent() {

  const [searchQuery, setSearchQuery] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("all")
  const [selectedPublicationType, setSelectedPublicationType] = useState<PublicationType>("all")
  const [sortBy, setSortBy] = useState("featured")
  const [onlyAvailable, setOnlyAvailable] = useState(false)
  const { cart, setCart } = useCart()
  const { favorites, toggleFavorite } = useFavorites()
  const [products, setProducts] = useState<StoreProduct[]>([])
  const productsRef = useRef<StoreProduct[]>([])
  const [stockPulseIds, setStockPulseIds] = useState<Set<number>>(new Set())
  const [isLoading, setIsLoading] = useState(true)
  const [featuredIndex, setFeaturedIndex] = useState(0)
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [locating, setLocating] = useState(false)
  const [nearbySearch, setNearbySearch] = useState(false)
  // Tienda elegida en "Tiendas cerca de ti": filtra el catálogo por userAdminId.
  const [sellerFilter, setSellerFilter] = useState<{ adminId: number; name: string } | null>(null)
  const resultsRef = useRef<HTMLDivElement | null>(null)
  const router = useRouter()

  useEffect(() => {
    productsRef.current = products
  }, [products])

  useEffect(() => {
    const handleSearch = (event: Event) => {
      setSearchQuery((event as CustomEvent<string>).detail ?? "")
    }

    window.addEventListener("portal-store-search", handleSearch)
    return () => window.removeEventListener("portal-store-search", handleSearch)
  }, [])

  // El autodeslizante lo mueve la barra de progreso del destacado activo (al terminar su
  // animación pasa al siguiente): así se pausa solo al pasar el mouse o enfocar, y con
  // "reducir movimiento" del sistema no avanza solo.
  const [featuredPaused, setFeaturedPaused] = useState(false)
  const swipeStartX = useRef<number | null>(null)


  // Cargar productos reales de la API
  const loadProducts = useCallback(async () => {
    try {
      setIsLoading(true)

      // Catálogo público = solo productos ACTIVOS CON IMAGEN (regla del backend). Sin respaldo a
      // /activeProducts: ese endpoint trae productos sin imagen. Vacío = estado vacío.
      const response = await fetchActiveProductsWithImages()
      const data: Product[] = Array.isArray(response) ? response : []

      // Inicializar productos con imágenes vacías
      const storeProducts: StoreProduct[] = data.map((p: Product) => ({
        ...p,
        loadedImages: p.images || [],
        imageLoading: true,
      }))
      setProducts(storeProducts)

      // Solo si el JSON no incluyó imágenes (endpoint legacy), pedirlas una por
      // una con un límite de concurrencia para no saturar el backend.
      const needImages = storeProducts.filter((p) => p.loadedImages.length === 0)
      if (needImages.length > 0) {
        const imageTasks = needImages.map(async (product) => {
          try {
            const images = await fetchProductImages(product.id)
            return { id: product.id, images }
          } catch {
            return { id: product.id, images: [] }
          }
        })

        const results = await mapWithConcurrency(imageTasks, 6, (task) => task)

        setProducts(prev =>
          prev.map(p => {
            const result = results.find((r) => r.id === p.id)
            return {
              ...p,
              loadedImages: result?.images || p.loadedImages,
              imageLoading: false,
            }
          })
        )
      } else {
        setProducts(prev => prev.map(p => ({ ...p, imageLoading: false })))
      }
    } catch (err) {
      console.error("Error al cargar productos:", err)
      import("@/lib/api-errors").then(({ triggerOfflineNotification }) => {
        triggerOfflineNotification(() => loadProducts())
      })
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadProducts()
  }, [loadProducts])

  // Actualiza únicamente los datos del catálogo desde la caché del backend.
  // No activa el skeleton ni recarga la página completa.
  const refreshProductsSilently = useCallback(async () => {
    try {
      const data = await fetchActiveProductsWithImages()
      if (!Array.isArray(data)) return

      const previousById = new Map(productsRef.current.map((product) => [product.id, product]))
      const changedIds = data
        .filter((product) => previousById.get(product.id)?.stock !== product.stock)
        .map((product) => product.id)

      setProducts((previous) => {
        const currentById = new Map(previous.map((product) => [product.id, product]))
        return data.map((product) => ({
          ...product,
          loadedImages: product.images?.length
            ? product.images
            : currentById.get(product.id)?.loadedImages ?? [],
          imageLoading: false,
        }))
      })

      if (changedIds.length > 0) {
        setStockPulseIds(new Set(changedIds))
        window.setTimeout(() => setStockPulseIds(new Set()), 700)
      }
    } catch (error) {
      // Una actualización silenciosa no debe interrumpir la experiencia del cliente.
      console.warn("No se pudo actualizar el stock en segundo plano", error)
    }
  }, [])

  // Mapas O(1) para evitar búsquedas lineales en cada tarjeta del grid
  const productsById = React.useMemo(
    () => new Map(products.map(p => [p.id, p])),
    [products]
  )

  const cartMap = React.useMemo(
    () => new Map(cart.map(i => [i.productId, i.quantity])),
    [cart]
  )

  // Extraer categorías dinámicamente de los productos
  const dynamicCategories = React.useMemo(() => Array.from(
    new Set(products.map(p => p.category).filter(Boolean))
  ).sort(), [products])

  const allCategories = React.useMemo(() => [
    { id: "all", label: "Todos" },
    ...dynamicCategories.map(cat => ({ id: cat.toLowerCase(), label: cat }))
  ], [dynamicCategories])

  // Cantidad de productos activos por categoría (se muestra en cada chip).
  const categoriesWithCount = React.useMemo(() => {
    const active = products.filter((p) => p.active !== false)
    const counts = new Map<string, number>()
    for (const p of active) {
      const key = (p.category ?? "").toLowerCase()
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return allCategories.map((cat) => ({ ...cat, count: cat.id === "all" ? active.length : counts.get(cat.id) ?? 0 }))
  }, [allCategories, products])

  // Filtrado optimizado
  const filteredProducts = React.useMemo(() => {
    const q = searchQuery.toLowerCase()
    const result = products.filter(p => {
      // Filtrar productos inactivos (eliminados lógicamente)
      if (p.active === false) return false

      const desc = (p.description ?? "").toLowerCase()
      const matchesSearch =
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        desc.includes(q)
      const matchesCategory =
        selectedCategory === "all" ||
        p.category.toLowerCase() === selectedCategory
      const matchesType =
        selectedPublicationType === "all" || getPublicationType(p) === selectedPublicationType
      const matchesAvailability = !onlyAvailable || p.stock > 0
      const matchesSeller = !sellerFilter || p.userAdminId === sellerFilter.adminId
      return matchesSearch && matchesCategory && matchesType && matchesAvailability && matchesSeller
    })

    return [...result].sort((a, b) => {
      if (sortBy === "price-low") return a.price - b.price
      if (sortBy === "price-high") return b.price - a.price
      if (sortBy === "name") return a.name.localeCompare(b.name, "es")
      return Number(b.stock > 0) - Number(a.stock > 0)
    })
  }, [products, searchQuery, selectedCategory, selectedPublicationType, onlyAvailable, sortBy, sellerFilter])

  const getCartQuantity = (productId: number) =>
    cartMap.get(productId) ?? 0

  const addToCart = (id: number) => {
    const product = productsById.get(id)
    if (!product || product.stock <= 0) return

    setCart((prev) => {
      const existing = prev.find((i) => i.productId === id)
      let next: CartItem[]
      if (existing) {
        if (existing.quantity >= product.stock) return prev
        next = prev.map((i) =>
          i.productId === id ? { ...i, quantity: i.quantity + 1 } : i
        )
      } else {
        next = [...prev, { productId: id, quantity: 1 }]
      }
      return next
    })
  }

  const changeCartQuantity = (id: number, delta: number) => {
    const product = productsById.get(id)
    if (!product) return

    setCart((prev) => {
      const existing = prev.find((i) => i.productId === id)
      if (!existing) {
        if (delta <= 0 || product.stock <= 0) return prev
        return [...prev, { productId: id, quantity: 1 }]
      }

      const nextQuantity = Math.min(product.stock, existing.quantity + delta)
      if (nextQuantity <= 0) {
        return prev.filter((i) => i.productId !== id)
      }
      return prev.map((i) =>
        i.productId === id ? { ...i, quantity: nextQuantity } : i
      )
    })
  }

  const getProductImages = (productId: number) =>
    productsById.get(productId)?.loadedImages ?? []

  const requestLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Tu navegador no permite obtener la ubicación")
      return
    }

    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocation({ latitude: coords.latitude, longitude: coords.longitude })
        setLocating(false)
        toast.success("Ubicación lista para buscar vendedores cercanos")
      },
      () => {
        setLocating(false)
        toast.error("No se pudo obtener tu ubicación")
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 },
    )
  }

  const handleNearbySearch = () => {
    setNearbySearch((enabled) => !enabled)
    if (!location) requestLocation()
  }

  const featuredProducts = React.useMemo(
    () => products.filter((product) => product.loadedImages.length > 0 && product.stock > 0).slice(0, 8),
    [products]
  )

  // Si la lista de destacados se achica (p. ej. se agotó uno), volver al primero.
  useEffect(() => {
    if (featuredIndex >= featuredProducts.length && featuredIndex !== 0) setFeaturedIndex(0)
  }, [featuredIndex, featuredProducts.length])

  // Cambia de destacado con vuelta al inicio (y al final si se retrocede desde el primero).
  const showFeatured = (index: number) => {
    const total = featuredProducts.length
    if (total === 0) return
    setFeaturedIndex(((index % total) + total) % total)
  }

  // Avance automático con un temporizador (antes dependía del fin de la animación CSS de la barra:
  // con "reducir movimiento" activo en Windows/macOS la animación no corre y el banner quedaba quieto).
  // Al pausar (mouse encima o foco con teclado) se guarda el tiempo que faltaba y se retoma desde ahí.
  const featuredRemaining = useRef(FEATURED_INTERVAL_MS)
  useEffect(() => {
    featuredRemaining.current = FEATURED_INTERVAL_MS
  }, [featuredIndex])
  useEffect(() => {
    const total = featuredProducts.length
    if (total < 2 || featuredPaused) return
    const startedAt = Date.now()
    const timer = window.setTimeout(() => {
      setFeaturedIndex((current) => (current + 1) % total)
    }, featuredRemaining.current)
    return () => {
      window.clearTimeout(timer)
      featuredRemaining.current = Math.max(0, featuredRemaining.current - (Date.now() - startedAt))
    }
  }, [featuredIndex, featuredPaused, featuredProducts.length])

  // Loading skeleton
  if (isLoading) {
    return (
      <>
        {/* Hero skeleton */}
        <div className="mb-6 h-56 animate-pulse rounded-3xl bg-muted/60 sm:h-64" />
        <div className="mb-6 flex gap-2">
          {[80, 96, 72, 88].map((w) => (
            <div key={w} className="h-9 animate-pulse rounded-full bg-muted/60" style={{ width: w }} />
          ))}
        </div>
        {/* Grid skeleton */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-2xl border border-border/70 bg-card">
              <div className="aspect-square animate-pulse bg-muted/60" />
              <div className="space-y-2 p-3 sm:p-4">
                <div className="h-3 w-16 animate-pulse rounded bg-muted" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
                <div className="flex items-end justify-between pt-2">
                  <div className="h-6 w-24 animate-pulse rounded bg-muted" />
                  <div className="size-10 animate-pulse rounded-full bg-muted" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </>
    )
  }



  return (
    <>
      {/* Destacados: banner grande que se desliza solo (la barra de progreso marca el tiempo). */}
      {featuredProducts.length > 0 && (
        <section
          aria-roledescription="carrusel"
          aria-label="Productos destacados"
          className="mb-6"
          onMouseEnter={() => setFeaturedPaused(true)}
          onMouseLeave={() => setFeaturedPaused(false)}
          // Solo el foco de teclado pausa: un clic en las flechas o los puntos no debe dejarlo quieto.
          onFocus={(event) => {
            if (event.target instanceof HTMLElement && event.target.matches(":focus-visible")) setFeaturedPaused(true)
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFeaturedPaused(false)
          }}
        >
          {/* Marco fijo (borde, fondo, contador y flechas): solo el contenido de adentro cambia,
              con un fundido y un desplazamiento corto. En celular se pasa deslizando con el dedo. */}
          <div
            className="group/hero relative h-[30rem] touch-pan-y overflow-hidden rounded-3xl border border-border/70 bg-card sm:h-[24rem] lg:h-[28rem]"
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") showFeatured(featuredIndex - 1)
              if (event.key === "ArrowRight") showFeatured(featuredIndex + 1)
            }}
            onPointerDown={(event) => {
              swipeStartX.current = event.pointerType === "mouse" ? null : event.clientX
            }}
            onPointerUp={(event) => {
              if (swipeStartX.current == null) return
              const delta = event.clientX - swipeStartX.current
              swipeStartX.current = null
              if (Math.abs(delta) > 40) showFeatured(featuredIndex + (delta < 0 ? 1 : -1))
            }}
          >
              {featuredProducts.map((product, index) => {
                const image = [...product.loadedImages].sort((a, b) => a.displayOrder - b.displayOrder)[0]
                const imageUrl = getImageUrl(image, 640)
                const isActive = index === featuredIndex
                const inCart = getCartQuantity(product.id)
                return (
                  <div
                    key={product.id}
                    role="group"
                    aria-roledescription="diapositiva"
                    aria-label={`${index + 1} de ${featuredProducts.length}`}
                    aria-hidden={!isActive}
                    inert={!isActive}
                    className={`absolute inset-0 transition-opacity duration-700 ease-out ${isActive ? "z-[1] opacity-100" : "pointer-events-none opacity-0"}`}
                  >
                    <div className="absolute inset-0">
                      {/* Fondo: la misma foto muy difuminada, para que cada banner tenga el color de su producto. */}
                      <Image src={imageUrl} alt="" fill aria-hidden="true" sizes="64px" className="scale-125 object-cover opacity-40 blur-3xl saturate-150 dark:opacity-30" />
                      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(60%_70%_at_75%_45%,color-mix(in_oklch,var(--primary)_25%,transparent),transparent)]" />
                      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-card via-card/80 to-transparent sm:bg-gradient-to-r sm:from-card sm:via-card/75 sm:to-transparent" />

                      {/* Foto del producto, grande. */}
                      <div className="absolute inset-x-0 top-0 h-[52%] p-6 sm:inset-y-0 sm:left-auto sm:right-0 sm:h-full sm:w-[52%] sm:p-10 lg:p-12">
                        <div className={`relative size-full transition-all duration-700 ease-out ${isActive ? "translate-x-0 scale-100" : "translate-x-6 scale-95"}`}>
                          <Image
                            src={imageUrl}
                            alt=""
                            fill
                            priority={index === 0}
                            className="object-contain drop-shadow-2xl transition-transform duration-700 group-hover/hero:scale-105"
                            sizes="(max-width: 640px) 90vw, 50vw"
                          />
                        </div>
                      </div>

                      {/* Texto. */}
                      <div className={`absolute inset-x-0 bottom-0 z-10 p-6 transition-all duration-700 ease-out sm:inset-y-0 sm:right-auto sm:flex sm:w-1/2 sm:flex-col sm:justify-center sm:p-10 lg:p-12 ${isActive ? "translate-x-0" : "-translate-x-4"}`}>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground shadow-sm">
                            <Sparkles className="size-3.5" aria-hidden="true" />
                            Destacado
                          </span>
                          {product.category && (
                            <span className="rounded-full border border-border/70 bg-background/60 px-3 py-1 text-xs font-medium text-foreground backdrop-blur">
                              {product.category}
                            </span>
                          )}
                          {product.stock <= 5 && (
                            <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                              Quedan {product.stock}
                            </span>
                          )}
                        </div>
                        <h2 className="mt-4 line-clamp-2 text-3xl font-bold leading-[1.05] tracking-tight text-foreground text-balance sm:text-4xl lg:text-5xl">
                          {product.name}
                        </h2>
                        {product.description && (
                          <p className="mt-3 hidden max-w-md text-sm text-muted-foreground line-clamp-2 sm:block lg:text-base">{product.description}</p>
                        )}
                        <p className="mt-3 text-2xl font-bold tabular-nums text-foreground sm:mt-4 sm:text-3xl">{formatCurrency(product.price)}</p>
                        <div className="mt-5 flex flex-wrap gap-2">
                          <Button size="lg" className="gap-2 rounded-full px-6" onClick={() => router.push(`/portal/producto/${product.id}`)}>
                            Ver producto
                            <ArrowRight className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            size="lg"
                            variant="outline"
                            className="gap-2 rounded-full border-border/70 bg-background/60 px-5 backdrop-blur"
                            onClick={() => addToCart(product.id)}
                            disabled={inCart >= product.stock}
                          >
                            <ShoppingCart className="size-4" aria-hidden="true" />
                            {inCart > 0 ? `En el carrito (${inCart})` : "Agregar"}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}

            {featuredProducts.length > 1 && (
              <>
                <p className="absolute right-5 top-5 z-10 rounded-full bg-background/60 px-2.5 py-1 font-mono text-[11px] tabular-nums text-muted-foreground backdrop-blur" aria-live="polite">
                  {String(featuredIndex + 1).padStart(2, "0")} / {String(featuredProducts.length).padStart(2, "0")}
                </p>
                <div className="absolute bottom-5 right-5 z-10 hidden gap-2 sm:flex">
                  <button
                    type="button"
                    aria-label="Destacado anterior"
                    onClick={() => showFeatured(featuredIndex - 1)}
                    className="flex size-9 items-center justify-center rounded-full border border-border/70 bg-background/70 text-foreground backdrop-blur transition-colors hover:bg-background"
                  >
                    <ChevronLeft className="size-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Destacado siguiente"
                    onClick={() => showFeatured(featuredIndex + 1)}
                    className="flex size-9 items-center justify-center rounded-full border border-border/70 bg-background/70 text-foreground backdrop-blur transition-colors hover:bg-background"
                  >
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </div>
          {featuredProducts.length > 1 && (
            <div className="mt-3 flex items-center justify-center gap-1.5" aria-label="Elegir producto destacado">
              {featuredProducts.map((product, index) => (
                <button
                  key={product.id}
                  type="button"
                  aria-label={`Mostrar destacado ${index + 1}: ${product.name}`}
                  aria-current={index === featuredIndex ? "true" : undefined}
                  onClick={() => showFeatured(index)}
                  className="group/dot relative h-1.5 w-8 overflow-hidden rounded-full bg-muted-foreground/20 hover:bg-muted-foreground/35 sm:w-12"
                >
                  {index === featuredIndex && (
                    <span
                      key={featuredIndex}
                      className="featured-progress absolute inset-y-0 left-0 rounded-full bg-primary"
                      style={{ animationPlayState: featuredPaused ? "paused" : "running" }}
                    />
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      <CatalogFilters
        categories={categoriesWithCount}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        publicationType={selectedPublicationType}
        onPublicationTypeChange={setSelectedPublicationType}
        sortBy={sortBy}
        onSortChange={setSortBy}
        onlyAvailable={onlyAvailable}
        onOnlyAvailableChange={setOnlyAvailable}
        nearbyActive={nearbySearch}
        locating={locating}
        onNearbyToggle={handleNearbySearch}
        resultCount={filteredProducts.length}
        sellerName={sellerFilter?.name}
        onClearSeller={() => setSellerFilter(null)}
      />

      {nearbySearch && (
        <NearbyStores
          location={location}
          locating={locating}
          onRequestLocation={requestLocation}
          onSeeStore={(store) => {
            setSellerFilter({ adminId: store.adminId, name: store.businessName })
            resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
          }}
        />
      )}

      <div ref={resultsRef} className="scroll-mt-24" />

      {sellerFilter && <StoreServices adminId={sellerFilter.adminId} storeName={sellerFilter.name} />}

      {/* Product Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
        {filteredProducts.map((product, index) => {
          const publicationType = getPublicationType(product)
          return (
            <ProductCard
              key={product.id}
              id={product.id}
              name={product.name}
              price={product.price}
              stock={product.stock}
              category={product.category}
              typeLabel={publicationType === "service" ? "Servicio" : publicationType === "used" ? "Segunda mano" : null}
              images={product.loadedImages}
              imageLoading={product.imageLoading}
              isFavorite={favorites.includes(product.id)}
              cartQuantity={getCartQuantity(product.id)}
              stockPulse={stockPulseIds.has(product.id)}
              priority={index < 4}
              onToggleFavorite={() => toggleFavorite(product.id)}
              onAdd={() => addToCart(product.id)}
              onChangeQuantity={(delta) => changeCartQuantity(product.id, delta)}
            />
          )
        })}
      </div>

      {/* Empty state */}
      {filteredProducts.length === 0 && !isLoading && (
        <div className="flex flex-col items-center justify-center py-20">
          <Package className="size-16 mb-4 text-muted-foreground/30" />
          <h3 className="text-lg font-semibold text-foreground mb-1">No se encontraron productos</h3>
          <p className="text-sm text-muted-foreground">
            Intenta con otros filtros o términos de búsqueda
          </p>
        </div>
      )}

      {!isLoading && (
        <StoreCheckoutBar
          cart={cart}
          products={products}
          getProductImages={getProductImages}
          onCartChange={setCart}
          formatCurrency={formatCurrency}
          onPurchaseComplete={refreshProductsSilently}
        />
      )}
    </>
  )
}
