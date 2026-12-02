"use client"

import { useState } from "react"
import { LogOut } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { logoutAllDevices, type AuthRole } from "@/lib/services/authService"

/** Tarjeta "Cerrar sesión en todos los dispositivos" (POST /api/auth/logout-all). */
export function LogoutAllCard({ role }: { role: AuthRole }) {
  const [loading, setLoading] = useState(false)

  const handleConfirm = async () => {
    setLoading(true)
    try {
      await logoutAllDevices(role)
      window.location.replace("/login")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron cerrar las sesiones")
      setLoading(false)
    }
  }

  return (
    <Card className="border border-border bg-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg text-foreground">
          <LogOut className="size-5" aria-hidden />
          Sesiones abiertas
        </CardTitle>
        <CardDescription>
          Si usaste tu cuenta en otro equipo o crees que alguien más entró, cierra la sesión en todos lados.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" className="gap-2" disabled={loading}>
              <LogOut className="size-4" aria-hidden />
              {loading ? "Cerrando sesiones..." : "Cerrar sesión en todos los dispositivos"}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Cerrar todas las sesiones?</AlertDialogTitle>
              <AlertDialogDescription>
                Se cerrará tu sesión en este y en todos los demás dispositivos. Tendrás que volver a iniciar sesión.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={handleConfirm}>Cerrar todas</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}
