# Graph Report - C:\Users\manue\Downloads\ApplicationBizAdmin  (2026-11-29)

## Corpus Check
- 136 files · ~95,622 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 871 nodes · 2549 edges · 58 communities (37 shown, 21 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 13 edges (avg confidence: 0.83)
- Token cost: 78,760 input · 0 output

## Community Hubs (Navigation)
- Auth Rutas y JWT
- OAuth Google Portal
- Admin UI y Clientes
- Ventas en Proceso
- Color de Acento
- Cupones Admin
- Inventario
- Layout Raíz
- Login y Errores API
- Dashboard Admin
- Configuración Cliente
- Skeletons de Carga
- Catálogo Portal
- Tienda y Carrito
- Detalle de Producto
- Prueba Social
- Mis Reseñas
- Config shadcn
- Sidebar Admin
- Prefetch Admin
- Gráficas Dashboard
- Cuenta Regresiva Cupón
- Animación al Carrito
- Sesión y Actividad
- Carrusel UI
- Toast Compra Social
- Caché API
- Compresión de Imágenes
- Reseñas Legacy
- Servicio Admin
- Tipos Next
- Config Next
- Scripts del Paquete
- Dependencias Base
- Radix AlertDialog
- Radix Avatar
- Radix Dialog
- Radix Label
- Radix ScrollArea
- Radix Select
- Radix Separator
- Radix Slot
- Radix Switch
- Radix Tooltip
- Embla Carousel
- next-themes
- React DOM
- tailwind-merge
- Tooling Tailwind
- Config PostCSS
- Proxy de Roles
- Config TypeScript
- Workspace pnpm
- CI/CD y Docs
- Flujo Checkout Cupones

## God Nodes (most connected - your core abstractions)
1. `cn()` - 131 edges
2. `fetchClient()` - 91 edges
3. `getStoredUser()` - 49 edges
4. `Button()` - 25 edges
5. `ProductoPage()` - 24 edges
6. `formatCurrency()` - 24 edges
7. `CuponesPage()` - 22 edges
8. `AppSidebar()` - 22 edges
9. `couponError()` - 20 edges
10. `ConfiguracionClientePage()` - 19 edges

## Surprising Connections (you probably didn't know these)
- `changeClientPassword (PATCH /api/client/change-password)` --semantically_similar_to--> `handleForbidden option on fetchClient`  [INFERRED] [semantically similar]
  README.md → docs/cupones.md
- `DialogOverlay()` --calls--> `cn()`  [EXTRACTED]
  components/ui/dialog.tsx → lib/utils.ts
- `DropdownMenuCheckboxItem()` --calls--> `cn()`  [EXTRACTED]
  components/ui/dropdown-menu.tsx → lib/utils.ts
- `DropdownMenuRadioItem()` --calls--> `cn()`  [EXTRACTED]
  components/ui/dropdown-menu.tsx → lib/utils.ts
- `DropdownMenuLabel()` --calls--> `cn()`  [EXTRACTED]
  components/ui/dropdown-menu.tsx → lib/utils.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **allowBuilds Configuration** — pnpm_workspace_workspace, pnpm_workspace_sharp [EXTRACTED 1.00]
- **Coupon checkout error handling flow** — docs_cupones_store_checkout_bar, docs_cupones_purchase, docs_cupones_purchaseerror, docs_cupones_iscouponpurchaseerror, readme_fetchclient, docs_cupones_handle_forbidden [EXTRACTED 1.00]
- **Verification and deploy pipeline** — _github_workflows_ci_cd_ci_job, _github_workflows_ci_cd_deploy_job, agents_standard_verification, agents_pnpm_only_policy, readme_vercel_deployment [INFERRED 0.85]
- **Browser to backend request path** — readme_fetchclient, readme_same_origin_api_proxy, readme_backend_api_url, readme_spring_boot_api [INFERRED 0.85]

## Communities (58 total, 21 thin omitted)

### Community 6 - "Auth Rutas y JWT"
Cohesion: 0.15
Nodes (21): LEGACY_USER_STORAGE_KEY, ADMIN_SESSION_KEY, CLIENT_SESSION_KEY, ACTIVE_ROLE_KEY, ADMIN_COOKIE, CLIENT_COOKIE, SESSION_INACTIVITY_MS, SESSION_COOKIE_MAX_AGE_SEC (+13 more)

### Community 8 - "OAuth Google Portal"
Cohesion: 0.15
Nodes (15): GoogleCallbackContent(), parseJwtPayload(), GoogleCallbackClient(), Notification, useNotifications(), parseJwtPayload(), useGoogleOAuthCallback(), AuthRole (+7 more)

### Community 0 - "Admin UI y Clientes"
Cohesion: 0.06
Nodes (91): Customer, UserProfile, PRODUCT_CATEGORIES, StorePreviewPayload, Role, SIZE_OPTIONS, SORT_OPTIONS, statusConfig (+83 more)

### Community 11 - "Ventas en Proceso"
Cohesion: 0.14
Nodes (19): ClientesPage(), SaleGroup, ProcessedSale, completedStates, normalizeState(), stateConfig(), formatDate(), VentasEnProcesoPage() (+11 more)

### Community 13 - "Color de Acento"
Cohesion: 0.20
Nodes (16): ConfiguracionPage(), ACCENT_OPTIONS, AccentId, ColorTypes, ACCENT_TO_COLOR_TYPE, COLOR_TYPE_TO_ACCENT, accentIdFromColorType(), AccentContext (+8 more)

### Community 2 - "Cupones Admin"
Cohesion: 0.08
Nodes (58): formatDate(), isExpired(), CuponesPage(), PortalSegundaManoPage(), SegundaManoPage(), ShImages(), DropdownMenu(), DropdownMenuTrigger() (+50 more)

### Community 12 - "Inventario"
Cohesion: 0.14
Nodes (18): InventarioPage(), StorePreviewDialog(), CartSheet(), resolveMediaUrl(), getProfilePhotoUrl(), PageResponse, fetchAllProductsWithImages(), fetchProductById() (+10 more)

### Community 25 - "Layout Raíz"
Cohesion: 0.21
Nodes (6): _geist, _geistMono, metadata, SpeculationRules(), ThemeProvider(), Toaster()

### Community 9 - "Login y Errores API"
Cohesion: 0.14
Nodes (21): LoginPage(), GATEWAY_STATUSES, isNetworkOrApiDown(), isBackendUnreachableResponse(), readBackendMessage(), getLoginErrorMessage(), getRegisterErrorMessage(), getNetworkErrorMessage() (+13 more)

### Community 14 - "Dashboard Admin"
Cohesion: 0.16
Nodes (13): parseJwtPayload(), GoogleCallbackAdmin(), RevenueChart, RankingEntry, getInitials(), RankingCard(), DashboardContent(), RecentSalesTableProps (+5 more)

### Community 3 - "Configuración Cliente"
Cohesion: 0.13
Nodes (27): ConfigTabId, ConfiguracionClientePage(), colorTypeFromAccent(), toHttps(), ClientsSummaryView, ClientsSummaryPage, normalizeClientsPage(), fetchClientsSummaryPage() (+19 more)

### Community 4 - "Skeletons de Carga"
Cohesion: 0.10
Nodes (21): SidebarContextProps, SidebarContext, useSidebar(), Sidebar(), SidebarRail(), SidebarInput(), SidebarSeparator(), SidebarGroupAction() (+13 more)

### Community 24 - "Catálogo Portal"
Cohesion: 0.22
Nodes (11): PublicationType, publicationTypes, getPublicationType(), mapWithConcurrency(), TiendaPageContent(), CartContextValue, CartContext, useCart() (+3 more)

### Community 1 - "Tienda y Carrito"
Cohesion: 0.05
Nodes (71): StoreProduct, ProductWithImages, StorePreviewPayload, CartSheetProps, CheckoutDialogProps, CheckoutDialog(), ClientCouponListProps, CouponGroup (+63 more)

### Community 26 - "Detalle de Producto"
Cohesion: 0.19
Nodes (7): formatReviewDate(), ReviewsSection(), ImageZoomProps, ImageZoom(), OfferCountdown(), ProductReview, ProductReviewSummary

### Community 29 - "Prueba Social"
Cohesion: 0.27
Nodes (8): ProductoPage(), fetchStoreDescription(), OfferInfo, getOfferForProduct(), getOfferDeadline(), getBuyersCount(), AVATAR_PALETTE, getAvatarForProduct()

### Community 19 - "Mis Reseñas"
Cohesion: 0.21
Nodes (13): formatDate(), MyReviews(), ProductReviewPage, ProductReviewRequest, readErrorDetail(), reviewError(), fetchProductReviews(), fetchProductReviewSummary() (+5 more)

### Community 15 - "Config shadcn"
Cohesion: 0.11
Nodes (17): $schema, style, rsc, tsx, tailwind, config, css, baseColor (+9 more)

### Community 27 - "Sidebar Admin"
Cohesion: 0.19
Nodes (11): navItems, Avatar(), AvatarImage(), AvatarFallback(), SidebarHeader(), SidebarFooter(), SidebarContent(), SidebarGroup() (+3 more)

### Community 30 - "Prefetch Admin"
Cohesion: 0.42
Nodes (9): AppSidebar(), warmAdminRouteCache(), warmAllAdminRoutes(), ADMIN_NAV_ROUTES, warmCache(), CACHE_KEYS, fetchClientsSummary(), fetchAllProducts() (+1 more)

### Community 20 - "Gráficas Dashboard"
Cohesion: 0.18
Nodes (10): ChartTheme, Point, MonoChartProps, defaultData, MonoRoundedLineChart(), MonoRoundedBarChart(), MonoRoundedComposedChart(), ChartVariant (+2 more)

### Community 32 - "Cuenta Regresiva Cupón"
Cohesion: 0.48
Nodes (5): CouponCountdownProps, pad(), CouponCountdown(), CouponTimeRemaining, getCouponTimeRemaining()

### Community 23 - "Sesión y Actividad"
Cohesion: 0.27
Nodes (12): ACTIVITY_EVENTS, SessionProvider(), FetchOptions, ApiError, buildUrl(), ensureValidSession(), fetchJson(), getStoredUser() (+4 more)

### Community 17 - "Carrusel UI"
Cohesion: 0.16
Nodes (16): CarouselApi, UseCarouselParameters, CarouselOptions, CarouselPlugin, CarouselProps, CarouselContextProps, CarouselContext, useCarousel() (+8 more)

### Community 28 - "Caché API"
Cohesion: 0.18
Nodes (8): CacheEntry, cache, CacheListener, listeners, notifyListeners(), cachedFetch(), invalidateCacheByPrefix(), CACHE_TTL

### Community 33 - "Compresión de Imágenes"
Cohesion: 0.60
Nodes (4): CompressOptions, loadBitmap(), closeBitmap(), compressImage()

### Community 22 - "Reseñas Legacy"
Cohesion: 0.21
Nodes (13): Review, NAMES, TEXTS, BGS, seeded(), initialsOf(), getMockReviews(), StoredReview (+5 more)

### Community 10 - "Servicio Admin"
Cohesion: 0.12
Nodes (21): AdminProfile, DashboardMonthlyData, LatestSaleItem, PageableInfo, PageSortInfo, DashboardShowLatestSales, DashboardDataResponse, fetchAdminProfile() (+13 more)

### Community 31 - "Scripts del Paquete"
Cohesion: 0.22
Nodes (8): name, version, private, scripts, dev, build, start, lint

### Community 16 - "Dependencias Base"
Cohesion: 0.12
Nodes (17): dependencies, @radix-ui/react-dropdown-menu, @radix-ui/react-dropdown-menu, @vercel/analytics, @vercel/analytics, class-variance-authority, class-variance-authority, clsx (+9 more)

### Community 18 - "Tooling Tailwind"
Cohesion: 0.12
Nodes (17): devDependencies, @tailwindcss/postcss, @tailwindcss/postcss, @types/node, @types/node, @types/react, @types/react, @types/react-dom (+9 more)

### Community 5 - "Config TypeScript"
Cohesion: 0.07
Nodes (27): compilerOptions, lib, dom, dom.iterable, esnext, allowJs, target, skipLibCheck (+19 more)

### Community 7 - "CI/CD y Docs"
Cohesion: 0.10
Nodes (23): CI/CD Workflow, CI job (typecheck + build), Deploy to Vercel (production) job, Vercel secrets (VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID), Vercel prebuilt production deploy, AGENTS.md agent rules, Obsidian project note (canonical memory), Graphify code map usage (+15 more)

### Community 21 - "Flujo Checkout Cupones"
Cohesion: 0.15
Nodes (16): Backend is the source of truth, No polling / no browser cache rules, Backend error format {timestamp,status,error,message,path}, fetchClient (lib/api/httpClient.ts), Session in cookies + localStorage (lib/auth/session.ts), proxy.ts role-based route protection, Profile and password endpoints, changeClientPassword (PATCH /api/client/change-password) (+8 more)

## Knowledge Gaps
- **194 isolated node(s):** `Customer`, `UserProfile`, `PRODUCT_CATEGORIES`, `StorePreviewPayload`, `_geist` (+189 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dependencies` connect `Dependencias Base` to `Embla Carousel`, `next-themes`, `Radix AlertDialog`, `Radix Avatar`, `Radix Dialog`, `Radix Label`, `Radix ScrollArea`, `Radix Select`, `Radix Separator`, `Radix Slot`, `Radix Switch`, `Radix Tooltip`, `Carrusel UI`, `React DOM`, `tailwind-merge`, `Scripts del Paquete`?**
  _High betweenness centrality (0.133) - this node is a cross-community bridge._
- **Why does `react` connect `Carrusel UI` to `Admin UI y Clientes`, `Skeletons de Carga`, `Dependencias Base`, `Gráficas Dashboard`, `Catálogo Portal`?**
  _High betweenness centrality (0.132) - this node is a cross-community bridge._
- **Why does `cn()` connect `Admin UI y Clientes` to `Tienda y Carrito`, `Cupones Admin`, `Skeletons de Carga`, `Carrusel UI`, `Sidebar Admin`?**
  _High betweenness centrality (0.089) - this node is a cross-community bridge._
- **What connects `Customer`, `UserProfile`, `PRODUCT_CATEGORIES` to the rest of the system?**
  _194 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Auth Rutas y JWT` be split into smaller, more focused modules?**
  _Cohesion score 0.1476923076923077 - nodes in this community are weakly interconnected._
- **Should `Admin UI y Clientes` be split into smaller, more focused modules?**
  _Cohesion score 0.057897286821705425 - nodes in this community are weakly interconnected._
- **Should `Ventas en Proceso` be split into smaller, more focused modules?**
  _Cohesion score 0.1380952380952381 - nodes in this community are weakly interconnected._