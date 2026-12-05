const SESSION_KEY = 'mzz:session-id'
const ORIGEN_KEY = 'mzz:origen-visita'

/**
 * Origen de la visita a una ficha, para medirle a los aliados de una iniciativa
 * lo que les llega desde su página. La vista (`profile_view`) se registra en la
 * ficha, así que la tarjeta de la iniciativa deja anotado aquí, al hacer clic,
 * de dónde viene ese negocio. Vale solo para ESE negocio y esa pestaña
 * (sessionStorage). No va en la URL: un `?ref=` crearía URLs duplicadas para SEO.
 *
 * Límite conocido: el backend descarta el mismo evento de la misma sesión en
 * 30 min, así que si el visitante ya había abierto esa ficha, la visita desde
 * la iniciativa no se cuenta.
 */
export function recordarOrigenVisita(businessDocumentId, source) {
  if (!import.meta.client || !businessDocumentId || !source) return
  try {
    const mapa = JSON.parse(window.sessionStorage.getItem(ORIGEN_KEY) || '{}')
    mapa[businessDocumentId] = source
    window.sessionStorage.setItem(ORIGEN_KEY, JSON.stringify(mapa))
  } catch {}
}

function origenDe(businessDocumentId) {
  try {
    const mapa = JSON.parse(window.sessionStorage.getItem(ORIGEN_KEY) || '{}')
    return typeof mapa[businessDocumentId] === 'string' ? mapa[businessDocumentId] : null
  } catch {
    return null
  }
}

function getOrCreateSessionId() {
  if (!import.meta.client) return null
  try {
    let sid = window.localStorage.getItem(SESSION_KEY)
    if (!sid) {
      sid = (crypto?.randomUUID?.() ?? `sid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`)
      window.localStorage.setItem(SESSION_KEY, sid)
    }
    return sid
  } catch {
    return `anon_${Date.now().toString(36)}`
  }
}

/**
 * Composable para registrar eventos de tráfico por negocio.
 * El backend deduplica por (business, type, sessionId) en ventana de 30 min.
 */
export function useBusinessEvents() {
  const config = useRuntimeConfig()
  const base = config.public.apiBase

  async function track(businessDocumentId, type) {
    if (!import.meta.client || !businessDocumentId || !type) return
    const sessionId = getOrCreateSessionId()
    if (!sessionId) return
    try {
      await $fetch(`${base}/business-events`, {
        method: 'POST',
        body: { data: { business: businessDocumentId, type, sessionId, source: origenDe(businessDocumentId) ?? undefined } },
      })
    } catch (err) {
      if (import.meta.dev) console.warn('[track]', type, err?.message)
    }
  }

  return { track }
}
