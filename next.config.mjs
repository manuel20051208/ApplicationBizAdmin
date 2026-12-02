/** @type {import('next').NextConfig} */

// ÚNICA fuente del backend para TODO el front: rewrites (/api, /sale, /dashboard-controller,
// /uploads), login con Google y llamadas directas del navegador. Se resuelve aquí una sola vez y
// se inyecta al bundle como NEXT_PUBLIC_BACKEND_URL (ver `env` abajo), así el login y los datos
// nunca pueden ir a backends distintos.
// Variable: NEXT_PUBLIC_BACKEND_URL. BACKEND_API_URL y NEXT_PUBLIC_API_URL quedan solo como nombres
// viejos (mismo efecto) para no romper Vercel mientras se renombra.
// Sin ninguna: producción → bizadmin.duckdns.org; desarrollo → localhost:8081 (el 8080 es de otro servicio).
const BACKEND = (
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.BACKEND_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "production" ? "https://bizadmin.duckdns.org" : "http://localhost:8081")
).replace(/\/+$/, "");

const nextConfig = {
  // El navegador ve exactamente el mismo backend que usan los rewrites.
  env: {
    NEXT_PUBLIC_BACKEND_URL: BACKEND,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  turbopack: {
    root: process.cwd(),
  },
  images: {
    unoptimized: true,
  },
  // Caché de router agresivo: las páginas visitadas se sirven del cache client-side
  experimental: {
    staleTimes: {
      dynamic: 60,  // Páginas dinámicas se cachean 60s en el router client
      static: 300,  // Páginas estáticas se cachean 5 min
    },
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${BACKEND}/api/:path*`,
      },
      {
        source: "/sale/:path*",
        destination: `${BACKEND}/sale/:path*`,
      },
      {
        source: "/dashboard-controller/:path*",
        destination: `${BACKEND}/dashboard-controller/:path*`,
      },
      {
        source: "/uploads/:path*",
        destination: `${BACKEND}/uploads/:path*`,
      },
      {
        source: "/api/auth/:path*",
        destination: `${BACKEND}/api/auth/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        // Imágenes de productos servidas vía el proxy hacia el backend.
        // Cache corto en navegador + largo en CDN, con revalidación en background.
        source: "/uploads/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
          },
        ],
      },
      {
        // Iconos/favicon: no llevan hash en el nombre pero cambian muy rara vez.
        source: "/(apple-icon|icon|icon-light-32x32|icon-dark-32x32)\\.(png|svg)$",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=86400",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
