"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar"
import { toast } from "sonner"
import { formatCurrency, formatDate } from "@/lib/format"
import { TableEmptyState } from "@/components/dashboard/table-empty-state"
import { AppSidebar } from "@/components/dashboard/app-sidebar"
import { getStoredUser } from "@/lib/auth/session"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ShoppingCart, Search, TrendingUp, DollarSign, Package, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react"
import {
  fetchSalesItemsPage,
  fetchSalesItemsByClient,
  fetchSalesItemsByProduct,
  type SaleItemView,
} from "@/lib/services/saleService"
import { isSecondHand, saleCode, saleKey, saleTypeLabel } from "@/lib/sale-type"

import { useDebounce } from "@/hooks/use-debounce"

const STATUS_STYLES: Record<string, string> = {
  completada: "bg-primary/20 text-primary border-primary/30",
  pendiente: "bg-yellow-500/20 text-yellow-500 border-yellow-500/30",
  cancelada: "bg-destructive/20 text-destructive border-destructive/30",
}

function getStatusBadge(status: string | undefined) {
  if (!status) return <Badge variant="outline">Desconocido</Badge>
  const style = STATUS_STYLES[status.toLowerCase()] || "bg-secondary text-secondary-foreground"
  return (
    <Badge variant="outline" className={`${style} capitalize`}>
      {status}
    </Badge>
  )
}

export default function VentasPage() {
  const [sales, setSales] = useState<SaleItemView[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const debouncedSearchTerm = useDebounce(searchTerm, 300)
  const [loading, setLoading] = useState(true)

  const [sizePage, setSizePage] = useState(20)
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [totalElements, setTotalElements] = useState(0)
  const isSearching = debouncedSearchTerm.trim().length > 0

  const loadSales = useCallback(async () => {
    try {
      setLoading(true)
      const user = getStoredUser()

      if (!user?.id) {
        throw new Error("No hay usuario logueado")
      }

      const q = debouncedSearchTerm.trim().toLowerCase()
      if (!q) {
        const pageData = await fetchSalesItemsPage(page, sizePage)
        setSales(pageData.content)
        setTotalPages(pageData.totalPages || 1)
        setTotalElements(pageData.totalElements || 0)
        return
      }

      const [clientResults, productResults] = await Promise.allSettled([
        fetchSalesItemsByClient(q),
        fetchSalesItemsByProduct(q),
      ])

      const byClient = clientResults.status === "fulfilled" ? clientResults.value : []
      const byProduct = productResults.status === "fulfilled" ? productResults.value : []
      const seen = new Set<string>()
      const merged: SaleItemView[] = []

      for (const item of [...byClient, ...byProduct]) {
        // Los ids se repiten entre ventas nuevas y de segunda mano.
        const key = saleKey(item.saleType, item.id)
        if (!seen.has(key)) {
          seen.add(key)
          merged.push(item)
        }
      }
      setSales(merged)
      setTotalPages(1)
      setTotalElements(merged.length)
    } catch (err) {
      import("@/lib/api-errors").then(({ triggerOfflineNotification }) => {
        triggerOfflineNotification(() => loadSales())
      })
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [page, sizePage, debouncedSearchTerm])

  useEffect(() => {
    loadSales()
  }, [loadSales])

  useEffect(() => { setPage(0) }, [sizePage, debouncedSearchTerm])

  // Desde /clientes ("Compras") llega ?cliente=<nombre>: arranca la búsqueda con ese cliente.
  useEffect(() => {
    const cliente = new URLSearchParams(window.location.search).get("cliente")
    if (cliente) setSearchTerm(cliente)
  }, [])

  const totalRevenue = useMemo(() => sales.reduce((sum, s) => sum + (s.total_calculated ?? s.totalCalculated ?? s.totalPrice ?? 0), 0), [sales])
  const totalItems = useMemo(() => sales.reduce((sum, s) => sum + (s.quantity || 0), 0), [sales])
  const uniqueClients = useMemo(() => new Set(sales.map(s => (s.client_name || s.full_name || s.clientName || "").toLowerCase())).size, [sales])

  const salesTableHeader = (
    <TableHeader>
      <TableRow className="border-border hover:bg-transparent">
        <TableHead className="w-[100px] text-muted-foreground">ID</TableHead>
        <TableHead className="w-[120px] text-center text-muted-foreground">Tipo</TableHead>
        <TableHead className="min-w-[180px] text-muted-foreground">Cliente</TableHead>
        <TableHead className="min-w-[180px] text-muted-foreground">Producto</TableHead>
        <TableHead className="w-[100px] text-center text-muted-foreground">Cantidad</TableHead>
        <TableHead className="w-[120px] text-right text-muted-foreground">Total</TableHead>
        <TableHead className="w-[130px] text-center text-muted-foreground">Estado</TableHead>
        <TableHead className="w-[120px] text-right text-muted-foreground">Fecha</TableHead>
      </TableRow>
    </TableHeader>
  )

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>

        <main className="flex-1 p-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="text-3xl font-bold tracking-tight">Ventas</h1>
            <div className="flex items-center gap-3">
              <Select value={String(sizePage)} onValueChange={(val) => setSizePage(Number(val))}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue placeholder="Mostrar..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">Mostrar 10</SelectItem>
                  <SelectItem value="20">Mostrar 20</SelectItem>
                  <SelectItem value="50">Mostrar 50</SelectItem>
                  <SelectItem value="100">Mostrar 100</SelectItem>
                  <SelectItem value="200">Mostrar 200</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                className="gap-2"
                onClick={() => { loadSales() }}
                disabled={loading}
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                Actualizar
              </Button>
            </div>
          </div>



          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
            <Card>
              <CardContent className="flex items-center gap-3 p-4 sm:gap-4 sm:p-6">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl sm:size-12 bg-primary/20">
                  <DollarSign className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Ingresos</p>
                  <p className="text-2xl font-bold text-foreground">
                    {loading ? "—" : formatCurrency(totalRevenue)}
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4 sm:gap-4 sm:p-6">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl sm:size-12 bg-primary/20">
                  <TrendingUp className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Items Vendidos</p>
                  <p className="text-2xl font-bold text-foreground">
                    {loading ? "—" : totalItems}
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4 sm:gap-4 sm:p-6">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl sm:size-12 bg-primary/10">
                  <Package className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Clientes Únicos</p>
                  <p className="text-2xl font-bold text-foreground">
                    {loading ? "—" : uniqueClients}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle className="flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-primary" />
                  Historial de Ventas ({sales.length})
                </CardTitle>
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="search"
                    aria-label="Buscar ventas por cliente o producto"
                    placeholder="Buscar por cliente o producto..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="table-stack overflow-x-auto" tabIndex={0} role="region" aria-label="Historial de ventas">
                {loading && sales.length === 0 ? (
                  <Table>
                    {salesTableHeader}
                    <TableBody>
                      {Array.from({ length: 6 }).map((_, i) => (
                        <TableRow key={i} className="border-border">
                          <TableCell><div className="h-6 w-20 animate-pulse rounded-full bg-muted/50" /></TableCell>
                          <TableCell><div className="mx-auto h-5 w-20 animate-pulse rounded-full bg-muted/40" /></TableCell>
                          <TableCell><div className="h-4 w-32 animate-pulse rounded-md bg-muted/50" /></TableCell>
                          <TableCell><div className="h-4 w-36 animate-pulse rounded-md bg-muted/40" /></TableCell>
                          <TableCell><div className="mx-auto h-4 w-8 animate-pulse rounded-md bg-muted/50" /></TableCell>
                          <TableCell><div className="ml-auto h-4 w-16 animate-pulse rounded-md bg-muted/50" /></TableCell>
                          <TableCell><div className="mx-auto h-5 w-20 animate-pulse rounded-full bg-muted/40" /></TableCell>
                          <TableCell><div className="ml-auto h-4 w-20 animate-pulse rounded-md bg-muted/40" /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : sales.length === 0 ? (
                  <Table>
                    {salesTableHeader}
                    <TableBody>
                      <TableEmptyState
                        colSpan={8}
                        icon={isSearching ? Search : ShoppingCart}
                        title={isSearching ? "No encontramos ventas" : "Sin ventas todavía"}
                        description={isSearching
                          ? `Ninguna venta coincide con "${debouncedSearchTerm.trim()}". Prueba con otro cliente o producto.`
                          : "Cuando un cliente compre en tu tienda, la venta aparecerá aquí."}
                        action={isSearching ? (
                          <Button variant="outline" size="sm" onClick={() => setSearchTerm("")}>
                            Limpiar búsqueda
                          </Button>
                        ) : undefined}
                      />
                    </TableBody>
                  </Table>
                ) : (
                  <Table>
                    {salesTableHeader}
                    <TableBody>
                      {sales.map((sale, idx) => {
                        const cliente = sale.client_name || sale.full_name || sale.clientName || "—"
                        const producto = sale.product_name || sale.name || sale.productName || "—"
                        const total = sale.total_calculated ?? sale.totalCalculated ?? sale.totalPrice ?? 0
                        const estado = sale.state || sale.status
                        const fecha = sale.date || sale.saleDate || ""

                        return (
                          <TableRow key={sale.id != null ? saleKey(sale.saleType, sale.id) : idx} className="border-border">
                            <TableCell data-label="ID">
                              <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold font-mono text-primary">
                                {String(sale.id).startsWith("ORD") ? sale.id : saleCode(sale.saleType, sale.id)}
                              </span>
                            </TableCell>
                            <TableCell data-label="Tipo" className="text-center">
                              <Badge
                                variant="outline"
                                className={isSecondHand(sale.saleType) ? "border-amber-500/30 bg-amber-500/10 text-amber-600" : "text-muted-foreground"}
                              >
                                {saleTypeLabel(sale.saleType)}
                              </Badge>
                            </TableCell>
                            <TableCell data-label="Cliente" className="font-medium">{cliente}</TableCell>
                            <TableCell data-label="Producto" className="text-muted-foreground">{producto}</TableCell>
                            <TableCell data-label="Cantidad" className="text-center">{sale.quantity}</TableCell>
                            <TableCell data-label="Total" className="text-right font-semibold text-primary">
                              {formatCurrency(total)}
                            </TableCell>
                            <TableCell data-label="Estado" className="text-center">
                              {getStatusBadge(estado)}
                            </TableCell>
                            <TableCell data-label="Fecha" className="text-right text-muted-foreground whitespace-nowrap">
                              {formatDate(fecha)}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                )}

                {!loading && sales.length > 0 && !isSearching && (
                  <div className="mt-4 flex flex-col items-center justify-between gap-3 border-t border-border pt-4 sm:flex-row">
                    <p className="text-sm text-muted-foreground">
                      Página {page + 1} de {totalPages}{" "}
                      <span className="text-muted-foreground/60">
                        ({totalElements} registros)
                      </span>
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1"
                        disabled={page === 0 || loading}
                        onClick={() => setPage((p) => Math.max(0, p - 1))}
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Anterior
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1"
                        disabled={page + 1 >= totalPages || loading}
                        onClick={() => setPage((p) => p + 1)}
                      >
                        Siguiente
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
