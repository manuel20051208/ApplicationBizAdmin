"use client"

import React, { useState, useEffect, useCallback, useRef } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import {
  ShoppingCart, Heart, SlidersHorizontal,
  Package, Truck, ImageIcon, Loader2,
  Store, FileText, MapPin, Navigation, ChevronDown,
  Minus, Plus
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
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
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { fetchProducts, fetchActiveProductsWithImages, fetchProductImages, getImageUrl, type Product, type ProductImage } from "@/lib/services/productService"
import { fetchStoreDescription, getProfilePhotoUrl, type StoreDescription } from "@/lib/services/adminService"
import { getPortalFavorites, savePortalFavorites, type CartItem } from "@/lib/portal-store"
import { useCart } from "@/lib/cart-store"
import { StoreCheckoutBar } from "@/components/portal/store-checkout-bar"
import { formatCurrency } from "@/lib/format"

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
  const [favorites, setFavorites] = useState<number[]>([])
  const [products, setProducts] = useState<StoreProduct[]>([])
  const productsRef = useRef<StoreProduct[]>([])
  const [stockPulseIds, setStockPulseIds] = useState<Set<number>>(new Set())
  const [isLoading, setIsLoading] = useState(true)
  const [selectedProduct, setSelectedProduct] = useState<StoreProduct | null>(null)
  const [storeInfo, setStoreInfo] = useState<StoreDescription | null>(null)
  const [detailCarouselApi, setDetailCarouselApi] = useState<CarouselApi | null>(null)
  const [featuredCarouselApi, setFeaturedCarouselApi] = useState<CarouselApi | null>(null)
  const [featuredIndex, setFeaturedIndex] = useState(0)
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [locating, setLocating] = useState(false)
  const [nearbySearch, setNearbySearch] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const router = useRouter()

  useEffect(() => {
    productsRef.current = products
  }, [products])

  // Embla mide mal el ancho si el carrusel estaba oculto (diálogo cerrado); reInit al abrir
  useEffect(() => {
    if (!selectedProduct || !detailCarouselApi) return
    const id = requestAnimationFrame(() => detailCarouselApi.reInit())
    return () => cancelAnimationFrame(id)
  }, [selectedProduct?.id, detailCarouselApi])

  useEffect(() => {
    const handleSearch = (event: Event) => {
      setSearchQuery((event as CustomEvent<string>).detail ?? "")
    }

    window.addEventListener("portal-store-search", handleSearch)
    return () => window.removeEventListener("portal-store-search", handleSearch)
  }, [])

  useEffect(() => {
    if (!featuredCarouselApi || products.length < 2) return
    const timer = window.setInterval(() => featuredCarouselApi.scrollNext(), 3500)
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

      // Endpoint nuevo: trae productos con sus imágenes embebidas (1 sola petición).
      // Si el backend no lo soporta o responde vacío, caemos al flujo legacy sin romper nada.
      let data: Product[] | null = null
      try {
        data = await fetchActiveProductsWithImages()
      } catch {
        data = null
      }
      if (!Array.isArray(data) || data.length === 0) {
        data = await fetchProducts(100)
      }

      // Intentar obtener el adminId real a partir de los productos devueltos
      const firstProductWithAdmin = data.find(p => p.userAdminId != null)
      const adminId = firstProductWithAdmin?.userAdminId

      // Cargar información del vendedor/tienda sin bloquear el catálogo.
      if (adminId) {
        fetchStoreDescription(adminId)
          .then((info) => setStoreInfo(info))
          .catch((profileErr) => {
            console.error("Error al cargar perfil de la tienda:", profileErr)
            setStoreInfo(null)
          })
      }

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

  useEffect(() => {
    setFavorites(getPortalFavorites())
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
      return matchesSearch && matchesCategory && matchesType && matchesAvailability
    })

    return [...result].sort((a, b) => {
      if (sortBy === "price-low") return a.price - b.price
      if (sortBy === "price-high") return b.price - a.price
      if (sortBy === "name") return a.name.localeCompare(b.name, "es")
      return Number(b.stock > 0) - Number(a.stock > 0)
    })
  }, [products, searchQuery, selectedCategory, selectedPublicationType, onlyAvailable, sortBy])

  const toggleFavorite = (id: number) => {
    setFavorites(prev => {
      const next = prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id]
      savePortalFavorites(next)
      return next
    })
  }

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

  const featuredProducts = products
    .filter((product) => product.loadedImages.length > 0)
    .slice(0, 8)

  // Loading skeleton
  if (isLoading) {
    return (
      <>
        {/* Hero skeleton */}
        <div className="mb-8 rounded-2xl p-8 bg-card border border-border">
          <div className="flex items-center justify-center gap-3 py-12">
            <Loader2 className="size-6 animate-spin text-primary" />
            <span className="text-muted-foreground font-medium">Cargando productos...</span>
          </div>
        </div>
        {/* Grid skeleton */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="overflow-hidden border border-border bg-card">
              <CardContent className="p-4">
                <div className="mb-4 h-48 rounded-xl bg-muted animate-pulse" />
                <div className="h-3 w-16 rounded bg-muted animate-pulse mb-2" />
                <div className="h-4 w-3/4 rounded bg-muted animate-pulse mb-1" />
                <div className="h-3 w-1/2 rounded bg-muted animate-pulse mb-4" />
                <div className="h-6 w-24 rounded bg-muted animate-pulse mb-3" />
                <div className="h-10 w-full rounded-lg bg-muted animate-pulse" />
              </CardContent>
            </Card>
          ))}
        </div>
      </>
    )
  }



  return (
    <>
      {/* Productos destacados y ubicación */}
      <section className="mb-6 rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Destacados</p>
            <h1 className="mt-1 text-xl font-bold text-foreground">Productos para ti</h1>
          </div>
        </div>

        <Carousel className="px-1 sm:px-8" setApi={setFeaturedCarouselApi} opts={{ align: "start", loop: featuredProducts.length > 1 }}>
          <CarouselContent className="!ml-0">
            {featuredProducts.map((product) => {
              const image = [...product.loadedImages].sort((a, b) => a.displayOrder - b.displayOrder)[0]
              return (
                <CarouselItem key={product.id} className="basis-full pl-0">
                  <button
                    type="button"
                    aria-label={`Ver ${product.name}`}
                    className="group relative block h-32 w-full overflow-hidden rounded-xl border border-border bg-muted hover:border-primary/50 sm:h-44 lg:h-52"
                    onClick={() => router.push(`/portal/producto/${product.id}`)}
                  >
                    <Image
                      src={getImageUrl(image, 640)}
                      alt={product.name}
                      fill
                      className="object-contain p-2"
                      sizes="(max-width: 640px) 82vw, (max-width: 1024px) 50vw, 33vw"
                    />
                  </button>
                </CarouselItem>
              )
            })}
          </CarouselContent>
          {featuredProducts.length > 1 && <>
            <CarouselPrevious className="!left-2 size-8 border-border bg-card/90 text-foreground shadow-md hover:bg-card sm:!left-10" />
            <CarouselNext className="!right-2 size-8 border-border bg-card/90 text-foreground shadow-md hover:bg-card sm:!right-10" />
          </>}
        </Carousel>
        {featuredProducts.length > 1 && (
          <div className="mt-3 flex items-center justify-center gap-1.5" aria-label="Selector de productos destacados">
            {featuredProducts.map((product, index) => (
              <button
                key={product.id}
                type="button"
                aria-label={`Mostrar producto destacado ${index + 1}`}
                onClick={() => featuredCarouselApi?.scrollTo(index)}
                className={`h-1.5 rounded-full transition-all ${index === featuredIndex ? "w-6 bg-primary" : "w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/60"}`}
              />
            ))}
          </div>
        )}
      </section>


      {/* Categories - Dinámicas de los productos */}
      <div className="mb-6 flex gap-2 overflow-x-auto pb-2 scrollbar-none">
        {allCategories.map((cat) => {
          const isActive = selectedCategory === cat.id
          return (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-all border ${isActive
                ? "bg-primary/10 text-primary border-primary/30"
                : "bg-card text-muted-foreground border-transparent hover:text-foreground hover:bg-muted"
                }`}
            >
              {cat.label}
            </button>
          )
        })}
      </div>

      {/* Filtros en un único botón */}
      <div className="relative mb-6 flex justify-end">
        <button
          type="button"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((open) => !open)}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${filtersOpen || nearbySearch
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

        {filtersOpen && <div className="absolute left-0 top-12 z-40 max-h-[calc(100dvh-9rem)] w-full overflow-y-auto rounded-2xl border border-border bg-card p-4 shadow-2xl sm:left-auto sm:w-[42rem]">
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
        {nearbySearch && (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-primary">
            <MapPin className="size-3.5" /> La búsqueda por cercanía está lista; conectaremos las coordenadas de vendedores para ordenar los resultados.
          </p>
        )}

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

      {/* Results count */}
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{filteredProducts.length}</span> productos encontrados
        </p>
      </div>

      {/* Product Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filteredProducts.map((product) => {
          const isFav = favorites.includes(product.id)
          const cartQty = getCartQuantity(product.id)
          const inCart = cartQty > 0
          const inStock = product.stock > 0
          const publicationType = getPublicationType(product)
          const publicationLabel = publicationType === "service"
            ? "Servicio"
            : publicationType === "used"
              ? "Segunda mano"
              : "Producto nuevo"
          const sortedImages = product.loadedImages.length > 0
            ? [...product.loadedImages].sort((a, b) => a.displayOrder - b.displayOrder)
            : []

          return (
            <Card
              key={product.id}
              onClick={() => router.push(`/portal/producto/${product.id}`)}
              className="group relative overflow-hidden border border-border bg-card hover:border-primary/30 cursor-pointer"
            >
              {/* Low stock badge */}
              {inStock && product.stock < 10 && (
                <div className="absolute top-3 left-3 z-10 rounded-lg bg-amber-500/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                  ¡Últimas {product.stock}!
                </div>
              )}

              {/* Out of stock badge */}
              {!inStock && (
                <div className="absolute top-3 left-3 z-10 rounded-lg bg-destructive px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-destructive-foreground">
                  Agotado
                </div>
              )}

              {/* Favorite button */}
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  toggleFavorite(product.id)
                }}
                className={`absolute top-3 right-3 z-10 flex size-8 items-center justify-center rounded-full transition-all ${isFav ? "bg-destructive/20" : "bg-muted/80 backdrop-blur-sm"
                  }`}
              >
                <Heart
                  className={`size-4 transition-colors ${isFav ? "" : "text-muted-foreground"}`}
                  style={{
                    color: isFav ? "hsl(0, 70%, 55%)" : undefined,
                    fill: isFav ? "hsl(0, 70%, 55%)" : "none"
                  }}
                />
              </button>

              <CardContent className="p-4">
                {/* Product Images Carousel */}
                <div className="mb-4 flex h-56 items-center justify-center rounded-xl bg-muted overflow-hidden relative">
                  {product.imageLoading ? (
                    <Loader2 className="size-6 animate-spin text-muted-foreground" />
                  ) : sortedImages.length > 0 ? (
                    <Carousel
                      className="w-full h-full group/carousel"
                      opts={{ loop: sortedImages.length > 1 }}
                    >
                      <CarouselContent className="h-full">
                        {sortedImages.map((img) => (
                          <CarouselItem key={img.id} className="relative h-56 w-full">
                            {img?.url || img?.filePath ? (
                              <Image
                                src={getImageUrl(img)}
                                alt={`${product.name} - ${img.displayOrder}`}
                                fill
                                className="object-contain p-2"
                                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                              />
                            ) : null}
                          </CarouselItem>
                        ))}
                      </CarouselContent>
                      {sortedImages.length > 1 && (
                        <div onClick={(e) => e.stopPropagation()}>
                          <CarouselPrevious className="absolute left-1 top-1/2 z-10 h-8 w-8 opacity-0 transition-opacity group-hover/carousel:opacity-100 shadow-md bg-background/90 hover:bg-background border-border" />
                          <CarouselNext className="absolute right-1 top-1/2 z-10 h-8 w-8 opacity-0 transition-opacity group-hover/carousel:opacity-100 shadow-md bg-background/90 hover:bg-background border-border" />
                        </div>
                      )}
                    </Carousel>
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-muted-foreground">
                      <ImageIcon className="size-10" />
                      <span className="text-xs">Sin imagen</span>
                    </div>
                  )}
                </div>

                {/* Category */}
                <div className="mb-1 flex items-center gap-2">
                  <p className="text-[11px] font-medium text-primary">{product.category}</p>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[9px] font-semibold text-muted-foreground">
                    {publicationLabel}
                  </span>
                </div>

                {/* Product name */}
                <h3 className="text-sm font-semibold text-foreground leading-tight mb-1 line-clamp-2">
                  {product.name}
                </h3>

                {/* Stock info */}
                <div className="flex items-center gap-1.5 mb-3">
                  {inStock ? (
                    <span className={`text-[11px] font-medium text-primary ${stockPulseIds.has(product.id) ? "animate-stock-update" : ""}`}>
                      En stock ({product.stock} disponibles)
                    </span>
                  ) : (
                    <span className={`text-[11px] font-medium text-destructive ${stockPulseIds.has(product.id) ? "animate-stock-update" : ""}`}>
                      Sin stock
                    </span>
                  )}
                </div>

                {/* Image thumbnails (if more than 1) */}
                {product.loadedImages.length > 1 && (
                  <div className="flex gap-1.5 mb-3 overflow-x-auto">
                    {product.loadedImages
                      .sort((a, b) => a.displayOrder - b.displayOrder)
                      .slice(0, 4)
                      .map((img, idx) => (
                        <div
                          key={img.id}
                          className={`relative h-10 w-10 shrink-0 rounded-lg overflow-hidden border-2 transition-colors ${idx === 0 ? "border-primary" : "border-border hover:border-primary/50"
                            }`}
                        >
                          {img?.url || img?.filePath ? (
                            <Image
                              src={getImageUrl(img)}
                              alt={`${product.name} ${idx + 1}`}
                              fill
                              className="object-cover"
                              sizes="40px"
                            />
                          ) : null}
                        </div>
                      ))}
                    {product.loadedImages.length > 4 && (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-border bg-muted">
                        <span className="text-[10px] font-semibold text-muted-foreground">
                          +{product.loadedImages.length - 4}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Price */}
                <div className="flex items-end gap-2 mb-3">
                  <span className="text-xl font-bold text-foreground">
                    {formatCurrency(product.price)}
                  </span>
                </div>

                {/* Free shipping badge */}
                <div className="flex items-center gap-1 mb-3">
                  <Truck className="size-3 text-primary" />
                  <span className="text-[11px] font-medium text-primary">Envío disponible</span>
                </div>

                {/* Add to cart + contador */}
                <div className="flex items-stretch gap-2">
                  <Button
                    className={`flex-1 gap-2 font-semibold text-sm ${!inStock
                      ? "!bg-[#e5e7eb] !text-[#374151] hover:!bg-[#d1d5db] disabled:!opacity-100 [&_svg]:!text-[#374151]"
                      : "bg-primary text-primary-foreground hover:bg-primary/90"
                      }`}
                    disabled={!inStock}
                    onClick={(e) => {
                      e.stopPropagation()
                      addToCart(product.id)
                    }}
                  >
                    <ShoppingCart className="size-4" />
                    {!inStock ? "Agotado" : "Agregar al carrito"}
                  </Button>

                  {inStock && inCart && (
                    <div
                      className="flex shrink-0 items-center overflow-hidden rounded-lg border border-border bg-background"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        aria-label={`Quitar una unidad de ${product.name}`}
                        className="flex h-full w-8 items-center justify-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        onClick={() => changeCartQuantity(product.id, -1)}
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="min-w-6 text-center text-sm font-bold text-foreground">
                        {cartQty}
                      </span>
                      <button
                        type="button"
                        aria-label={`Agregar una unidad de ${product.name}`}
                        className="flex h-full w-8 items-center justify-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
                        disabled={cartQty >= product.stock}
                        onClick={() => changeCartQuantity(product.id, 1)}
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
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

      {/* Product Details Dialog */}
      <Dialog
        open={!!selectedProduct}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedProduct(null)
            setDetailCarouselApi(null)
          }
        }}
      >
        <DialogContent className="max-w-[min(96vw,52rem)] w-full p-0 overflow-hidden bg-card border-border sm:rounded-xl gap-0">
          {selectedProduct && (
            <>
              <DialogTitle className="sr-only">{selectedProduct.name}</DialogTitle>
              <DialogDescription className="sr-only">Detalles del producto {selectedProduct.name}</DialogDescription>
              <div className="grid max-h-[min(92vh,40rem)] grid-cols-1 overflow-y-auto md:grid-cols-[minmax(17rem,46%)_minmax(0,1fr)] md:overflow-y-hidden">
                {/* Left: Images — más grande; flechas con centrado estable (carousel.tsx) */}
                <div className="relative flex min-h-[min(52vw,280px)] flex-col items-stretch justify-center bg-muted p-3 sm:p-4 md:min-h-[min(72vh,26rem)] md:max-h-[min(92vh,40rem)]">
                  {selectedProduct.loadedImages.length > 0 ? (
                    <Carousel
                      key={`detail-${selectedProduct.id}`}
                      setApi={(api) => setDetailCarouselApi(api ?? null)}
                      className="w-full min-h-0 flex-1"
                      opts={{ loop: selectedProduct.loadedImages.length > 1 }}
                    >
                      <CarouselContent className="h-full">
                        {[...selectedProduct.loadedImages]
                          .sort((a, b) => a.displayOrder - b.displayOrder)
                          .map((img, idx) => (
                            <CarouselItem key={img.id} className="relative min-h-[min(52vw,260px)] w-full basis-full md:min-h-[min(68vh,22rem)]">
                              <Image
                                src={getImageUrl(img)}
                                alt={`${selectedProduct.name} - ${img.displayOrder}`}
                                fill
                                className="object-contain p-2"
                                sizes="(max-width: 768px) 96vw, 45vw"
                                priority={idx === 0}
                              />
                            </CarouselItem>
                          ))}
                      </CarouselContent>
                      {selectedProduct.loadedImages.length > 1 && (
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
                </div>

                {/* Right: Info — compacto */}
                <div className="flex min-w-0 flex-col gap-2.5 overflow-y-auto p-3 sm:p-4 md:max-h-[min(92vh,40rem)]">
                  <div>
                    <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-primary">
                      {selectedProduct.category}
                    </span>
                    <h2 className="line-clamp-2 text-base font-bold leading-snug text-foreground">
                      {selectedProduct.name}
                    </h2>
                    <p className="mt-1 text-lg font-bold text-primary">
                      {formatCurrency(selectedProduct.price)}
                    </p>
                  </div>

                  {selectedProduct.description?.trim() ? (
                    <div className="min-w-0">
                      <h3 className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <FileText className="size-3.5 shrink-0 text-primary" />
                        Descripción
                      </h3>
                      <ScrollArea className="max-h-28 rounded-md border border-border bg-muted/20">
                        <p className="whitespace-pre-wrap p-2 pr-5 text-xs leading-relaxed text-muted-foreground">
                          {selectedProduct.description}
                        </p>
                      </ScrollArea>
                    </div>
                  ) : null}

                  <div className="h-px w-full shrink-0 bg-border" />

                  <div className="min-w-0">
                    <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Store className="size-3.5 shrink-0 text-primary" />
                      Proveedor
                    </h3>
                    <div className="flex items-center gap-3 rounded-lg border border-border bg-secondary/30 p-2.5 text-xs text-muted-foreground">
                      {storeInfo?.photo ? (
                        <div className="relative size-9 shrink-0 overflow-hidden rounded-full border border-border">
                          <Image
                            src={getProfilePhotoUrl(storeInfo.photo)}
                            alt={storeInfo.businessName}
                            fill
                            className="object-cover"
                          />
                        </div>
                      ) : (
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                          <Store className="size-4" />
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
                  </div>

                  <div className="mt-auto flex flex-col gap-2 pt-1 sm:flex-row">
                    <Button
                      className="flex-1 gap-2 h-9 text-xs shadow-md shadow-primary/15"
                      disabled={selectedProduct.stock <= 0}
                      onClick={() => {
                        addToCart(selectedProduct.id)
                        setSelectedProduct(null)
                      }}
                    >
                      <ShoppingCart className="size-4" />
                      {selectedProduct.stock <= 0 ? "Agotado" : "Agregar al carrito"}
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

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
