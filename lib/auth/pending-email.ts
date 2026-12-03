/**
 * Correo de la cuenta que está esperando un código (verificar correo o restablecer contraseña).
 * El botón del correo abre /verify-email o /reset-password sin parámetros, así que se guarda en
 * localStorage (no sessionStorage) para que también aparezca si el correo abre otra pestaña.
 */
const KEY = "bizadmin.pendingCodeEmail"

export function rememberPendingEmail(email: string) {
  try {
    if (email.trim()) localStorage.setItem(KEY, email.trim())
  } catch {}
}

export function readPendingEmail(): string {
  try {
    return localStorage.getItem(KEY) ?? ""
  } catch {
    return ""
  }
}

export function clearPendingEmail() {
  try {
    localStorage.removeItem(KEY)
  } catch {}
}
