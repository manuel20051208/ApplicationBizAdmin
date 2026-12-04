# Servicios profesionales y módulos del negocio

> Decisión del 2026-12-04 (Manuel): la tienda (`/portal`) es **solo para consumidores**. Ofrecer servicios como profesional es cosa del **admin**, y cada admin elige qué maneja.

## Módulos del negocio

- Cada admin puede tener **Tienda**, **Servicios** o los dos, con al menos uno activo.
- Se cambia en *Configuración → Qué maneja tu negocio*: `components/dashboard/business-modules-card.tsx`.
- Datos: `storeEnabled` y `servicesEnabled` en `GET /api/user/admin`. Se guardan con `PATCH /api/user/business-modules` (V29).
  - Si no llegan (backend viejo), el front asume solo tienda (`businessModulesOf` en `lib/services/adminService.ts`).
- El menú del admin (`components/dashboard/app-sidebar.tsx`) se arma según los módulos activos:
  - Tienda: Dashboard, Catálogo y Negocio.
  - Servicios: el grupo **Servicios**.
  - Si el admin entra a una sección de un módulo apagado, se le redirige (solo cuando la API ya confirmó los módulos).
- Motivo: se reusa la misma cuenta del admin (foto, teléfono, ubicación, nombre del negocio) y no se duplican datos en la base.

## Admin con Servicios

| Ruta | Componente | Qué hace |
| --- | --- | --- |
| `/dashboard-servicios` | `components/dashboard/services-dashboard.tsx` | KPIs (ingresos, completados, solicitudes, ticket, calificación, confianza), gráfica por día, estados, servicios más pedidos y pendientes. Usa `GET /api/professionals/me/dashboard`; si no existe todavía, lo calcula con `/hires/incoming` y `/trust`. |
| `/contrataciones-recibidas` | `components/portal/my-hires.tsx` (`mode="professional"`) | Aceptar (precio y nota), rechazar, completar y cancelar. |
| `/perfil-profesional` | `components/dashboard/my-professional-profile.tsx` | Crear o editar el perfil (se precarga con los datos del admin; la foto y el teléfono son los de la cuenta), servicios ofrecidos (máximo 20, con precio obligatorio) y apagar servicios. |

- `/servicios` ("Servicios y cupones") usa la misma tabla que "Mis servicios" del perfil (V29).

## Tienda (consumidor)

- Buscar profesionales: `/portal/profesionales`. Ficha y botón Contratar: `/portal/profesionales/[id]`.
- Mis contrataciones: `/portal/contrataciones` (`mode="client"`), donde el cliente cancela y reseña.
- Ya no hay "Ser profesional" ni "Las que recibí" en el portal.

## Notificaciones

- `notificationHref(tipo, audience)` en `lib/notification-types.ts`:
  - Admin: `CONTRATACION_NUEVA`, `CONTRATACION_CANCELADA` y `RESENA_RECIBIDA` llevan a `/contrataciones-recibidas`.
  - Cliente: aceptada, rechazada, completada y cancelada llevan a `/portal/contrataciones`.

## Contrato con el backend (V29, confirmado y desplegado el 2026-12-04)

Detalle completo en `C:\ApiProject\docs\Endpoints API.md`, secciones "PATCH /user/business-modules", "Servicios ofrecidos" y "Profesionales y contrataciones".

- `GET /api/user/admin` trae `storeEnabled` y `servicesEnabled`.
- `PATCH /api/user/business-modules`: los dos campos son obligatorios; responde 400 si falta uno o si los dos van en false.
  - Con la tienda apagada, el negocio desaparece de `/stores/nearby`, `/search/*` y el catálogo.
  - Con servicios apagado, el perfil queda inactivo, sin borrarse.
- `/api/professionals/me**` es solo para ADMIN y el perfil trae `adminId`.
  - El `PUT` no acepta foto ni teléfono: salen de la cuenta del admin.
  - `displayName` es opcional: si va vacío, se muestra el nombre del negocio.
  - `latitude`/`longitude` son opcionales y van juntos. Si van, actualizan la ubicación del negocio; si no van y el negocio no tiene ubicación, responde 400.
  - El `PUT` activa SERVICIOS solo. El front refresca el menú con `refreshBusinessModules()`.
  - `DELETE /me` apaga SERVICIOS; responde 409 si la tienda también está apagada.
- `/me/services` y `/api/services` son la misma tabla (`services_offered`).
  - `priceFrom` es obligatorio y mayor a 0; `priceUnit` acepta HOUR, JOB o VISIT.
  - `DELETE` hace borrado suave.
  - En el menú hay un solo enlace, "Servicios y cupones" (`/servicios`): va en el grupo Servicios si ese módulo está activo, y si no, en Catálogo.
- `GET /api/hires/incoming`, accept, reject y complete son de ADMIN; `/hires/my`, contratar y reseñar son de CLIENT.
  - `GET /hires/{id}` y `cancel` sirven para los dos roles. `cancelledBy` puede ser CLIENT o PROFESSIONAL.
- Las notificaciones del negocio llegan por `/api/notification`: CONTRATACION_NUEVA, RESENA_RECIBIDA y CONTRATACION_CANCELADA cuando cancela el cliente.
- `GET /api/professionals/me/dashboard?from=&to=`: por defecto los últimos 30 días y máximo 366. Trae un punto por día y el top 5 de servicios.
- Cuentas demo (contraseña `demo1234`):
  - Negocios de servicios (admin con la tienda apagada): `plomero@`, `electricista@`, `profe-mate@`… `@demo.local`.
  - Tiendas: `deportes@`, `cocina@`… `@demo.local`.
  - Cliente: `cliente@demo.local`.
