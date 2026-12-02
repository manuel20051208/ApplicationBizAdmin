"use client"

import { useCallback, useEffect, useState, type FormEvent } from "react"
import { Bot, Check, Copy, KeyRound, Loader2, Plus, Trash2, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { buildMcpConnectCommand, MCP_TARGET } from "@/lib/mcp"
import {
  createMcpKey,
  fetchMcpKeys,
  revokeMcpKey,
  MCP_KEY_NAME_MAX,
  MCP_KEYS_MAX_ACTIVE,
  type CreatedMcpKey,
  type McpKey,
} from "@/lib/services/mcpKeyService"

/** Fecha del backend (ISO o LocalDateTime en arreglo) → "2 dic 2026, 10:15". */
function toDate(value: unknown): Date | null {
  if (!value) return null
  if (Array.isArray(value)) {
    const [y, m, d, h = 0, min = 0, s = 0] = value as number[]
    return new Date(y, m - 1, d || 1, h, min, s)
  }
  const date = new Date(String(value))
  return isNaN(date.getTime()) ? null : date
}

const dateFormat = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" })

function DateCell({ value, empty = "—" }: { value: unknown; empty?: string }) {
  const date = toDate(value)
  if (!date) return <span className="text-muted-foreground">{empty}</span>
  return <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>
}

const ENV_LABELS = {
  local: { badge: "Desarrollo", note: "Backend local: solo funciona en este computador y con el backend corriendo." },
  remote: { badge: "Producción", note: "Backend en línea: funciona desde cualquier computador." },
  unconfigured: { badge: "Sin configurar", note: "Falta NEXT_PUBLIC_BACKEND_URL: cambia la URL del comando por la del backend." },
} as const

/** A qué backend apunta el comando (el mismo que emitió la key: en otro no existe). */
function McpTargetInfo() {
  const { environment, host } = MCP_TARGET
  const { badge, note } = ENV_LABELS[environment]
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <Badge variant={environment === "remote" ? "default" : "secondary"}>{badge}</Badge>
      {host && <code className="font-mono">{host}</code>}
      <span>{note}</span>
    </div>
  )
}

/** Botón Copiar con confirmación visual de 2 s. */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("No se pudo copiar: selecciónalo y cópialo a mano")
    }
  }
  return (
    <Button type="button" variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={handleCopy} aria-label={label}>
      {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {copied ? "Copiado" : "Copiar"}
    </Button>
  )
}

/**
 * Integraciones / API keys del servidor MCP (backend `/api/user/mcp-keys`).
 * Permite que una IA (p. ej. Claude Code) consulte la tienda en solo lectura con `X-API-Key`.
 * La key completa se muestra UNA vez al crearla y solo vive en el estado de este componente.
 */
export function McpKeysCard() {
  const [keys, setKeys] = useState<McpKey[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState("")
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [created, setCreated] = useState<CreatedMcpKey | null>(null)

  const [toRevoke, setToRevoke] = useState<McpKey | null>(null)
  const [revoking, setRevoking] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      setKeys(await fetchMcpKeys())
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "No se pudieron cargar las API keys")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const atLimit = keys.length >= MCP_KEYS_MAX_ACTIVE

  const openCreate = () => {
    setName("")
    setCreateError(null)
    setCreated(null)
    setCreateOpen(true)
  }

  /** Cerrar el diálogo borra la key de memoria: no se vuelve a ver. */
  const closeCreate = () => {
    setCreateOpen(false)
    setCreated(null)
    setName("")
  }

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setCreateError("Ponle un nombre para reconocerla después")
      return
    }
    setCreating(true)
    setCreateError(null)
    try {
      const result = await createMcpKey(trimmed)
      setCreated(result)
      load()
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : "No se pudo generar la API key")
    } finally {
      setCreating(false)
    }
  }

  const handleRevoke = async () => {
    if (!toRevoke) return
    setRevoking(true)
    try {
      await revokeMcpKey(toRevoke.id)
      setKeys((prev) => prev.filter((k) => k.id !== toRevoke.id))
      toast.success(`Key "${toRevoke.name}" revocada`)
      setToRevoke(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo revocar la API key")
    } finally {
      setRevoking(false)
    }
  }

  return (
    <Card className="border border-border bg-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg text-foreground">
          <Bot className="size-5" aria-hidden />
          Integraciones · API keys
        </CardTitle>
        <CardDescription>
          Conecta una IA como Claude Code para que consulte tu tienda (ventas, mejores clientes y productos más
          vendidos) en solo lectura. Cada key solo sirve para eso y puedes revocarla cuando quieras.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {loading ? "Cargando..." : `${keys.length} de ${MCP_KEYS_MAX_ACTIVE} keys activas`}
          </p>
          <Button className="gap-2" onClick={openCreate} disabled={loading || atLimit || !!loadError}>
            <Plus className="size-4" aria-hidden />
            Generar key
          </Button>
        </div>
        {atLimit && (
          <p className="text-sm text-muted-foreground">Llegaste al máximo de {MCP_KEYS_MAX_ACTIVE}: revoca alguna para crear otra.</p>
        )}

        {loadError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/40 p-3 text-sm">
            <span className="text-destructive">{loadError}</span>
            <Button variant="outline" size="sm" onClick={load}>Reintentar</Button>
          </div>
        ) : loading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Cargando keys...
          </div>
        ) : keys.length === 0 ? (
          <div className="flex flex-col items-center gap-1 rounded-md border border-dashed p-6 text-center">
            <KeyRound className="size-6 text-muted-foreground" aria-hidden />
            <p className="font-medium">Todavía no tienes keys</p>
            <p className="text-sm text-muted-foreground">Genera una para conectar tu IA.</p>
          </div>
        ) : (
          <ul className="divide-y rounded-md border" aria-busy={loading}>
            {keys.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate font-medium">{k.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">{k.prefix}…</p>
                  <p className="text-xs text-muted-foreground">
                    Creada <DateCell value={k.createdAt} /> · Último uso <DateCell value={k.lastUsedAt} empty="Nunca" />
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-destructive hover:text-destructive"
                  onClick={() => setToRevoke(k)}
                  aria-label={`Revocar la key ${k.name}`}
                >
                  <Trash2 className="size-4" aria-hidden />
                  Revocar
                </Button>
              </li>
            ))}
          </ul>
        )}

        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">¿Cómo conecto Claude Code?</summary>
          <McpTargetInfo />
          <p className="mt-2 text-muted-foreground">Genera una key y ejecuta en tu terminal (cambia &lt;key&gt; por la tuya):</p>
          <pre className="mt-2 overflow-x-auto rounded bg-muted p-2 font-mono text-xs">{buildMcpConnectCommand("<key>")}</pre>
        </details>
      </CardContent>

      {/* Generar key: formulario → key visible una sola vez */}
      <Dialog open={createOpen} onOpenChange={(open) => (open ? setCreateOpen(true) : closeCreate())}>
        <DialogContent
          onInteractOutside={(e) => created && e.preventDefault()}
          onEscapeKeyDown={(e) => created && e.preventDefault()}
          showCloseButton={!created}
        >
          {!created ? (
            <form onSubmit={handleCreate} className="grid gap-4" noValidate>
              <DialogHeader>
                <DialogTitle>Generar API key</DialogTitle>
                <DialogDescription>Ponle un nombre para saber dónde la usas (p. ej. “Claude Code del portátil”).</DialogDescription>
              </DialogHeader>
              <div className="grid gap-2">
                <Label htmlFor="mcp-key-name">Nombre</Label>
                <Input
                  id="mcp-key-name"
                  name="mcp-key-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={MCP_KEY_NAME_MAX}
                  autoComplete="off"
                  enterKeyHint="done"
                  required
                  autoFocus
                  aria-invalid={!!createError}
                  aria-describedby={createError ? "mcp-key-error" : "mcp-key-hint"}
                />
                {createError ? (
                  <p id="mcp-key-error" role="alert" className="text-sm text-destructive">{createError}</p>
                ) : (
                  <p id="mcp-key-hint" className="text-xs text-muted-foreground">Máximo {MCP_KEY_NAME_MAX} caracteres.</p>
                )}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeCreate}>Cancelar</Button>
                <Button type="submit" disabled={creating} className="gap-2">
                  {creating && <Loader2 className="size-4 animate-spin" aria-hidden />}
                  {creating ? "Generando..." : "Generar"}
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <div className="grid min-w-0 gap-4">
              <DialogHeader>
                <DialogTitle>Tu nueva key: “{created.name}”</DialogTitle>
                <DialogDescription>Cópiala y guárdala en un lugar seguro.</DialogDescription>
              </DialogHeader>
              <div role="alert" className="flex gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                <span>Guárdala ahora: <strong>no la vas a volver a ver</strong>. Si la pierdes, revócala y genera otra.</span>
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded bg-muted p-2 font-mono text-xs select-all">
                  {created.key}
                </code>
                <CopyButton text={created.key} label="Copiar la API key" />
              </div>
              <div className="grid min-w-0 gap-2">
                <div>
                  <p className="text-sm font-medium">Comando para Claude Code</p>
                  <McpTargetInfo />
                </div>
                <div className="flex min-w-0 items-start gap-2">
                  <pre className="min-w-0 flex-1 overflow-x-auto rounded bg-muted p-2 font-mono text-xs">{buildMcpConnectCommand(created.key)}</pre>
                  <CopyButton text={buildMcpConnectCommand(created.key)} label="Copiar el comando para Claude Code" />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={closeCreate}>Listo, ya la guardé</Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirmar revocar */}
      <AlertDialog open={!!toRevoke} onOpenChange={(open) => !open && !revoking && setToRevoke(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Revocar “{toRevoke?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              La IA que use esta key ({toRevoke?.prefix}…) dejará de tener acceso al instante. No se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revoking}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                handleRevoke()
              }}
              disabled={revoking}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {revoking ? "Revocando..." : "Revocar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
