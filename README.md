<div align="center">

<img src="docs/readme/banner.svg" width="100%" alt="BizAdmin frontend: panel para vendedores y tienda para clientes de BizShop, marketplace colombiano multivendedor. Next.js 16.2, React 19.2, TypeScript 5.7, Tailwind 4, pnpm.">

<p>
  <a href="#puesta-en-marcha">Empezar</a> &nbsp;|&nbsp;
  <a href="#arquitectura">Arquitectura</a> &nbsp;|&nbsp;
  <a href="#cupones">Cupones</a> &nbsp;|&nbsp;
  <a href="#perfil-y-contrasena">Perfil y contraseña</a> &nbsp;|&nbsp;
  <a href="#verificacion">Verificación</a> &nbsp;|&nbsp;
  <a href="#despliegue">Despliegue</a>
</p>

</div>

<hr>

<h2>Qué hay adentro</h2>

<img src="docs/readme/features.svg" width="100%" alt="Panel del vendedor: dashboard con ventas y rankings, inventario con vista previa, ventas y resumen de clientes, cupones públicos o exclusivos, segunda mano, perfil y color de interfaz. Tienda del cliente: catálogo de varios vendedores, carrito y checkout con cupón, reseñas, mis compras con paginación, tarjetas vinculadas y cambio de contraseña.">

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
    <td><code>BACKEND_API_URL</code></td>
    <td><code>next.config.mjs</code> (rewrites, solo servidor)</td>
    <td><code>https://bizadmin.duckdns.org</code><br>backend local: <code>http://localhost:8081</code></td>
  </tr>
  <tr>
    <td><code>NEXT_PUBLIC_API_URL</code></td>
    <td><code>lib/config.ts</code></td>
    <td><b>No definir.</b> Fallback heredado que se expone en el bundle.</td>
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
  cupones/, segunda-mano/, configuracion/   → admin (vendedor)
  portal/                                   → tienda: catálogo, producto/[id], compras, configuración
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
  con <code>BACKEND_API_URL</code> definido en Production.<br>
  <b>API:</b> <a href="https://bizadmin.duckdns.org">bizadmin.duckdns.org</a>
</p>

<hr>

<p align="center"><sub>Hecho en Colombia con Next.js</sub></p>
