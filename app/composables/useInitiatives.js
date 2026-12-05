import { mapIniciativa, mapAtractivo, mapNegocio } from '~/utils/strapi'

/**
 * Iniciativas de zona (Conecta Valles y las que vengan). Ver backend/CLAUDE.md →
 * "Iniciativas de zona".
 *
 * Lecturas públicas sin JWT (rol Public), como el resto del sitio. El flujo del
 * dueño (`mine`, solicitar, salir) manda el JWT explícito, igual que
 * useMisNegocios: useApi no lo manda.
 */

export const MIEMBROS_PAGE_SIZE = 24

/**
 * Iniciativa + atractivos, en SSR. `iniciativa === null` con `apiCaida === false`
 * = no existe o está en borrador → la página responde 404.
 */
export function useIniciativa(slug) {
  const base = useRuntimeConfig().public.apiBase

  // `listo` es la promesa de useAsyncData: la página la espera (`await listo`)
  // para tener los datos en SSR antes de decidir si responde 404.
  const listo = useAsyncData(
    `iniciativa|${slug}`,
    async () => {
      const [iniRes, atrRes] = await Promise.all([
        $fetch(`${base}/initiatives/${encodeURIComponent(slug)}`).catch((e) =>
          e?.statusCode === 404 || e?.response?.status === 404 ? null : undefined,
        ),
        $fetch(`${base}/attractions`, {
          query: {
            'filters[initiatives][slug][$eq]': slug,
            'pagination[pageSize]': 50,
          },
        }).catch(() => ({ data: [] })),
      ])
      return {
        apiCaida: iniRes === undefined,
        iniciativa: iniRes?.data ?? null,
        atractivos: atrRes?.data ?? [],
      }
    },
  )
  const { data, pending, error } = listo

  const iniciativa = computed(() => mapIniciativa(data.value?.iniciativa))
  const atractivos = computed(() => (data.value?.atractivos ?? []).map(mapAtractivo).filter(Boolean))
  const apiCaida = computed(() => !!data.value?.apiCaida)

  return { iniciativa, atractivos, apiCaida, pending, error, listo }
}

/**
 * Negocios miembros con filtros por municipio y categoría (por slug). La API
 * acepta SOLO `city`, `category`, `page` y `pageSize`: cualquier filters[...] se
 * ignora. `meta.cities` y `meta.categories` traen las opciones de los filtros.
 */
export function useMiembrosIniciativa(slug, filtros) {
  const base = useRuntimeConfig().public.apiBase

  const query = computed(() => {
    const f = toValue(filtros) ?? {}
    return {
      ...(f.city ? { city: f.city } : {}),
      ...(f.category ? { category: f.category } : {}),
      page: f.pagina ?? 1,
      pageSize: MIEMBROS_PAGE_SIZE,
    }
  })
  const key = computed(() => {
    const q = query.value
    return `iniciativa-miembros|${slug}|${q.city ?? ''}|${q.category ?? ''}|${q.page}`
  })

  const listo = useFetch(`${base}/initiatives/${encodeURIComponent(slug)}/members`, {
    key,
    query,
  })
  const { data, pending, error } = listo

  const miembros = computed(() => (data.value?.data ?? []).map(mapNegocio).filter(Boolean))
  const meta = computed(() => data.value?.meta ?? null)

  return { miembros, meta, pending, error, listo }
}

/** Términos vigentes de una iniciativa. */
export function useTerminosIniciativa(slug) {
  const base = useRuntimeConfig().public.apiBase
  const listo = useAsyncData(`iniciativa-terminos|${slug}`, async () => {
    const res = await $fetch(`${base}/initiatives/${encodeURIComponent(slug)}/terms`).catch((e) =>
      e?.statusCode === 404 || e?.response?.status === 404 ? { data: null } : undefined,
    )
    return { apiCaida: res === undefined, terminos: res?.data ?? null }
  })
  const { data, pending, error } = listo
  const terminos = computed(() => data.value?.terminos ?? null)
  const apiCaida = computed(() => !!data.value?.apiCaida)
  return { terminos, apiCaida, pending, error, listo }
}

/**
 * Flujo del dueño en "Mis negocios".
 *
 * `porNegocio` indexa la respuesta de `GET /initiative-memberships/mine` por el
 * documentId del negocio, para cruzarla con useMisNegocios sin otra consulta.
 */
export function useMisIniciativas() {
  const base = useRuntimeConfig().public.apiBase
  const { token, user } = useAuthStore()
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }

  const { data, pending, error, refresh } = useFetch(`${base}/initiative-memberships/mine`, {
    key: `mis-iniciativas|${user?.id ?? 'anon'}`,
    headers,
    // Solo en el cliente: depende de la sesión y no aporta nada al HTML.
    server: false,
  })

  const porNegocio = computed(() => {
    const mapa = {}
    for (const entrada of data.value?.data ?? []) {
      if (entrada?.business?.documentId) mapa[entrada.business.documentId] = entrada
    }
    return mapa
  })

  async function unirse({ business, initiative, termsVersion }) {
    return $fetch(`${base}/initiative-memberships`, {
      method: 'POST',
      headers,
      body: { data: { business, initiative, termsVersion } },
    })
  }

  async function salir(membershipDocumentId) {
    return $fetch(`${base}/initiative-memberships/${membershipDocumentId}/withdraw`, {
      method: 'POST',
      headers,
    })
  }

  return { porNegocio, pending, error, refresh, unirse, salir }
}

/**
 * Error de la API → mensaje para el dueño. Los códigos los define el controller
 * de initiative-membership (backend).
 */
export function mensajeErrorIniciativa(e) {
  const err = e?.data?.error
  const code = err?.details?.code
  switch (code) {
    case 'TERMS_OUTDATED':
      return { code, texto: 'Los términos se actualizaron mientras los leías. Revísalos de nuevo y vuelve a aceptarlos.' }
    case 'REAPPLY_COOLDOWN':
      return { code, texto: 'Podrás volver a solicitarlo 24 horas después de tu última solicitud.', canReapplyAt: err.details.canReapplyAt }
    case 'NOT_ELIGIBLE':
      return { code, texto: motivoNoElegible(err.details.reason) }
    case 'MEMBERSHIP_EXISTS':
      return { code, texto: 'Ya habías enviado esta solicitud. Actualizamos su estado.' }
    case 'NO_TERMS':
      return { code, texto: 'La iniciativa todavía no publica sus términos. Intenta más tarde.' }
    default:
      if (e?.statusCode === 429 || e?.response?.status === 429) {
        return { code: 'RATE_LIMIT', texto: 'Demasiados intentos. Espera un momento y vuelve a intentarlo.' }
      }
      return { code: null, texto: err?.message || 'No pudimos enviar tu solicitud. Intenta de nuevo.' }
  }
}

export function motivoNoElegible(reason) {
  switch (reason) {
    case 'not_published': return 'Publica tu negocio para poder unirte.'
    case 'archived':      return 'Tu negocio está archivado.'
    case 'no_city':       return 'Tu negocio no tiene municipio asignado.'
    case 'out_of_zone':   return 'Tu municipio no forma parte de esta iniciativa.'
    default:              return 'Este negocio no puede unirse por ahora.'
  }
}
