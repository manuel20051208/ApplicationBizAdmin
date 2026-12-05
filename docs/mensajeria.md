# Mensajería cliente ↔ tienda (chat)

Estado (2026-12-05): **front y backend listos** (backend V30, desplegado; las rutas responden 401 sin token). Si un backend viejo responde `404`/`403`/`501` en la lista o el contador, el front muestra una **vista previa** con conversaciones de ejemplo (marcada "Vista previa", no guarda nada).

## Dónde está en el front

| Qué | Archivo |
| --- | --- |
| Llamadas REST + tipos | `lib/services/chatService.ts` |
| Estado, envío optimista, SSE, "escribiendo…", leídos, vista previa | `hooks/use-chat.ts` (`useChat`, `useChatUnread`) |
| Interfaz (lista + chat, pantalla completa en el celular) | `components/chat/chat-inbox.tsx` |
| Cliente | `/portal/mensajes` (`?tienda=ID&producto=ID` abre o crea el chat) · icono en el encabezado · botón "Escribir a la tienda" en la ficha del producto |
| Tienda (admin) | `/mensajes` · "Mensajes" en el menú de PC · icono en la barra de arriba del celular |

## Arquitectura (sin Kafka)

Decisión 2026-12-05: **no se usa Kafka** ni otro broker. Mismo patrón que las notificaciones (`NotificationStreamHub`):

1. `POST /api/chat/conversations/{id}/messages` → el backend valida que la conversación sea de quien escribe y guarda el mensaje en Postgres.
2. Después del commit (`AFTER_COMMIT`, como las notificaciones) lo empuja por SSE a los emisores conectados de los dos participantes (cliente y admin de esa conversación), guardados en memoria en un hub del chat.
3. El front recibe el evento en `GET /api/chat/stream` y lo pinta. Al reconectar vuelve a pedir la lista y los mensajes de la conversación abierta, así que no se pierde nada aunque el SSE se caiga.

`TYPING` y `READ` van por el mismo SSE; `TYPING` no se guarda. Con una sola instancia del backend (la VM) esto basta; si algún día hay varias, se puede repartir con Postgres `LISTEN/NOTIFY` sin cambiar el contrato del front.

## Contrato propuesto (`/api/chat`, roles CLIENT y ADMIN, quién es sale del JWT)

| Método y ruta | Rol | Respuesta |
| --- | --- | --- |
| GET `/conversations` | ambos | `ConversationDTO[]`, la más reciente primero |
| POST `/conversations` body `{adminId, productId?}` | CLIENT | `ConversationDTO` (idempotente: si ya existe con esa tienda, la devuelve) |
| GET `/conversations/{id}/messages?limit=50&beforeId=` | ambos | `MessageDTO[]` (cualquier orden; el front ordena) |
| POST `/conversations/{id}/messages` body `{body}` (1..2000) | ambos | `201 MessageDTO` |
| PATCH `/conversations/{id}/read` | ambos | `204`; emite `READ` al otro |
| POST `/conversations/{id}/typing` | ambos | `204`; emite `TYPING` al otro (no se guarda) |
| GET `/unread-count` | ambos | `{unread}` |
| GET `/stream` (SSE, `Authorization: Bearer`) | ambos | eventos abajo + `: ping` cada 25 s |

- `ConversationDTO`: `{id, clientId, clientName, clientPhoto, adminId, businessName, adminPhoto, productId, productName, lastMessage: {body, senderRole, createdAt} | null, unreadCount, updatedAt}`
- `MessageDTO`: `{id, conversationId, senderRole: "CLIENT"|"ADMIN", senderId, body, createdAt, readAt}`
- Eventos SSE (`event:` = tipo, `data:` JSON con `type` igual):
  - `MESSAGE` → `MessageDTO` (también al que lo envió: el front lo deduplica)
  - `READ` → `{conversationId, readerRole, readAt}`
  - `TYPING` → `{conversationId, senderRole}`
- Errores: `404` conversación que no es tuya o no existe; `400` texto vacío o > 2000.

### Importante para el SSE

Mandar `Cache-Control: no-cache, no-transform` y `X-Accel-Buffering: no`. **Sin `no-transform` el proxy de Next (rewrite `/api`) comprime con gzip y acumula los eventos: no llega nada en vivo** (probado el 2026-12-05 con un mock). Lo mismo aplica a `/api/notification/stream` y `/api/client-notification/stream`, que hoy solo mandan `no-cache`.

## Cómo se probó

Mock local en el puerto 8081 que implementa este contrato (incluido el SSE) + agent-browser a 390 px y 1366 px: lista, abrir chat, enviar (reloj → ✓ → ✓✓ al leer), "escribiendo…", respuesta en vivo, botón "Escribir a la tienda" que abre el chat del producto, y vista previa cuando `/api/chat` da 404.

## Respuesta del back (2026-12-05) — implementado

- `/api/chat/*` ya existe con este contrato (rutas, DTOs, eventos `MESSAGE`/`READ`/`TYPING` con `type`, `: ping`, `Cache-Control: no-cache, no-transform`). El `404` de vista previa deja de salir.
- **Sin Kafka**: la VM tiene 1 GB de RAM y una sola instancia; se guarda en Postgres y el SSE sale de memoria tras el commit. Para el front no cambia nada.
- Extras opcionales: `POST /conversations` acepta además `message` (primer mensaje); `GET /conversations/{id}`; `GET /conversations/{id}/messages?afterId=` (ascendente, para ponerse al día al reconectar); `GET /conversations?page=&size=`.
- Los eventos del chat no llevan `id:` SSE. `productId` debe ser de esa tienda (si no, `404`).
- Los streams de notificaciones (`/api/notification/stream`, `/api/client-notification/stream`) ya mandan `no-transform`.
- Detalle: `C:\ApiProject\docs\Endpoints API.md` → "Chat cliente ↔ tienda".

## Ajustes del front al contrato final (2026-12-05)

- `404` ya no activa la vista previa en rutas de una conversación: ahí significa "ajena o inexistente" (`ChatNotFoundError`). Solo la lista y el contador (`/conversations`, `/unread-count`) pasan a vista previa con 403/404/501.
- `startConversation(adminId, productId?, message?)`: si el backend responde 404 porque el producto no es de esa tienda, reintenta sin `productId`. `message` opcional = primer mensaje.
- Al reconectar el SSE se usa `?afterId=<último id>` (`fetchMessagesAfter`) y los mensajes se mezclan con los que ya hay (sin reemplazar la lista); si llegaron mensajes del otro, se marca leído.
- El contador del icono (encabezado del portal y barra del admin, `useChatUnread("client" | "admin")`) ahora se actualiza en vivo: abre su propio SSE (`connectChatStream` en `hooks/use-chat.ts`, compartido con la página de mensajes) y vuelve a pedir `/unread-count` al llegar `MESSAGE`/`READ`. El backend acepta varias conexiones SSE por usuario (probado).

## Prueba de punta a punta (2026-12-05, back local 8081 en V31)

Cuentas del seed del back (`cliente@demo.local` y `tecno@demo.local`, clave `demo1234`), dos navegadores con agent-browser:
- "Escribir a la tienda" en el producto 1304 → abre `/portal/mensajes?tienda=3252&producto=1304` con la conversación del producto.
- Cliente escribe → la tienda ve "escribiendo…" y el mensaje en vivo; ✓✓ "Leído" al tenerlo abierto. Respuesta de la tienda en vivo, con "escribiendo…" del lado del cliente.
- Contadores en vivo en los dos lados; se limpian al abrir el chat.
- Por API: producto de otra tienda → 404 "Producto no encontrado en esa tienda"; conversación ajena → 404; body vacío → 400; `?afterId=` ascendente; SSE por el rewrite de Next (puerto 3000) llega en vivo.
