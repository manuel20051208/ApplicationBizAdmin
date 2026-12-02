"use client"

import Link from "next/link"
import { ArrowRight, KeyRound } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

/** Marco de las páginas públicas de contraseña, con el mismo estilo del login. */
export function AuthShell({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <Link
          href="/login"
          className="mb-6 flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowRight className="size-4 rotate-180" />
          Volver al inicio de sesión
        </Link>

        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="login-brand-mark flex size-16 items-center justify-center rounded-2xl shadow-lg">
            <KeyRound className="size-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">BizAdmin · BizShop</h1>
        </div>

        <Card className="border border-border bg-card shadow-2xl">
          <CardHeader className="space-y-1 pb-4 text-center">
            <CardTitle className="text-xl text-foreground">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
      </div>
    </div>
  )
}
