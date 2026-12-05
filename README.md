<div align="center">

<img src="docs/readme/banner.svg" width="100%" alt="BizAdmin frontend: panel para vendedores y tienda para clientes de BizShop, marketplace colombiano multivendedor. Next.js 16.2, React 19.2, TypeScript 5.7, Tailwind 4, pnpm.">

<p>
  <a href="#puesta-en-marcha">Empezar</a> &nbsp;|&nbsp;
  <a href="#arquitectura">Arquitectura</a> &nbsp;|&nbsp;
  <a href="#cupones">Cupones</a> &nbsp;|&nbsp;
  <a href="#perfil-y-contrasena">Perfil y contraseña</a> &nbsp;|&nbsp;
  <a href="#ventas-y-metricas">Ventas y métricas</a> &nbsp;|&nbsp;
  <a href="#servicios">Servicios y profesionales</a> &nbsp;|&nbsp;
  <a href="#verificacion">Verificación</a> &nbsp;|&nbsp;
  <a href="#despliegue">Despliegue</a>
</p>

</div>

<hr>

<h2>Qué hay adentro</h2>

<img src="docs/readme/features.svg" width="100%" alt="Panel del negocio (tienda, servicios o los dos): dashboard con ventas y rankings, inventario, ventas, clientes y segunda mano, cupones, dashboard de servicios, contrataciones recibidas, perfil de servicios, módulos y color de interfaz. Tienda del cliente: catálogo de varios vendedores, carrito y checkout con cupón, reseñas, mis compras, tiendas cerca con Google Maps, profesionales cerca, mis contrataciones, tarjetas y contraseña.">

<h2 id="puesta-en-marcha">Puesta en marcha</h2>

<pre><code>pnpm install               # solo pnpm (hay pnpm-lock.yaml)
cp .env.example .env.local
pnpm dev                   # http://localhost:3000</code></pre>

<table width="100%">
  <tr>
    <td>
      <b>Importante:</b> en la VM la API escucha en el puerto <code>8081</code> detrás de nginx.
      <b>Nunca uses <code>:8080</code></b>, ese puerto es de otro servicio.
    </td>
  </tr>
</table>

<h3>Variables de entorno</h3>

<table width="100%">
  <tr>
    <th align="left">Variable</th>
    <th align="left">Dónde se usa</th>
    <th align="left">Valor</th>
  </tr>
  <tr>
    <td><code>NEXT_PUBLIC_BACKEND_URL</code></td>
    <td><b>Única</b> para todo el front: rewrites de <code>next.config.mjs</code>, login con Google y <code>BACKEND_URL</code> de <code>lib/config.ts</code></td>
    <td>Local: <code>http://localhost:8081</code><br>VM: <code>https://bizadmin.duckdns.org</code><br>Al cambiarla: reiniciar <code>pnpm dev</code> y cerrar sesión</td>
  </tr>
  <tr>
    <td><code>BACKEND_API_URL</code> / <code>NEXT_PUBLIC_API_URL</code></td>
    <td><code>next.config.mjs</code></td>
    <td>Nombres viejos con el mismo efecto. No definir más de uno.</td>
  </tr>
  <tr>
    <td><code>NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME</code></td>
    <td><code>lib/services/cloudinaryService.ts</code></td>
    <td>Opcional</td>
  </tr>
  <tr>
    <td><code>NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET</code></td>
    <td><code>lib/services/cloudinaryService.ts</code></td>
    <td>Opcional</td>
  </tr>
</table>

<p>Sin ninguna URL definida: <code>https://bizadmin.duckdns.org</code> en producción y <code>http://localhost:8081</code> en desarrollo.</p>

<h2 id="arquitectura">Arquitectura</h2>

<p>
  Todo se renderiza en el cliente. El navegador llama a <code>/api/...</code> en el <b>mismo origen</b>
  y Next.js reenvía al backend: sin CORS y sin la URL del backend en el bundle.
</p>

<img src="docs/readme/architecture.svg" width="100%" alt="Navegador llama a /api en el mismo origen; Next.js reenvía por HTTPS a nginx en bizadmin.duckdns.org; nginx pasa al puerto 8081 de la API Spring Boot.">

<details>
<summary><b>Estructura de carpetas</b></summary>

<pre><code>app/
  page.tsx, ventas/, inventario/, clientes/,
  cupones/, segunda-mano/, servicios/,
  configuracion/                            → admin con módulo Tienda
  dashboard-servicios/, perfil-profesional/,
  contrataciones-recibidas/                 → admin con módulo Servicios
  portal/                                   → tienda (solo consumidores): catálogo, compras,
                                              profesionales/, contrataciones/, configuración
  login/, auth/google/callback/             → correo/contraseña y Google OAuth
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
proxy.ts             → protege rutas según el rol (admin / cliente)</code></pre>

</details>

<h3>Reglas del código</h3>

<table width="100%">
  <tr>
    <th align="left" width="30%">Regla</th>
    <th align="left">Qué significa</th>
  </tr>
  <tr>
    <td><b>El backend es la fuente de verdad</b></td>
    <td>El front no calcula descuentos ni valida cupones.</td>
  </tr>
  <tr>
    <td><b>Sin polling</b></td>
    <td>Se consulta la API al cargar la página y justo después de una acción.</td>
  </tr>
  <tr>
    <td><b>Sin caché en el navegador</b></td>
    <td>No se guardan carrito, compras, cupón aplicado ni catálogo.</td>
  </tr>
  <tr>
    <td><b>Errores del backend</b></td>
    <td>Llegan como <code>{ timestamp, status, error, message, path }</code> y se muestra <code>message</code> tal cual.</td>
  </tr>
</table>

<h2 id="cupones">Cupones</h2>

<img src="docs/readme/coupons.svg" width="100%" alt="Cupón público: sin clientes asignados, cualquiera con el código lo usa una vez. Cupón exclusivo: con al menos un cliente asignado, solo ellos lo usan hasta su usageLimit. Asignar o enviar un cupón público lo vuelve exclusivo.">

<p>
  Si el backend rechaza el cupón en el checkout (<code>403</code> / <code>409</code>), el motivo aparece en rojo
  junto al cupón y el cliente vuelve al resumen para quitarlo o cambiarlo.
</p>

<p>Detalle completo en <a href="docs/cupones.md"><code>docs/cupones.md</code></a>.</p>

<h2 id="perfil-y-contrasena">Perfil y contraseña</h2>

<table width="100%">
  <tr>
    <th align="left">Acción</th>
    <th align="left">Endpoint</th>
    <th align="left">Servicio</th>
    <th align="left">Errores</th>
  </tr>
  <tr>
    <td>Perfil del cliente</td>
    <td><code>PATCH /api/client/modify</code></td>
    <td><code>updateClientProfile</code></td>
    <td>400 nombre vacío<br>409 email repetido</td>
  </tr>
  <tr>
    <td>Contraseña del cliente</td>
    <td><code>PATCH /api/client/change-password</code> → <code>204</code></td>
    <td><code>changeClientPassword</code></td>
    <td>400 con el motivo</td>
  </tr>
  <tr>
    <td>Perfil del admin</td>
    <td><code>PATCH /api/user/modify</code></td>
    <td><code>updateAdminProfile</code></td>
    <td>409 email repetido</td>
  </tr>
  <tr>
    <td>Verificar correo (registro sin sesión; login sin verificar = 403)</td>
    <td><code>POST /api/auth/verify-email</code> → <code>204</code><br><code>POST /api/auth/resend-verification</code> → <code>202</code></td>
    <td><code>verifyEmail</code> / <code>resendVerification</code></td>
    <td>Página <code>/verify-email?token=</code>; aviso con "Reenviar enlace" en el login</td>
  </tr>
  <tr>
    <td>Login con Google (canje del código)</td>
    <td><code>POST /api/auth/oauth2/exchange</code> <code>{ code }</code></td>
    <td><code>resolveOAuthLogin</code> (<code>lib/auth/oauth.ts</code>)</td>
    <td>401 código usado o vencido (60 s); respaldo con <code>?token=</code> mientras el backend lo mande</td>
  </tr>
  <tr>
    <td>Renovar sesión / cerrar sesión</td>
    <td><code>POST /api/auth/refresh</code> <code>{ refreshToken }</code><br><code>POST /api/auth/logout</code></td>
    <td><code>refreshSession</code> (<code>lib/api/httpClient.ts</code>), <code>logout</code></td>
    <td>Ante un 401 (o token vencido) renueva una vez y repite; el refresh rota (una renovación a la vez, Web Locks entre pestañas)</td>
  </tr>
  <tr>
    <td>Campanita (admin / cliente)</td>
    <td><code>/api/notification</code> · <code>/api/client-notification</code>: <code>/stream</code>, <code>?limit=&amp;sinceId=</code>, <code>/unread-count</code>, <code>/{id}/read</code>, <code>/read-all</code></td>
    <td><code>useNotifications(audience)</code> + <code>NotificationBell</code></td>
    <td>Tipos en <code>lib/notification-types.ts</code></td>
  </tr>
  <tr>
    <td>Olvidé mi contraseña (admin y cliente, público)</td>
    <td><code>POST /api/auth/forgot-password</code> → <code>202</code><br><code>POST /api/auth/reset-password</code> → <code>204</code></td>
    <td><code>requestPasswordReset</code> / <code>resetPassword</code></td>
    <td>Páginas <code>/forgot-password</code> y <code>/reset-password?token=</code>; 400 enlace inválido o vencido (30 min)</td>
  </tr>
  <tr>
    <td>Ubicación de la tienda</td>
    <td><code>PUT /api/user/location</code><br><code>DELETE /api/user/location</code></td>
    <td><code>updateStoreLocation</code> / <code>deleteStoreLocation</code></td>
    <td>400 lat/lng faltantes</td>
  </tr>
  <tr>
    <td>Tiendas cercanas (público)</td>
    <td><code>GET /api/stores/nearby?lat=&amp;lng=&amp;radiusKm=&amp;limit=</code></td>
    <td><code>fetchNearbyStores</code></td>
    <td>400 radio &gt; 100 o limit &gt; 50</td>
  </tr>
  <tr>
    <td>Foto del admin</td>
    <td><code>PATCH /api/user/upload-profile</code> (multipart)</td>
    <td><code>uploadProfilePhoto</code></td>
    <td>&mdash;</td>
  </tr>
</table>

<details>
<summary><b>Detalles</b></summary>

<ul>
  <li><b>Cliente <code>/modify</code>:</b> <code>{ fullName, email, phone, address, colorTypes }</code>. La contraseña <b>no</b> viaja aquí; el backend la ignora.</li>
  <li><b>Admin <code>/modify</code>:</b> <code>{ fullName, email, phone, businessName, colorTypes }</code>.</li>
  <li><b>Cambiar contraseña</b> (<code>/portal/configuracion</code> → Seguridad) es una acción aparte de "Guardar perfil". Valida que las dos contraseñas nuevas coincidan, muestra el error del backend debajo del formulario y limpia los campos con <code>204</code>.</li>
  <li>Los errores de contraseña son <b>400</b> (no 401), así <code>fetchClient</code> no cierra la sesión.</li>
  <li>La foto del admin solo se guarda con <code>upload-profile</code>. No hay endpoint para borrarla: "Eliminar foto" la quita solo del navegador.</li>
</ul>

</details>

<h2 id="ventas-y-metricas">Ventas, historial y métricas</h2>

<table width="100%">
  <tr>
    <th align="left">Acción</th>
    <th align="left">Endpoint</th>
    <th align="left">Servicio</th>
    <th align="left">Notas</th>
  </tr>
  <tr>
    <td>Ventas del admin</td>
    <td><code>GET /api/sales-items/*</code></td>
    <td><code>fetchSalesItems*</code></td>
    <td>Incluye segunda mano: <code>saleType</code> = <code>NEW</code> | <code>SECOND_HAND</code></td>
  </tr>
  <tr>
    <td>Historial del cliente</td>
    <td><code>GET /api/client/user-payments</code></td>
    <td><code>fetchClientHistoryPage</code></td>
    <td>Igual, con <code>saleType</code></td>
  </tr>
  <tr>
    <td>Comprar segunda mano (cliente)</td>
    <td><code>POST /api/sh-sale/purchase</code></td>
    <td><code>purchaseSecondHand</code> (<code>components/portal/sh-buy-panel.tsx</code>)</td>
    <td>Tarjeta activa (402)<br>Cupón SH opcional, debe cubrir todo el carrito</td>
  </tr>
  <tr>
    <td>Cancelar compra (cliente, 24 h)</td>
    <td><code>POST /api/sale/{id}/cancel</code><br><code>POST /api/sh-sale/{id}/cancel</code></td>
    <td><code>cancelSale(saleId, saleType)</code></td>
    <td>403 fuera de plazo<br>409 ya cancelada</td>
  </tr>
  <tr>
    <td>Dashboard, rankings, Excel/PDF</td>
    <td><code>?from=yyyy-MM-dd&amp;to=yyyy-MM-dd</code></td>
    <td><code>DateRange</code> en <code>adminService</code></td>
    <td>Opcional; ambos días incluidos</td>
  </tr>
</table>

<ul>
  <li>Los ids se repiten entre ventas nuevas y de segunda mano: las listas usan <code>saleKey(saleType, id)</code> (<code>lib/sale-type.ts</code>) como key y se muestran como <code>VEN-001</code> / <code>SH-001</code>.</li>
  <li>Sin periodo, el dashboard muestra el año en curso y los rankings y reportes todo el histórico. El periodo solo se aplica con las dos fechas; la gráfica etiqueta cada mes con <code>monthName</code> + <code>year</code>.</li>
</ul>

<h2 id="servicios">Servicios y profesionales</h2>

<p>
  Cada negocio (admin) elige en <b>Configuración → Qué maneja tu negocio</b> si tiene <b>Tienda</b>, <b>Servicios</b> o los dos (al menos uno).
  El menú muestra solo lo activo y redirige si se entra a un módulo apagado. Ofrecer servicios usa la misma cuenta del admin
  (foto, teléfono, ubicación), así no se duplican datos. La tienda (<code>/portal</code>) es <b>solo para consumidores</b>.
</p>

<table width="100%">
  <tr>
    <th align="left">Acción</th>
    <th align="left">Endpoint</th>
    <th align="left">Dónde</th>
  </tr>
  <tr>
    <td>Módulos del negocio (admin)</td>
    <td><code>GET /api/user/admin</code> (<code>storeEnabled</code>, <code>servicesEnabled</code>), <code>PATCH /api/user/business-modules</code></td>
    <td><code>components/dashboard/business-modules-card.tsx</code>, <code>app-sidebar.tsx</code></td>
  </tr>
  <tr>
    <td>Perfil de servicios (admin)</td>
    <td><code>GET/PUT/DELETE /api/professionals/me</code>, <code>/me/services</code></td>
    <td><code>app/perfil-profesional</code></td>
  </tr>
  <tr>
    <td>Dashboard de servicios (admin)</td>
    <td><code>GET /api/professionals/me/dashboard?from=&amp;to=</code></td>
    <td><code>app/dashboard-servicios</code></td>
  </tr>
  <tr>
    <td>Contrataciones recibidas (admin)</td>
    <td><code>GET /api/hires/incoming</code>, <code>/{id}/accept</code>, <code>/reject</code>, <code>/complete</code>, <code>/cancel</code></td>
    <td><code>app/contrataciones-recibidas</code></td>
  </tr>
  <tr>
    <td>Servicios y cupones (admin)</td>
    <td><code>/api/services</code> (misma tabla que <code>/me/services</code>), <code>/api/services-cupons</code></td>
    <td><code>app/servicios</code></td>
  </tr>
  <tr>
    <td>Buscar profesionales y contratar (cliente)</td>
    <td><code>GET /api/professionals/nearby</code>, <code>/{id}</code>, <code>POST /api/professionals/{id}/hires</code></td>
    <td><code>app/portal/profesionales</code></td>
  </tr>
  <tr>
    <td>Mis contrataciones (cliente)</td>
    <td><code>GET /api/hires/my</code>, <code>/{id}/cancel</code>, <code>/{id}/review</code></td>
    <td><code>app/portal/contrataciones</code></td>
  </tr>
  <tr>
    <td>Servicios de una tienda (cliente)</td>
    <td><code>GET /api/services/catalog/{ownerId}</code> (público) + <code>GET /api/services-cupons/assignments/my</code></td>
    <td><code>components/portal/store-services.tsx</code></td>
  </tr>
</table>

<p>
  Servicios en <code>lib/services/professionalService.ts</code>, <code>hireService.ts</code> y <code>serviceOfferedService.ts</code>.
  Las tiendas cercanas y "Buscar un producto cerca" muestran <b>Cómo llegar con Google Maps</b> (<code>googleMapsUrl</code> del backend).
  Detalle completo en <a href="docs/servicios-y-modulos.md"><code>docs/servicios-y-modulos.md</code></a>.
</p>

<h2 id="verificacion">Verificación</h2>

<pre><code>pnpm exec tsc --noEmit   # tipos
pnpm build               # build de producción</code></pre>

<table width="100%">
  <tr>
    <td>
      <b>Ojo:</b> <code>next.config.mjs</code> tiene <code>typescript.ignoreBuildErrors: true</code>, así que
      <b><code>tsc</code> es el chequeo de tipos que cuenta</b>. ESLint no está configurado (<code>pnpm lint</code> falla)
      y aún no hay tests automáticos.
    </td>
  </tr>
</table>

<h2 id="despliegue">Despliegue</h2>

<p>
  <b>Vercel:</b> <a href="https://application-biz-admin.vercel.app">application-biz-admin.vercel.app</a>,
  con <code>NEXT_PUBLIC_BACKEND_URL</code> (o el nombre viejo <code>BACKEND_API_URL</code>) definido en Production.<br>
  <b>API:</b> <a href="https://bizadmin.duckdns.org">bizadmin.duckdns.org</a>
</p>

<hr>

<p align="center"><sub>Hecho en Colombia con Next.js</sub></p>
