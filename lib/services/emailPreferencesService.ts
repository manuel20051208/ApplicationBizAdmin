import { fetchClient } from "../api/httpClient"
import { readBackendMessage } from "../api-errors"

/**
 * Preferencias de correo (backend V31): `GET/PUT /api/email-preferences`, CLIENT y ADMIN.
 * Sin guardar = todo `true`. En el PUT, un campo omitido o null no cambia.
 * El ADMIN solo tiene `hires` (nueva solicitud de trabajo); los demás le llegan `null`.
 * Apagar un correo no apaga la notificación en la app.
 */
export interface EmailPreferences {
  purchases: boolean | null
  coupons: boolean | null
  cancellations: boolean | null
  hires: boolean | null
}

export type EmailPreferenceKey = keyof EmailPreferences

const API = "api/email-preferences"

export async function fetchEmailPreferences(): Promise<EmailPreferences> {
  const res = await fetchClient(API)
  if (!res.ok) throw new Error((await readBackendMessage(res)) || "No se pudieron cargar tus preferencias de correo")
  return res.json()
}

export async function updateEmailPreferences(changes: Partial<EmailPreferences>): Promise<EmailPreferences> {
  const res = await fetchClient(API, { method: "PUT", body: JSON.stringify(changes) })
  if (!res.ok) throw new Error((await readBackendMessage(res)) || "No se pudo guardar la preferencia")
  return res.json()
}
