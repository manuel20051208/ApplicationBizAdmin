"use client"

import React, { useState, useEffect, useCallback, useRef } from "react"
import { NearbyStores } from "@/components/portal/nearby-stores"
import Image from "next/image"
import { useRouter } from "next/navigation"
import {
  SlidersHorizontal, Package, MapPin, Navigation, ChevronDown, ArrowRight,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import {
  type CarouselApi,
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel"
import { fetchActiveProductsWithImages, fetchProductImages, getImageUrl, type Product, type ProductImage } from "@/lib/services/productService"
import { type CartItem } from "@/lib/portal-store"
import { useFavorites } from "@/hooks/use-favorites"
import { useCart } from "@/lib/cart-store"
import { StoreCheckoutBar } from "@/components/portal/store-checkout-bar"
import { formatCurrency } from "@/lib/format"
import { StoreServices } from "@/components/portal/store-services"
import { ProductCard } from "@/components/portal/product-card"

type PublicationType = "all" | "new" | "used" | "service"

const publicationTypes: Array<{ id: PublicationType; label: string; description: string }> = [
  { id: "all", label: "Todo", description: "Ver todas las publicaciones" },
  { id: "new", label: "Producto nuevo", description: "Artículos nuevos" },
  { id: "used", label: "Segunda mano", description: "Productos usados" },
  { id: "service", label: "Servicio", description: "Servicios profesionales" },
]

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
  const [featuredCarouselApi, setFeaturedCarouselApi] = useState<CarouselApi | null>(null)
  const [featuredIndex, setFeaturedIndex] = useState(0)
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [locating, setLocating] = useState(false)
  const [nearbySearch, setNearbySearch] = useState(false)
  // Tienda elegida en "Tiendas cerca de ti": filtra el catálogo por userAdminId.
  const [sellerFilter, setSellerFilter] = useState<{ adminId: number; name: string } | null>(null)
  const resultsRef = useRef<HTMLDivElement | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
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

  useEffect(() => {
    if (!featuredCarouselApi || products.length < 2) return
    // No avanzar mientras la pestaña está oculta: evita trabajo y descargas inútiles.
    const timer = window.setInterval(() => {
      if (!document.hidden) featuredCarouselApi.scrollNext()
    }, 3500)
    return () => window.clearInterval(timer)
  }, [featuredCarouselApi, products.length])

  useEffect(() => {
    if (!featuredCarouselApi) return

    const syncIndex = () => setFeaturedIndex(featuredCarouselApi.selectedScrollSnap())
    syncIndex()
    featuredCarouselApi.on("select", syncIndex)

    return () => {
      featuredCarouselApi.off("select", syncIndex)
    }
  }, [featuredCarouselApi])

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
      {/* Destacados: una vitrina con foto grande, nombre, precio y botón (antes era solo la foto). */}
      {featuredProducts.length > 0 && (
        <section aria-roledescription="carrusel" aria-label="Productos destacados" className="mb-6">
          <Carousel setApi={setFeaturedCarouselApi} opts={{ align: "start", loop: featuredProducts.length > 1 }}>
            <CarouselContent className="!ml-0">
              {featuredProducts.map((product, index) => {
                const image = [...product.loadedImages].sort((a, b) => a.displayOrder - b.displayOrder)[0]
                return (
                  <CarouselItem key={product.id} className="basis-full pl-0" aria-roledescription="diapositiva" aria-label={`${index + 1} de ${featuredProducts.length}`}>
                    <div className="relative grid min-h-56 grid-cols-[1fr_auto] items-center gap-4 overflow-hidden rounded-3xl border border-border/70 bg-card p-5 sm:min-h-64 sm:p-8">
                      {/* Halo suave del color de la tienda detrás de la foto. */}
                      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-2/3 bg-[radial-gradient(closest-side_at_70%_50%,color-mix(in_oklch,var(--primary)_22%,transparent),transparent)]" />
                      <div className="relative z-10 min-w-0">
                        <p className="text-xs font-medium text-muted-foreground">
                          Destacado{product.category ? ` · ${product.category}` : ""}
                        </p>
                        <h2 className="mt-2 line-clamp-2 text-xl font-semibold leading-tight tracking-tight text-foreground text-balance sm:text-3xl">
                          {product.name}
                        </h2>
                        {product.description && (
                          <p className="mt-2 hidden max-w-md text-sm text-muted-foreground line-clamp-2 sm:block">{product.description}</p>
                        )}
                        <p className="mt-2 text-lg font-semibold tabular-nums text-foreground sm:text-2xl">{formatCurrency(product.price)}</p>
                        <Button className="mt-4 gap-2 rounded-full" size="sm" onClick={() => router.push(`/portal/producto/${product.id}`)}>
                          Ver producto
                          <ArrowRight className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                      <div className="relative z-10 size-32 justify-self-end sm:size-52 lg:size-60">
                        <Image
                          src={getImageUrl(image, 640)}
                          alt=""
                          fill
                          priority={index === 0}
                          className="object-contain drop-shadow-xl"
                          sizes="(max-width: 640px) 128px, 240px"
                        />
                      </div>
                    </div>
                  </CarouselItem>
                )
              })}
            </CarouselContent>
            {featuredProducts.length > 1 && <>
              <CarouselPrevious className="!left-3 top-auto !bottom-4 size-8 translate-y-0 border-border bg-card/90 text-foreground hover:bg-card max-sm:hidden" />
              <CarouselNext className="!left-14 !right-auto top-auto !bottom-4 size-8 translate-y-0 border-border bg-card/90 text-foreground hover:bg-card max-sm:hidden" />
            </>}
          </Carousel>
          {featuredProducts.length > 1 && (
            <div className="mt-3 flex items-center justify-center gap-1.5" aria-label="Elegir producto destacado">
              {featuredProducts.map((product, index) => (
                <button
                  key={product.id}
                  type="button"
                  aria-label={`Mostrar destacado ${index + 1}: ${product.name}`}
                  aria-current={index === featuredIndex ? "true" : undefined}
                  onClick={() => featuredCarouselApi?.scrollTo(index)}
                  className={`h-1.5 rounded-full transition-all ${index === featuredIndex ? "w-6 bg-primary" : "w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/60"}`}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Barra: categorías a la izquierda (se desplazan) y Filtros a la derecha, en una sola fila. */}
      <div className="relative mb-5 flex items-center gap-3">
      <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-1 scrollbar-none">
        {allCategories.map((cat) => {
          const isActive = selectedCategory === cat.id
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => setSelectedCategory(cat.id)}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm whitespace-nowrap transition-colors ${isActive
                ? "border-foreground bg-foreground font-medium text-background"
                : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                }`}
            >
              {cat.label}
            </button>
          )
        })}
      </div>

      <div className="shrink-0">
        <button
          type="button"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((open) => !open)}
          className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${filtersOpen || nearbySearch
            ? "border-primary/40 bg-primary/10 text-primary"
            : "border-border bg-card text-foreground hover:border-primary/30 hover:bg-muted/50"
            }`}
        >
          <SlidersHorizontal className="size-4 text-primary" />
          Filtros
          {(selectedPublicationType !== "all" || nearbySearch || onlyAvailable) && (
            <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground">!</span>
          )}
          <ChevronDown className={`size-4 text-muted-foreground transition-transform ${filtersOpen ? "rotate-180" : ""}`} />
        </button>

        {filtersOpen && <div className="absolute left-0 right-0 top-12 z-40 max-h-[calc(100dvh-9rem)] w-full overflow-y-auto rounded-2xl border border-border bg-card p-4 shadow-2xl sm:left-auto sm:w-[42rem]">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {publicationTypes.map((type) => {
            const isActive = selectedPublicationType === type.id
            return (
              <button
                key={type.id}
                type="button"
                onClick={() => setSelectedPublicationType(type.id)}
                className={`rounded-xl border px-4 py-3 text-left transition-all ${isActive
                  ? "border-primary/40 bg-primary/10 text-primary shadow-sm"
                  : "border-border bg-background text-muted-foreground hover:border-primary/30 hover:bg-muted/60 hover:text-foreground"
                  }`}
              >
                <span className="block text-sm font-semibold">{type.label}</span>
                <span className="mt-0.5 block text-[11px] opacity-80">{type.description}</span>
              </button>
            )
          })}
        </div>

        <button
          type="button"
          aria-pressed={nearbySearch}
          onClick={handleNearbySearch}
          disabled={locating}
          className={`mt-3 flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-all ${nearbySearch
            ? "border-primary/40 bg-primary/10 text-primary shadow-sm"
            : "border-border bg-background text-muted-foreground hover:border-primary/30 hover:bg-muted/60 hover:text-foreground"
            }`}
        >
          <span className="flex items-center gap-2">
            {nearbySearch ? <Navigation className="size-4" /> : <MapPin className="size-4" />}
            <span>
              <span className="block text-sm font-semibold">Vendedores cercanos</span>
              <span className="mt-0.5 block text-[11px] opacity-80">
                {locating ? "Obteniendo tu ubicación..." : location ? "Buscar tiendas, servicios y productos por cercanía" : "Usar mi ubicación para buscar ofertas cercanas"}
              </span>
            </span>
          </span>
          <span className="text-xs font-medium">{nearbySearch ? "Activo" : "Filtrar"}</span>
        </button>

        <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <label htmlFor="catalog-sort" className="text-xs font-medium text-muted-foreground">
              Ordenar por
            </label>
            <select
              id="catalog-sort"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              className="h-9 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground outline-none transition-colors focus:border-primary/50"
            >
              <option value="featured">Recomendados</option>
              <option value="price-low">Precio: menor a mayor</option>
              <option value="price-high">Precio: mayor a menor</option>
              <option value="name">Nombre</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <Switch id="only-available" checked={onlyAvailable} onCheckedChange={setOnlyAvailable} />
            <Label htmlFor="only-available" className="cursor-pointer text-xs text-muted-foreground">
              Solo disponibles
            </Label>
          </div>
        </div>
        </div>}
      </div>
      </div>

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

      {/* Results count */}
      <div ref={resultsRef} className="mb-4 flex scroll-mt-24 flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{filteredProducts.length}</span> {filteredProducts.length === 1 ? "producto" : "productos"}
        </p>
        {sellerFilter && (
          <button
            type="button"
            onClick={() => setSellerFilter(null)}
            className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary hover:bg-primary/15"
          >
            Tienda: {sellerFilter.name}
            <span aria-hidden>✕</span>
            <span className="sr-only">Quitar filtro de tienda</span>
          </button>
        )}
      </div>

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
