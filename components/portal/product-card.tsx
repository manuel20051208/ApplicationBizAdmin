"use client"

import Image from "next/image"
import Link from "next/link"
import { Heart, ImageIcon, Minus, Plus, ShoppingCart } from "lucide-react"
import { getImageUrl, type ProductImage } from "@/lib/services/productService"
import { formatCurrency } from "@/lib/format"
import { cn } from "@/lib/utils"

export interface ProductCardProps {
  id: number
  name: string
  price: number
  stock: number
  category: string
  /** Solo se muestra cuando aporta: "Segunda mano" o "Servicio" (lo nuevo es lo normal). */
  typeLabel?: string | null
  images: ProductImage[]
  imageLoading?: boolean
  isFavorite: boolean
  cartQuantity: number
  /** Resalta el stock un instante cuando cambió en segundo plano. */
  stockPulse?: boolean
  priority?: boolean
  onToggleFavorite: () => void
  onAdd: () => void
  onChangeQuantity: (delta: number) => void
}

/** Pocas unidades: se avisa en la foto en vez de repetir "En stock (n disponibles)" en todas. */
const LOW_STOCK = 5

/**
 * Tarjeta de producto de la tienda del cliente. La foto manda (cuadrada y del mismo tamaño en
 * todas), luego nombre y precio; el carrito es un botón redondo que se vuelve contador.
 * Toda la tarjeta lleva al detalle con un enlace "estirado"; los botones quedan por encima.
 */
export function ProductCard({
  id,
  name,
  price,
  stock,
  category,
  typeLabel,
  images,
  imageLoading,
  isFavorite,
  cartQuantity,
  stockPulse,
  priority,
  onToggleFavorite,
  onAdd,
  onChangeQuantity,
}: ProductCardProps) {
  const inStock = stock > 0
  const inCart = cartQuantity > 0
  const sorted = [...images].sort((a, b) => a.displayOrder - b.displayOrder)
  const cover = sorted[0]
  const second = sorted[1]

  return (
    <article
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card transition-[border-color,box-shadow] duration-200",
        "hover:border-border hover:shadow-[0_8px_30px_-12px_color-mix(in_oklch,var(--foreground)_25%,transparent)]",
        "has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring",
      )}
    >
      {/* Foto */}
      <div className="relative aspect-square overflow-hidden bg-muted/50">
        {imageLoading ? (
          <div className="size-full animate-pulse bg-muted" />
        ) : cover && (cover.url || cover.filePath) ? (
          <>
            <Image
              src={getImageUrl(cover, 640)}
              alt=""
              fill
              priority={priority}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className={cn(
                "object-contain p-4 transition-[transform,opacity] duration-500 ease-out motion-safe:group-hover:scale-[1.04]",
                second && "[@media(hover:hover)]:group-hover:opacity-0",
                !inStock && "opacity-50 grayscale",
              )}
            />
            {/* Segunda foto al pasar el mouse (solo en pantallas con mouse). */}
            {second && (second.url || second.filePath) && (
              <Image
                src={getImageUrl(second, 640)}
                alt=""
                fill
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                className="hidden object-contain p-4 opacity-0 transition-opacity duration-500 ease-out [@media(hover:hover)]:block [@media(hover:hover)]:group-hover:opacity-100"
              />
            )}
          </>
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground">
            <ImageIcon className="size-8" aria-hidden="true" />
            <span className="text-xs">Sin imagen</span>
          </div>
        )}

        {/* Avisos sobre la foto: uno solo, el más importante. */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {!inStock ? (
            <span className="rounded-full bg-foreground px-2.5 py-1 text-[11px] font-semibold text-background">Agotado</span>
          ) : stock <= LOW_STOCK ? (
            <span className={cn("rounded-full bg-background/85 px-2.5 py-1 text-[11px] font-semibold text-foreground backdrop-blur-sm", stockPulse && "animate-stock-update")}>
              {stock === 1 ? "Queda 1" : `Quedan ${stock}`}
            </span>
          ) : null}
          {typeLabel && (
            <span className="rounded-full bg-background/85 px-2.5 py-1 text-[11px] font-medium text-muted-foreground backdrop-blur-sm">{typeLabel}</span>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleFavorite}
          aria-pressed={isFavorite}
          aria-label={isFavorite ? `Quitar ${name} de favoritos` : `Guardar ${name} en favoritos`}
          className="absolute right-3 top-3 z-10 flex size-9 items-center justify-center rounded-full bg-background/85 text-foreground backdrop-blur-sm transition-transform hover:scale-105 active:scale-95"
        >
          <Heart className={cn("size-4", isFavorite ? "fill-current text-primary" : "text-muted-foreground")} aria-hidden="true" />
        </button>
      </div>

      {/* Texto */}
      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
        <p className="truncate text-xs text-muted-foreground">{category}</p>
        <h3 className="line-clamp-2 text-sm font-medium leading-snug text-foreground text-pretty">
          <Link href={`/portal/producto/${id}`} className="outline-none after:absolute after:inset-0 after:content-['']">
            {name}
          </Link>
        </h3>

        {/* flex-wrap: en tarjetas angostas (2 columnas en el celular) el contador baja bajo el precio en vez de salirse */}
        <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-2">
          <p className="text-lg font-semibold tracking-tight tabular-nums text-foreground sm:text-xl">{formatCurrency(price)}</p>

          {inStock && inCart ? (
            <div className="relative z-10 ml-auto flex h-9 items-center rounded-full border border-border bg-background">
              <button
                type="button"
                aria-label={`Quitar una unidad de ${name}`}
                onClick={() => onChangeQuantity(-1)}
                className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
              >
                <Minus className="size-3.5" aria-hidden="true" />
              </button>
              <span className="min-w-5 text-center text-sm font-semibold tabular-nums text-foreground" aria-live="polite">
                <span className="sr-only">En el carrito: </span>
                {cartQuantity}
              </span>
              <button
                type="button"
                aria-label={`Agregar una unidad de ${name}`}
                onClick={() => onChangeQuantity(1)}
                disabled={cartQuantity >= stock}
                className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
              >
                <Plus className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onAdd}
              disabled={!inStock}
              aria-label={inStock ? `Agregar ${name} al carrito` : `${name} está agotado`}
              className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105 active:scale-95 disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none disabled:hover:scale-100"
            >
              <ShoppingCart className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  )
}
