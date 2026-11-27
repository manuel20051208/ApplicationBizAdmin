<div align="center">

# 🛍️ BizAdmin · Frontend

**Panel para vendedores y tienda para clientes de BizShop**<br>
Marketplace colombiano multivendedor — un carrito, muchos vendedores.

[![Next.js](https://img.shields.io/badge/Next.js-16.2-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19.2-149ECA?style=for-the-badge&logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![pnpm](https://img.shields.io/badge/pnpm-only-F69220?style=for-the-badge&logo=pnpm&logoColor=white)](https://pnpm.io)

[![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel)](https://application-biz-admin.vercel.app)
[![API](https://img.shields.io/badge/API-bizadmin.duckdns.org-6DB33F?style=flat-square&logo=springboot&logoColor=white)](https://bizadmin.duckdns.org)
![Moneda](https://img.shields.io/badge/Moneda-COP%20🇨🇴-FCD116?style=flat-square)

[🚀 Empezar](#-puesta-en-marcha) ·
[🏗️ Arquitectura](#️-arquitectura) ·
[🎟️ Cupones](#️-cupones) ·
[🔐 Perfil y contraseña](#-perfil-y-contraseña) ·
[✅ Verificación](#-verificación)

</div>

---

## ✨ Qué hay adentro

<table>
<tr>
<td width="50%" valign="top">

### 🧑‍💼 Panel del vendedor
- 📊 Dashboard con ventas y rankings
- 📦 Inventario con vista previa de la tienda
- 🧾 Ventas y resumen de clientes
- 🎟️ Cupones públicos o exclusivos
- ♻️ Productos de segunda mano
- ⚙️ Perfil, foto y color de interfaz

</td>
<td width="50%" valign="top">

### 🛒 Tienda del cliente
- 🏬 Catálogo de varios vendedores
- 🛍️ Carrito y checkout con cupón
- ⭐ Reseñas de productos
- 📜 Mis compras con paginación
- 💳 Tarjetas vinculadas
- 🔑 Cambio de contraseña

</td>
</tr>
</table>

---

## 🚀 Puesta en marcha

```bash
pnpm install               # 👈 solo pnpm (hay pnpm-lock.yaml)
cp .env.example .env.local
pnpm dev                   # 🌐 http://localhost:3000
```

> [!IMPORTANT]
> En la VM la API escucha en el puerto **8081** detrás de nginx. **Nunca uses `:8080`**: ese puerto es de otro servicio.

### 🔧 Variables de entorno

| Variable | Dónde se usa | Valor |
| :-- | :-- | :-- |
| `BACKEND_API_URL` | `next.config.mjs` (rewrites, solo servidor) | `https://bizadmin.duckdns.org` · backend local: `http://localhost:8081` |
| `NEXT_PUBLIC_API_URL` | `lib/config.ts` | 🚫 **No definir.** Fallback heredado que se expone en el bundle |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | `lib/services/cloudinaryService.ts` | Opcional |
| `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` | `lib/services/cloudinaryService.ts` | Opcional |

Sin ninguna URL definida: `https://bizadmin.duckdns.org` en producción y `http://localhost:8081` en desarrollo.

---

## 🏗️ Arquitectura

Todo se renderiza en el cliente. El navegador llama a `/api/...` en el **mismo origen** y Next.js reenvía al backend: sin CORS y sin la URL del backend en el bundle.

```mermaid
flowchart LR
    U([👤 Navegador]) -->|/api/...| N[▲ Next.js<br/>rewrites]
    N -->|HTTPS| X[🛡️ nginx<br/>bizadmin.duckdns.org]
    X -->|:8081| A[(🍃 API Spring Boot)]
```

<details>
<summary><b>📁 Estructura de carpetas</b></summary>

```
app/
  page.tsx, ventas/, inventario/, clientes/,
  cupones/, segunda-mano/, configuracion/   → 🧑‍💼 admin (vendedor)
  portal/                                   → 🛒 tienda: catálogo, producto/[id], compras, configuración
  login/, auth/google/callback/             → 🔑 correo/contraseña y Google OAuth
components/
  ui/          → primitivas Radix/shadcn
  dashboard/   → layout y piezas del admin
  portal/      → header, carrito, checkout, cupones, reseñas
lib/
  api/httpClient.ts  → fetchClient: token Bearer, sesión, avisos 401/403/5xx
  api-errors.tsx     → mensajes de error y "servidor caído"
  auth/session.ts    → sesión en cookies + localStorage (expira por inactividad)
  services/*.ts      → un archivo por recurso del backend
  cart-store.tsx     → carrito en memoria
proxy.ts             → protege rutas según el rol (admin / cliente)
```

</details>

### 📏 Reglas del código

| | Regla |
| :-: | :-- |
| 🧠 | **El backend es la fuente de verdad.** El front no calcula descuentos ni valida cupones. |
| 🔕 | **Sin polling.** Se consulta la API al cargar la página y justo después de una acción. |
| 🧹 | **No se cachean** carrito, compras, cupón aplicado ni catálogo en el navegador. |
| 💬 | **Errores del backend** (`{ timestamp, status, error, message, path }`): se muestra `message` tal cual. |

---

## 🎟️ Cupones

| Tipo | Cuándo | Quién lo usa |
| :-- | :-- | :-- |
| 🌍 **Público** | Sin clientes asignados | Cualquiera con el código, **1 vez por cliente** |
| 🔒 **Exclusivo** | Con al menos un cliente asignado | Solo los asignados, hasta su `usageLimit` |

> [!NOTE]
> Asignar o enviar un cupón público lo vuelve exclusivo.

Si el backend rechaza el cupón en el checkout (**403** / **409**), el motivo aparece en rojo junto al cupón y el cliente vuelve al resumen para quitarlo o cambiarlo.

📖 Detalle completo en [`docs/cupones.md`](docs/cupones.md).

---

## 🔐 Perfil y contraseña

| Acción | Endpoint | Servicio | Errores |
| :-- | :-- | :-- | :-- |
| 👤 Perfil del cliente | `PATCH /api/client/modify` | `updateClientProfile` | 400 nombre vacío · 409 email repetido |
| 🔑 Contraseña del cliente | `PATCH /api/client/change-password` → `204` | `changeClientPassword` | 400 con el motivo |
| 🧑‍💼 Perfil del admin | `PATCH /api/user/modify` | `updateAdminProfile` | 409 email repetido |
| 🖼️ Foto del admin | `PATCH /api/user/upload-profile` (multipart) | `uploadProfilePhoto` | — |

<details>
<summary><b>Detalles</b></summary>

- **Cliente `/modify`:** `{ fullName, email, phone, address, colorTypes }`. La contraseña **no** viaja aquí; el backend la ignora.
- **Admin `/modify`:** `{ fullName, email, phone, businessName, colorTypes }`.
- **Cambiar contraseña** (`/portal/configuracion` → Seguridad) es una acción aparte de "Guardar perfil". Valida que las dos contraseñas nuevas coincidan, muestra el error del backend debajo del formulario y limpia los campos con `204`.
- Los errores de contraseña son **400** (no 401), así `fetchClient` no cierra la sesión.
- La foto del admin solo se guarda con `upload-profile`. No hay endpoint para borrarla: "Eliminar foto" la quita solo del navegador.

</details>

---

## ✅ Verificación

```bash
pnpm exec tsc --noEmit   # 🔍 tipos
pnpm build               # 📦 build de producción
```

> [!WARNING]
> `next.config.mjs` tiene `typescript.ignoreBuildErrors: true`, así que **`tsc` es el chequeo de tipos que cuenta**. ESLint no está configurado (`pnpm lint` falla) y aún no hay tests automáticos.

---

## ☁️ Despliegue

**Vercel** → [application-biz-admin.vercel.app](https://application-biz-admin.vercel.app), con `BACKEND_API_URL` definido en Production.

<div align="center">

---

Hecho en 🇨🇴 con ☕ y Next.js

</div>
