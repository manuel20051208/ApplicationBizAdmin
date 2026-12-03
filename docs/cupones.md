# Cupones

Cómo el front crea, asigna y aplica cupones, y cómo trata los errores del backend.
Hay dos dominios con el mismo flujo: **productos nuevos** (`/api/cupons`) y
**segunda mano** (`/api/sh-cupons`).

## Modelo: público o exclusivo

| Tipo | Cuándo | Quién lo usa |
| --- | --- | --- |
| Público | El cupón no tiene asignaciones | Cualquier cliente con el código, **1 vez por cliente** |
| Exclusivo | Tiene al menos una asignación | Solo los clientes asignados, hasta su `usageLimit` (`null` = ilimitado) |

No hay un campo en `CuponResponseDTO` para esto. El front lo deduce de
`GET /api/cupons/{cuponId}/assignments`: lista vacía = público.

`quantity` es el total de usos del cupón (lo descuenta el backend al comprar);
`usageLimit` es el tope por cliente en una asignación.

## Básico y avanzado (backend df7cef1)

Los tres tipos (`/api/cupons`, `/api/sh-cupons`, `/api/services-cupons`) tienen dos modos.
El formulario de `app/cupones/page.tsx` (nuevos y segunda mano) y el diálogo de
`app/servicios/page.tsx` empiezan en **Básico**.

| | Básico | Avanzado |
| --- | --- | --- |
| Crear / editar | `POST {base}/basic`, `PUT {base}/basic/{id}` | `POST {base}`, `PUT {base}/{id}` |
| Body | `{ cuponCode, startDate, endDate, discount }` | el de siempre + `startDate` opcional (null = desde ya) |
| Aplica a | toda la tienda (también a productos nuevos) | los productos elegidos |
| Usos | sin límite, 1 por cliente, público | `quantity` y asignaciones |
| Asignar / enviar | no (409): se oculta y se ofrece "Convertir en avanzado" | sí |

- La respuesta trae `appliesToAll` (true = básico) y `startDate`. La lista muestra la
  etiqueta "Básico"/"Avanzado" y "Programado (desde dd/mm)" si `startDate` es futura
  (el backend devuelve `active: false` hasta entonces).
- Al editar, el modo queda fijo según `appliesToAll`. "Convertir en avanzado" pasa el
  formulario a avanzado y guarda con el PUT avanzado (con `productIds`).
- Código: máx. 15 caracteres; en cupones de productos nuevos y de servicios solo letras y números.
- Servicios: `ServiceCuponRequestDTO` ya no tiene `serviceIds`.
- Funciones: `createBasicCoupon(kind, body)`, `updateBasicCoupon(kind, id, body)`,
  `toLocalDateTime`, `isScheduled` en `lib/services/couponService.ts`.

## Admin (`app/cupones/page.tsx`)

1. **Crear:** código, descuento (%), nº de usos, vencimiento y productos.
   En "Quién puede usarlo" se elige:
   - **Público:** no se llama a `/assign`. No pide límite por cliente.
   - **Clientes:** "Todos" o una selección, con un límite común o uno por cliente.
     Se hace un `POST /assign` por cada límite distinto.
2. **Enviar** a un cliente: `POST /api/cupons/send` (en segunda mano,
   `POST /api/sh-cupons/assign` con un solo `clientId`). Vuelve exclusivo un cupón
   público.
3. **Clientes** (menú `⋯`): muestra si el cupón es público o exclusivo, los usos de
   cada cliente, y permite cambiar límites o quitar asignaciones.

Servicio: `lib/services/couponService.ts`. Los errores se lanzan como
`"No se pudo X: <mensaje del backend>"` y la página los muestra con `toast`.

## Checkout del cliente

- El cliente escribe un código o elige uno de sus cupones asignados
  (`GET /api/cupons/assignments/my`). El código se guarda en memoria y se envía en
  `POST /api/sale/purchase` como `cuponCode`.
- El front **no valida** el cupón ni calcula el descuento. El total real llega en
  `PurchaseResponseDTO` (`discountApplied`, `totalAmount`, `cupon`).

Archivos: `components/portal/store-checkout-bar.tsx` (estado y compra),
`checkout-dialog.tsx` y `cart-sheet.tsx` (vista del cupón).

### Errores

`purchase()` (`lib/services/saleService.ts`) lanza `PurchaseError` con `status` y
el `message` del `ApiError`. `isCouponPurchaseError(err)` es `true` para 403/409
cuyo mensaje habla del cupón.

| Status | Mensaje del backend | Qué hace el front |
| --- | --- | --- |
| 403 | Este cupon es exclusivo y no esta asignado a tu cuenta | Mensaje en rojo bajo el cupón; vuelve al resumen |
| 409 | Ya usaste este cupon | Igual |
| 409 | El cliente agoto sus usos del cupon | Igual |
| 409 | El cupon no existe / expirado / agoto sus usos / no aplica a ningun producto… | Igual |
| 402 o "tarjeta activa" | — | Abre el diálogo para vincular tarjeta |
| Otros | — | `toast` con el mensaje |

El mensaje se borra al quitar o cambiar el cupón. La compra usa
`fetchClient(..., { handleForbidden: true })` para que un 403 no muestre además el
aviso genérico "No tienes permisos".

## Pendiente

- La tienda aún no tiene compra de segunda mano (`POST /api/sh-sale/purchase`).
  Cuando exista, debe reutilizar `PurchaseError` / `isCouponPurchaseError`.
