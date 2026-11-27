# BizAdmin — Frontend

Panel de administración para vendedores y tienda para clientes (BizShop), de un
marketplace colombiano con varios vendedores. Consume la API Spring Boot de
`ApiProject` (`https://bizadmin.duckdns.org`).

- **Stack:** Next.js 16.2 (App Router, Turbopack), React 19.2, TypeScript 5.7,
  Tailwind CSS 4, componentes Radix/shadcn (`components/ui`), `sonner` para avisos.
- **Modelo:** todo se renderiza en el cliente. El navegador llama a `/api/...` en el
  mismo origen y Next.js reenvía al backend (rewrites), así no hay CORS ni URL del
  backend en el bundle.
- **Moneda y fechas:** COP, `es-CO` (`lib/format.ts`).

## Puesta en marcha

```bash
pnpm install          # usar solo pnpm (hay pnpm-lock.yaml)
cp .env.example .env.local
pnpm dev              # http://localhost:3000
```

## Variables de entorno

| Variable | Dónde se usa | Valor |
| --- | --- | --- |
| `BACKEND_API_URL` | `next.config.mjs` (rewrites, solo servidor) | Local: `http://localhost:8080`. Producción (Vercel): `https://bizadmin.duckdns.org`. |
| `NEXT_PUBLIC_API_URL` | `lib/config.ts` | **No definir.** Fallback heredado; se expone en el bundle. |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | `lib/services/cloudinaryService.ts` | Opcional, subida directa a Cloudinary. |
| `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` | `lib/services/cloudinaryService.ts` | Opcional. |

Si no hay ninguna URL definida, se usa `https://bizadmin.duckdns.org` en producción
y `http://localhost:8080` en desarrollo.

## Estructura

```
app/
  page.tsx, ventas/, inventario/, clientes/, cupones/, segunda-mano/, configuracion/   # admin (vendedor)
  portal/                       # tienda del cliente: catálogo, producto/[id], compras, configuración
  login/, auth/google/callback/ # acceso con correo/contraseña y Google OAuth
components/
  ui/          # primitivas Radix/shadcn
  dashboard/   # layout y piezas del admin
  portal/      # header, carrito, checkout, cupones del cliente, reseñas
lib/
  api/httpClient.ts  # fetchClient: token Bearer, sesión, avisos 401/403/5xx
  api-errors.tsx     # mensajes de error de login/registro y "servidor caído"
  auth/session.ts    # sesión en cookies + localStorage (expira por inactividad)
  services/*.ts      # un archivo por recurso del backend (ventas, cupones, productos…)
  cart-store.tsx     # carrito en memoria (no se guarda en localStorage)
proxy.ts             # protege rutas según el rol (admin / cliente)
```

### Reglas que sigue el código

- **El backend es la fuente de verdad.** El front no calcula descuentos ni valida
  cupones; envía el código y muestra lo que devuelve la compra.
- **Sin polling.** Se consulta la API al cargar una página y justo después de una
  acción (comprar, guardar, borrar).
- **No se cachean** carrito, compras, cupón aplicado ni catálogo en el navegador.
- **Errores del backend** (`ApiError`: `{ timestamp, status, error, message, path }`):
  se muestra `message` tal cual.

## Cupones

Detalle completo en [`docs/cupones.md`](docs/cupones.md). Resumen:

- **Público:** cupón sin clientes asignados. Cualquiera con el código lo usa 1 vez.
- **Exclusivo:** cupón con al menos un cliente asignado. Solo esos clientes, hasta su
  `usageLimit`. Asignar o enviar un cupón público lo vuelve exclusivo.
- En el checkout, si el backend rechaza el cupón (403/409), el mensaje aparece junto
  al cupón y el cliente vuelve al resumen para quitarlo o cambiarlo.

## Verificación

```bash
pnpm exec tsc --noEmit   # tipos
pnpm build               # build de producción
```

- `next.config.mjs` tiene `typescript.ignoreBuildErrors: true`, por eso `tsc` es el
  chequeo de tipos que cuenta.
- ESLint no está configurado (`pnpm lint` falla) y aún no hay tests automáticos.

## Despliegue

Vercel (`https://application-biz-admin.vercel.app`) con `BACKEND_API_URL` en
Production. El backend corre detrás de nginx en `bizadmin.duckdns.org`; el puerto
interno no afecta al front.
