"use client"

import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react"
import { useSearchParams } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  MessageCircle,
  RotateCcw,
  Search,
  SendHorizontal,
  ShoppingBag,
  Sparkles,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useChat } from "@/hooks/use-chat"
import type { ChatAudience, ChatConversation, ChatMessage } from "@/lib/services/chatService"

/* ---------------- utilidades de formato ---------------- */

const timeFmt = new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit" })
const dayFmt = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long" })
const shortDayFmt = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short" })

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

function dayLabel(iso: string) {
  const d = new Date(iso)
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86_400_000)
  if (diff === 0) return "Hoy"
  if (diff === 1) return "Ayer"
  const text = dayFmt.format(d)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function listTime(iso: string) {
  const d = new Date(iso)
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86_400_000)
  if (diff === 0) return timeFmt.format(d)
  if (diff === 1) return "Ayer"
  return shortDayFmt.format(d)
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "?"
  )
}

/* ---------------- piezas ---------------- */

function ChatAvatar({ name, photo, size = "md" }: { name: string; photo?: string | null; size?: "sm" | "md" }) {
  const dim = size === "sm" ? "size-9 text-xs" : "size-11 text-sm"
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo} alt="" referrerPolicy="no-referrer" className={cn(dim, "shrink-0 rounded-full object-cover ring-1 ring-border")} />
  ) : (
    <span className={cn(dim, "flex shrink-0 items-center justify-center rounded-full bg-primary/15 font-semibold text-primary ring-1 ring-primary/20")}>
      {initials(name)}
    </span>
  )
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1" aria-label="Escribiendo">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="size-1.5 animate-bounce rounded-full bg-current motion-reduce:animate-none"
          style={{ animationDelay: `${i * 140}ms`, animationDuration: "1s" }}
        />
      ))}
    </span>
  )
}

function PreviewBanner() {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
      <Sparkles className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <p>
        <span className="font-semibold">Vista previa.</span> El servidor de mensajes aún no está listo: estas
        conversaciones son de ejemplo y no se guardan.
      </p>
    </div>
  )
}

function ConversationRow({
  conv,
  title,
  active,
  typing,
  mine,
  onClick,
}: {
  conv: ChatConversation
  title: string
  active: boolean
  typing: boolean
  mine: boolean
  onClick: () => void
}) {
  const unread = conv.unreadCount > 0
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "true" : undefined}
      className={cn(
        "group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active ? "bg-primary/10" : "hover:bg-muted/70"
      )}
    >
      <ChatAvatar name={title} photo={mine ? conv.adminPhoto : conv.clientPhoto} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn("truncate text-sm", unread ? "font-semibold text-foreground" : "font-medium text-foreground")}>{title}</span>
          {conv.lastMessage && (
            <span className={cn("shrink-0 text-[11px] tabular-nums", unread ? "font-semibold text-primary" : "text-muted-foreground")}>
              {listTime(conv.lastMessage.createdAt)}
            </span>
          )}
        </span>
        <span className="mt-0.5 flex items-center justify-between gap-2">
          <span className={cn("truncate text-[13px]", unread ? "text-foreground" : "text-muted-foreground")}>
            {typing ? (
              <span className="font-medium text-primary">escribiendo…</span>
            ) : conv.lastMessage ? (
              <>
                {conv.lastMessage.senderRole === (mine ? "CLIENT" : "ADMIN") && <span className="text-muted-foreground">Tú: </span>}
                {conv.lastMessage.body}
              </>
            ) : (
              <span className="italic">Sin mensajes todavía</span>
            )}
          </span>
          {unread && (
            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground">
              {conv.unreadCount > 99 ? "99+" : conv.unreadCount}
            </span>
          )}
        </span>
        {conv.productName && (
          <span className="mt-1 inline-flex max-w-full items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
            <ShoppingBag className="size-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{conv.productName}</span>
          </span>
        )}
      </span>
    </button>
  )
}

function Bubble({
  msg,
  mine,
  first,
  last,
  onRetry,
}: {
  msg: ChatMessage
  mine: boolean
  first: boolean
  last: boolean
  onRetry: () => void
}) {
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start", first ? "mt-3" : "mt-0.5")}>
      <div
        className={cn(
          "relative max-w-[82%] px-3.5 py-2 text-[14.5px] leading-relaxed shadow-sm sm:max-w-[70%]",
          "animate-in fade-in-0 slide-in-from-bottom-1 duration-200 motion-reduce:animate-none",
          mine ? "bg-primary text-primary-foreground" : "border border-border bg-card text-foreground",
          // Esquinas tipo "cola": la del lado de quien habla queda más recta en el último del grupo.
          "rounded-2xl",
          mine ? (last ? "rounded-br-md" : "") : last ? "rounded-bl-md" : "",
          msg.failed && "opacity-80 ring-1 ring-destructive"
        )}
      >
        <p className="whitespace-pre-wrap break-words">{msg.body}</p>
        <span
          className={cn(
            "mt-0.5 flex items-center justify-end gap-1 text-[10.5px] tabular-nums",
            mine ? "text-primary-foreground/75" : "text-muted-foreground"
          )}
        >
          {timeFmt.format(new Date(msg.createdAt))}
          {mine &&
            (msg.pending ? (
              <Clock className="size-3" aria-label="Enviando" />
            ) : msg.failed ? (
              <AlertCircle className="size-3" aria-label="No se envió" />
            ) : msg.readAt ? (
              <CheckCheck className="size-3.5" aria-label="Leído" />
            ) : (
              <Check className="size-3.5" aria-label="Enviado" />
            ))}
        </span>
        {msg.failed && (
          <button
            type="button"
            onClick={onRetry}
            className="absolute -left-9 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-destructive/15 text-destructive hover:bg-destructive/25"
            aria-label="Reintentar envío"
          >
            <RotateCcw className="size-3.5" />
          </button>
        )}
      </div>
    </div>
  )
}

/* ---------------- componente principal ---------------- */

const CLIENT_QUICK_REPLIES = ["¿Está disponible?", "¿Hacen envíos a mi ciudad?", "¿Tiene garantía?", "¿Cuánto tarda el envío?"]
const ADMIN_QUICK_REPLIES = ["¡Hola! ¿En qué te ayudo?", "Sí, está disponible.", "El envío tarda 24 a 48 horas.", "¡Gracias por tu compra!"]

export function ChatInbox({ audience }: { audience: ChatAudience }) {
  const chat = useChat(audience)
  const {
    conversations,
    messages,
    activeId,
    active,
    loading,
    loadingMessages,
    error,
    preview,
    connected,
    typing,
    myRole,
    openConversation,
    openWithStore,
  } = chat
  const isClient = audience === "client"
  const titleOf = (c: ChatConversation) => (isClient ? c.businessName : c.clientName)

  const [query, setQuery] = useState("")
  const [draft, setDraft] = useState("")
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)

  // Abrir el chat con una tienda desde la ficha de un producto: /portal/mensajes?tienda=ID&producto=ID
  const params = useSearchParams()
  const storeParam = params.get("tienda")
  const productParam = params.get("producto")
  const startedRef = useRef(false)
  useEffect(() => {
    if (!isClient || loading || startedRef.current || !storeParam) return
    startedRef.current = true
    void openWithStore(Number(storeParam), productParam ? Number(productParam) : undefined)
  }, [isClient, loading, storeParam, productParam, openWithStore])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return conversations
    return conversations.filter(
      (c) => titleOf(c).toLowerCase().includes(q) || (c.productName ?? "").toLowerCase().includes(q) || (c.lastMessage?.body ?? "").toLowerCase().includes(q)
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, query])

  const thread = activeId != null ? messages[activeId] ?? [] : []
  const otherTyping = activeId != null && activeId in typing
  const totalUnread = conversations.reduce((n, c) => n + c.unreadCount, 0)

  // Bajar al último mensaje al abrir o cuando llega uno nuevo.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: thread.length > 0 ? "smooth" : "auto" })
  }, [activeId, thread.length, otherTyping])

  // En el celular el chat abierto ocupa toda la pantalla: bloquear el scroll de la página de fondo.
  useEffect(() => {
    if (activeId == null) return
    const mql = window.matchMedia("(max-width: 767px)")
    if (!mql.matches) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prev
    }
  }, [activeId])

  // Autoajustar la altura del cuadro de texto.
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }, [draft])

  const submit = () => {
    if (activeId == null || !draft.trim()) return
    void chat.send(activeId, draft)
    setDraft("")
    inputRef.current?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  const quickReplies = isClient ? CLIENT_QUICK_REPLIES : ADMIN_QUICK_REPLIES

  /* ---------- panel de la lista ---------- */
  const listPanel = (
    <section aria-label="Conversaciones" className="flex min-h-0 flex-col md:w-[340px] md:shrink-0 md:border-r md:border-border lg:w-[380px]">
      <div className="space-y-3 pb-3 md:p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Mensajes</h1>
            <p className="text-xs text-muted-foreground">
              {isClient ? "Habla directo con las tiendas" : "Responde a tus clientes"}
              {totalUnread > 0 && <> · <span className="font-medium text-primary">{totalUnread} sin leer</span></>}
            </p>
          </div>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium",
              connected ? "border-primary/30 bg-primary/10 text-primary" : "border-border text-muted-foreground"
            )}
            title={connected ? "Recibiendo mensajes en tiempo real" : "Sin conexión en vivo"}
          >
            <span className={cn("size-1.5 rounded-full", connected ? "bg-primary" : "bg-muted-foreground/50")} />
            {connected ? "En vivo" : preview ? "Ejemplo" : "Sin conexión"}
          </span>
        </div>
        {preview && <PreviewBanner />}
        <label className="relative block">
          <span className="sr-only">Buscar conversación</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isClient ? "Buscar tienda o producto" : "Buscar cliente o producto"}
            className="h-10 w-full rounded-xl border border-border bg-muted/40 pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:bg-background"
          />
        </label>
      </div>

      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 md:px-2 md:pb-2">
        {loading ? (
          <ul className="space-y-1">
            {Array.from({ length: 5 }).map((_, i) => (
              <li key={i} className="flex items-center gap-3 px-3 py-2.5">
                <span className="size-11 animate-pulse rounded-full bg-muted" />
                <span className="flex-1 space-y-2">
                  <span className="block h-3 w-2/3 animate-pulse rounded bg-muted" />
                  <span className="block h-3 w-1/2 animate-pulse rounded bg-muted/70" />
                </span>
              </li>
            ))}
          </ul>
        ) : error && conversations.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <AlertCircle className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">{error}</p>
            <button type="button" onClick={() => void chat.reload()} className="text-sm font-medium text-primary hover:underline">
              Reintentar
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <MessageCircle className="size-7" aria-hidden="true" />
            </span>
            <p className="font-medium text-foreground">{query ? "Nada coincide con tu búsqueda" : "Aún no tienes conversaciones"}</p>
            <p className="max-w-xs text-sm text-muted-foreground">
              {query
                ? "Prueba con otro nombre."
                : isClient
                  ? "Abre un producto y toca «Escribir a la tienda» para preguntar lo que necesites."
                  : "Cuando un cliente te escriba desde la tienda, lo verás aquí."}
            </p>
          </div>
        ) : (
          <ul className="space-y-0.5">
            {filtered.map((c) => (
              <li key={c.id}>
                <ConversationRow
                  conv={c}
                  title={titleOf(c)}
                  active={c.id === activeId}
                  typing={c.id in typing}
                  mine={isClient}
                  onClick={() => void openConversation(c.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )

  /* ---------- panel del chat abierto ---------- */
  const threadPanel = active ? (
    <section
      aria-label={`Chat con ${titleOf(active)}`}
      className={cn(
        "flex min-h-0 flex-1 flex-col bg-background",
        // Celular: pantalla completa por encima del encabezado y la barra inferior.
        "fixed inset-0 z-[80] md:static md:z-auto md:bg-transparent"
      )}
    >
      <header className="flex items-center gap-3 border-b border-border bg-card/80 px-2 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] backdrop-blur-xl md:bg-transparent md:px-4 md:pt-2.5 md:backdrop-blur-none">
        <button
          type="button"
          onClick={() => void openConversation(null)}
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
          aria-label="Volver a la lista"
        >
          <ArrowLeft className="size-5" />
        </button>
        <ChatAvatar name={titleOf(active)} photo={isClient ? active.adminPhoto : active.clientPhoto} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{titleOf(active)}</p>
          <p className="truncate text-xs text-muted-foreground">
            {otherTyping ? <span className="text-primary">escribiendo…</span> : isClient ? "Tienda en BizShop" : "Cliente de tu tienda"}
          </p>
        </div>
      </header>

      {active.productName && (
        <div className="flex items-center gap-2 border-b border-border bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
          <ShoppingBag className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span className="truncate">
            Sobre: <span className="font-medium text-foreground">{active.productName}</span>
          </span>
        </div>
      )}

      <div
        ref={scrollRef}
        className="chat-wallpaper min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 pt-2 sm:px-6"
        aria-live="polite"
      >
        {loadingMessages && thread.length === 0 ? (
          <div className="space-y-3 pt-4">
            {[60, 40, 70, 30].map((w, i) => (
              <div key={i} className={cn("flex", i % 2 ? "justify-end" : "justify-start")}>
                <span className="h-10 animate-pulse rounded-2xl bg-muted" style={{ width: `${w}%` }} />
              </div>
            ))}
          </div>
        ) : thread.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <MessageCircle className="size-6" aria-hidden="true" />
            </span>
            <p className="text-sm font-medium text-foreground">Empieza la conversación</p>
            <p className="max-w-xs text-xs text-muted-foreground">Elige una pregunta rápida o escribe tu mensaje.</p>
          </div>
        ) : (
          thread.map((m, i) => {
            const prev = thread[i - 1]
            const next = thread[i + 1]
            const newDay = !prev || startOfDay(new Date(prev.createdAt)) !== startOfDay(new Date(m.createdAt))
            const first = newDay || prev?.senderRole !== m.senderRole
            const last = !next || next.senderRole !== m.senderRole || startOfDay(new Date(next.createdAt)) !== startOfDay(new Date(m.createdAt))
            return (
              <Fragment key={m.id}>
                {newDay && (
                  <div className="sticky top-1 z-10 my-3 flex justify-center">
                    <span className="rounded-full border border-border bg-background/90 px-3 py-1 text-[11px] font-medium text-muted-foreground shadow-sm backdrop-blur">
                      {dayLabel(m.createdAt)}
                    </span>
                  </div>
                )}
                <Bubble msg={m} mine={m.senderRole === myRole} first={first} last={last} onRetry={() => chat.retry(m)} />
              </Fragment>
            )
          })
        )}
        {otherTyping && (
          <div className="mt-3 flex justify-start">
            <span className="rounded-2xl rounded-bl-md border border-border bg-card px-4 py-3 text-muted-foreground shadow-sm">
              <TypingDots />
            </span>
          </div>
        )}
      </div>

      <div className="border-t border-border bg-card/80 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl md:bg-transparent md:pb-3 md:backdrop-blur-none">
        {thread.length < 3 && (
          <div className="mobile-nav-scroll -mx-3 mb-2 flex gap-2 overflow-x-auto px-3">
            {quickReplies.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void chat.send(active.id, q)}
                className="shrink-0 rounded-full border border-border bg-background px-3 py-1.5 text-xs text-foreground transition-colors hover:border-primary/50 hover:bg-primary/5"
              >
                {q}
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
          className="flex items-end gap-2"
        >
          <label className="flex min-h-11 flex-1 items-end rounded-3xl border border-border bg-muted/40 px-4 py-2.5 transition-colors focus-within:border-primary/50 focus-within:bg-background">
            <span className="sr-only">Escribe un mensaje</span>
            <textarea
              ref={inputRef}
              rows={1}
              value={draft}
              maxLength={2000}
              onChange={(e) => {
                setDraft(e.target.value)
                chat.notifyTyping(active.id)
              }}
              onKeyDown={onKeyDown}
              placeholder="Escribe un mensaje…"
              className="max-h-36 w-full resize-none bg-transparent text-[15px] leading-6 text-foreground outline-none placeholder:text-muted-foreground"
            />
          </label>
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Enviar"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-all hover:brightness-110 active:scale-95 disabled:opacity-40 disabled:shadow-none"
          >
            <SendHorizontal className="size-5" aria-hidden="true" />
          </button>
        </form>
      </div>
    </section>
  ) : (
    <div className="hidden flex-1 flex-col items-center justify-center gap-3 p-8 text-center md:flex">
      <span className="flex size-16 items-center justify-center rounded-3xl bg-primary/10 text-primary">
        <MessageCircle className="size-8" aria-hidden="true" />
      </span>
      <p className="text-lg font-semibold text-foreground">Tus mensajes</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        {isClient
          ? "Elige una conversación para seguir hablando con la tienda."
          : "Elige una conversación para responderle a tu cliente."}
      </p>
    </div>
  )

  return (
    <div className="md:flex md:h-[calc(100dvh-10rem)] md:min-h-[520px] md:overflow-hidden md:rounded-2xl md:border md:border-border md:bg-card/40 md:shadow-sm">
      {listPanel}
      {threadPanel}
    </div>
  )
}
