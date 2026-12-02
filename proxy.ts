import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // Tokens de sesión
  const adminToken = request.cookies.get('biz-admin-token')
  const customerToken = request.cookies.get('biz-customer-token')

  // NUEVO: si viene un token de Google OAuth2 en la URL, dejar pasar
  // aunque todavía no exista la cookie (se va a crear del lado del cliente)
  // Vuelta del login con Google: ?code= (canje, V19) o el ?token= viejo.
  const hasOAuthToken = request.nextUrl.searchParams.has('token') || request.nextUrl.searchParams.has('code')

  // La página de login es pública para todos
  const isLoginRoute = pathname.startsWith('/login')
  const isGoogleOAuthStart = pathname.startsWith('/oauth2/authorization/')

  if (pathname.startsWith('/uploads')) {
    return NextResponse.next()
  }

  // Olvidé mi contraseña / restablecer / verificar correo: públicas, con o sin sesión (el enlace llega por correo).
  if (pathname.startsWith('/forgot-password') || pathname.startsWith('/reset-password') || pathname.startsWith('/verify-email')) {
    return NextResponse.next()
  }

  // El inicio de Google OAuth debe llegar al backend sin exigir una sesión previa.
  if (isGoogleOAuthStart) {
    return NextResponse.next()
  }

  // --- Rutas del Portal de Clientes (/portal) ---
  if (pathname.startsWith('/portal')) {
    if (!customerToken && !hasOAuthToken) {   // CAMBIO: agregado !hasOAuthToken
      return NextResponse.redirect(new URL('/login', request.url))
    }
    return NextResponse.next()
  }

  // --- Rutas del Admin (todo lo demás excepto login) ---
  if (!isLoginRoute) {
    if (!adminToken && !hasOAuthToken) {      // CAMBIO: agregado !hasOAuthToken
      return NextResponse.redirect(new URL('/login', request.url))
    }
    return NextResponse.next()
  }

  if (adminToken && isLoginRoute) {
    return NextResponse.redirect(new URL('/', request.url))
  }

  if (customerToken && isLoginRoute) {
    return NextResponse.redirect(new URL('/portal', request.url))
  }

  return NextResponse.next()
}

// Configurar en qué rutas debe ejecutarse este middleware
export const config = {
  matcher: [
    '/((?!api|dashboard-controller|uploads|_next/static|_next/image|favicon.ico|.*\\.png|.*\\.svg|.*\\.jpg|.*\\.jpeg|.*\\.webp|.*\\.gif).*)',
  ],
}
