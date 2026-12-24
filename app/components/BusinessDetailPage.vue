<script setup>
import {
  ChevronLeft, ChevronRight, Star, MapPin, Share2, Phone, Check, Clock, Image as ImageIcon, Map, X, FileText, Download,
  Mail, Globe, CreditCard, Banknote, ArrowLeftRight,
  Link as LinkIcon, MoreHorizontal, QrCode,
} from '@lucide/vue'
import {
  Dialog, DialogPanel, DialogTitle, TransitionRoot, TransitionChild,
  Popover, PopoverButton, PopoverPanel,
} from '@headlessui/vue'
import Swal from 'sweetalert2'
import { buildBusinessJsonLd, buildBreadcrumbJsonLd, serializeJsonLd, ogImageDe } from '~/utils/seo'
import { citySegmentFor, businessUrl } from '~/utils/urls'
import { momentoLocal } from '~/utils/horario'

// El layout lo declaran las páginas que montan este componente
// (pages/[city]/[slug].vue y pages/negocios/[slug]/index.vue):
// definePageMeta dentro de un componente no hace nada y avisa en consola.

const route = useRoute()
const abiertoAhora = useAbiertoAhora()
const router = useRouter()
const slug = computed(() => route.params.slug)
const citySegment = computed(() => String(route.params.city ?? '').toLowerCase())
const { negocio, pending, error, refresh: refreshNegocio } = useNegocio(slug)

// Si la ciudad de la URL no coincide con la del negocio, hacemos silent
// redirect al slug correcto (solo cliente). El canonical siempre apunta a
// la URL correcta, así que Google no indexa duplicados aunque llegue tráfico
// a la variante equivocada.
watchEffect(() => {
  if (!import.meta.client || !negocio.value) return
  const expected = citySegmentFor(negocio.value)
  if (citySegment.value !== expected) {
    router.replace(businessUrl(negocio.value))
  }
})

const { track: trackBusinessEvent } = useBusinessEvents()

// Dispara profile_view una sola vez por carga cuando el negocio ya está resuelto.
// El backend deduplica por sesión (30 min), así que recargas repetidas del mismo
// usuario no inflan el contador.
const viewTracked = ref(false)
watch(negocio, (n) => {
  if (n?.documentId && !viewTracked.value) {
    viewTracked.value = true
    trackBusinessEvent(n.documentId, 'profile_view')
  }
}, { immediate: true })

function handlePhoneClick() {
  if (negocio.value?.documentId) trackBusinessEvent(negocio.value.documentId, 'phone_click')
}

function handleWhatsappClick() {
  if (negocio.value?.documentId) trackBusinessEvent(negocio.value.documentId, 'whatsapp_click')
}

const primaryPhone = computed(() => {
  const phones = negocio.value?.phones ?? []
  return phones.find(p => p.isPrimary) ?? phones[0] ?? null
})

// wa.me exige el número internacional sin "+". Los teléfonos capturados a 10
// dígitos son de México: sin el 52 el enlace abre un chat con nadie.
const whatsappUrl = computed(() => {
  const phone = (negocio.value?.phones ?? []).find(p => p.hasWhatsapp)
  if (!phone?.number) return ''
  const digits = phone.number.replace(/\D/g, '')
  return `https://wa.me/${digits.length === 10 ? `52${digits}` : digits}`
})

const activeTab = ref('informacion')

// Menú estructurado (secciones + platillos). El menú en PDF/imágenes se
// conserva como respaldo: la mayoría de los negocios solo tiene eso.
const menuSections = computed(() => negocio.value?.menuSections ?? [])
const hasStructuredMenu = computed(() => menuSections.value.some(s => s.items.length > 0))
const hasLegacyMenu = computed(() => !!negocio.value?.menuPdf?.url || (negocio.value?.menuImages ?? []).length > 0)
const hasMenu = computed(() => hasStructuredMenu.value || hasLegacyMenu.value)

const menuItemCount = computed(() =>
  menuSections.value.reduce((acc, s) => acc + s.items.length, 0)
)
const menuPreviewItems = computed(() =>
  menuSections.value.flatMap(s => s.items).slice(0, 4)
)
const menuPriceFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency', currency: 'MXN', minimumFractionDigits: 0, maximumFractionDigits: 2,
})

// Casi ningún negocio tiene fotos todavía: una pestaña o un bloque que solo
// muestra recuadros vacíos se lee como ficha rota, así que se esconden.
const hasPhotos = computed(() => (negocio.value?.photos ?? []).some(p => p?.url))

const tabs = computed(() => {
  const base = [
    { id: 'informacion', label: 'Información' },
    { id: 'resenas',     label: 'Reseñas' },
  ]
  if (hasMenu.value) base.splice(1, 0, { id: 'menu', label: 'Menú' })
  if (hasPhotos.value) base.push({ id: 'fotos', label: 'Fotos' })
  return base
})

const hasReviews = computed(() => (negocio.value?.ratingCount ?? 0) > 0)

const hasAbout = computed(() => {
  const n = negocio.value
  return !!(n?.description || n?.tags?.length || n?.amenities?.length || n?.paymentMethods?.length)
})

watch(tabs, (list) => {
  const q = route.query.tab
  if (typeof q === 'string' && list.some(t => t.id === q)) {
    activeTab.value = q
  }
}, { immediate: true })

const menuLightbox = ref({ open: false, index: 0 })
function openMenuLightbox(i) { menuLightbox.value = { open: true, index: i } }
function closeMenuLightbox()  { menuLightbox.value.open = false }
function menuPrev() {
  const total = negocio.value?.menuImages?.length ?? 0
  if (!total) return
  menuLightbox.value.index = (menuLightbox.value.index - 1 + total) % total
}
function menuNext() {
  const total = negocio.value?.menuImages?.length ?? 0
  if (!total) return
  menuLightbox.value.index = (menuLightbox.value.index + 1) % total
}

const photoLightbox = ref({ open: false, index: 0 })
function openPhotoLightbox(i) { photoLightbox.value = { open: true, index: i } }
function closePhotoLightbox()  { photoLightbox.value.open = false }
function photoPrev() {
  const total = negocio.value?.photos?.length ?? 0
  if (!total) return
  photoLightbox.value.index = (photoLightbox.value.index - 1 + total) % total
}
function photoNext() {
  const total = negocio.value?.photos?.length ?? 0
  if (!total) return
  photoLightbox.value.index = (photoLightbox.value.index + 1) % total
}

const DAY_LABELS = { mon: 'Lunes', tue: 'Martes', wed: 'Miércoles', thu: 'Jueves', fri: 'Viernes', sat: 'Sábado', sun: 'Domingo' }
const DAY_ORDER  = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
// Día de hoy en Jalisco, no el del reloj del proceso: en SSR el servidor va
// en UTC y desde las 18:00 locales resaltaba el día siguiente.
const todayKey   = momentoLocal().day

const sortedHours = computed(() =>
  [...(negocio.value?.hours ?? [])].sort((a, b) => {
    const dayDiff = DAY_ORDER.indexOf(a.dayOfWeek) - DAY_ORDER.indexOf(b.dayOfWeek)
    if (dayDiff !== 0) return dayDiff
    return (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  })
)

/**
 * Agrupa horarios por día para renderizar shifts partidos como una sola fila con múltiples franjas.
 */
const hoursByDay = computed(() => {
  const grouped = DAY_ORDER.map(day => ({
    dayOfWeek: day,
    label: DAY_LABELS[day],
    shifts: [],
    isClosed: false,
  }))
  const map = Object.fromEntries(grouped.map(g => [g.dayOfWeek, g]))
  for (const row of sortedHours.value) {
    const g = map[row.dayOfWeek]
    if (!g) continue
    if (row.isClosed) g.isClosed = true
    else g.shifts.push(row)
  }
  return grouped
})

function formatShift(row) {
  if (row.is24Hours) return '24 horas'
  const start = formatTime(row.openTime)
  const end = formatTime(row.closeTime)
  return row.crossesMidnight ? `${start} – ${end} (día sig.)` : `${start} – ${end}`
}

function formatTime(t) {
  if (!t) return ''
  const [h, m] = t.split(':')
  const hour = parseInt(h)
  return `${hour > 12 ? hour - 12 : hour || 12}:${m} ${hour >= 12 ? 'pm' : 'am'}`
}

const PAYMENT_METHOD_META = {
  cash:     { label: 'Efectivo',      icon: Banknote,       color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-100' },
  transfer: { label: 'Transferencia', icon: ArrowLeftRight, color: 'text-blue-700',    bg: 'bg-blue-50',    border: 'border-blue-100' },
  card:     { label: 'Tarjeta',       icon: CreditCard,     color: 'text-purple-700',  bg: 'bg-purple-50',  border: 'border-purple-100' },
}

const PRICE_LEVEL_MAP = { budget: 1, moderate: 2, expensive: 3, luxury: 4 }

const priceLabel = computed(() => {
  const p = negocio.value?.priceLevel
  if (p == null || p === '') return ''
  const n = typeof p === 'number' ? p : PRICE_LEVEL_MAP[String(p).toLowerCase()]
  if (!n || n < 1) return ''
  return '$'.repeat(Math.min(4, n))
})

const showMapModal = ref(false)
const shareCopied = ref(false)
const canNativeShare = ref(false)
const shareBtnEl = ref(null)
const sharePanelStyle = ref({ top: '0px', left: '0px' })

onMounted(() => { canNativeShare.value = typeof navigator !== 'undefined' && !!navigator.share })

function positionSharePanel() {
  const el = shareBtnEl.value?.$el ?? shareBtnEl.value
  const rect = el?.getBoundingClientRect?.()
  if (!rect) return
  const PANEL_W = 256
  const gap = 8
  let left = rect.right - PANEL_W
  if (left < 8) left = 8
  const maxLeft = window.innerWidth - PANEL_W - 8
  if (left > maxLeft) left = maxLeft
  sharePanelStyle.value = {
    top: `${rect.bottom + gap}px`,
    left: `${left}px`,
  }
}

// Se comparte la URL canónica pública (la misma del og:url), no
// window.location.href: dentro del WebView de Android eso es
// https://localhost/... por el androidScheme de Capacitor, y el link
// compartido llegaba roto a WhatsApp/Facebook.
const shareUrl = computed(() => seoUrl.value)

const shareOptions = computed(() => {
  const url = shareUrl.value
  const title = negocio.value?.name ?? ''
  const text = negocio.value?.shortDescription ?? negocio.value?.description ?? ''
  const encUrl = encodeURIComponent(url)
  const encText = encodeURIComponent(text)
  const encTitleUrl = encodeURIComponent(`${title} ${url}`.trim())
  return [
    { key: 'whatsapp', label: 'WhatsApp', href: `https://wa.me/?text=${encTitleUrl}`, iconColor: 'text-[#25D366]', bg: 'bg-[#25D366]/10' },
    { key: 'facebook', label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}`, iconColor: 'text-[#1877F2]', bg: 'bg-[#1877F2]/10' },
    { key: 'x',        label: 'X',        href: `https://twitter.com/intent/tweet?text=${encText}&url=${encUrl}`, iconColor: 'text-black', bg: 'bg-black/5' },
    { key: 'telegram', label: 'Telegram', href: `https://t.me/share/url?url=${encUrl}&text=${encText}`, iconColor: 'text-[#0088cc]', bg: 'bg-[#0088cc]/10' },
    { key: 'email',    label: 'Email',    href: `mailto:?subject=${encodeURIComponent(title)}&body=${encTitleUrl}`, iconColor: 'text-brand-azulgris', bg: 'bg-slate-100' },
  ]
})

async function copyShareLink(closeFn) {
  if (!import.meta.client || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(shareUrl.value)
    shareCopied.value = true
    setTimeout(() => { shareCopied.value = false }, 2000)
  } catch {
    /* ignore */
  } finally {
    closeFn?.()
  }
}

async function nativeShare(closeFn) {
  if (!import.meta.client || !navigator.share || !negocio.value) return
  try {
    await navigator.share({
      title: negocio.value.name,
      text: negocio.value.shortDescription ?? negocio.value.description ?? '',
      url: shareUrl.value,
    })
  } catch (err) {
    if (err?.name !== 'AbortError') console.warn('Share failed', err)
  } finally {
    closeFn?.()
  }
}

const mapDirectionsUrl = computed(() => {
  if (!negocio.value) return ''
  const g = negocio.value.geo
  if (g?.lat != null && g?.lng != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lng}`
  }
  const q = encodeURIComponent(fullAddress.value || negocio.value.name || '')
  return `https://www.google.com/maps/search/?api=1&query=${q}`
})

const hasLocation = computed(() =>
  !!(negocio.value?.mapEmbedUrl || negocio.value?.geo || fullAddress.value)
)

function openMap() {
  if (negocio.value?.mapEmbedUrl) {
    showMapModal.value = true
  } else if (import.meta.client) {
    window.open(mapDirectionsUrl.value, '_blank', 'noopener')
  }
}

const fullAddress = computed(() => {
  if (!negocio.value) return ''
  const addrLower = (negocio.value.address ?? '').toLowerCase()
  const parts = [negocio.value.address]
  const nb = negocio.value.neighborhood?.name
  if (nb && !addrLower.includes(nb.toLowerCase())) parts.push(nb)
  const c = negocio.value.city?.name
  if (c && !addrLower.includes(c.toLowerCase())) parts.push(c)
  return parts.filter(Boolean).join(', ')
})

const cityStore = useCityStore()
const siteUrl = useRuntimeConfig().public.siteUrl

// Muchos nombres importados por scraping terminan en punto ("Punto Parrilla.").
// En la ficha se respeta tal cual; en título y descripción dejaba "Parrilla. —"
// y "Parrilla.:". Solo se quita un punto suelto al final, no el de "Hnos.".
const nombreSeo = computed(() => {
  const nombre = (negocio.value?.name ?? '').trim()
  return /[^.\s]{4,}\.$/.test(nombre) ? nombre.slice(0, -1) : nombre
})

const seoTitle = computed(() => {
  if (!negocio.value) return 'Cargando...'
  const cityLabel = negocio.value.city?.name
    ? `${negocio.value.city.name}, Jalisco`
    : cityStore.activeCityLabel
  return `${nombreSeo.value} — ${cityLabel} | Mandaditoz`
})

// Sin descripción propia se arma una con lo que sí hay (categoría, colonia,
// municipio, contacto): la frase fija de antes se repetía en cientos de fichas
// y Google la trata como contenido duplicado.
const seoDescription = computed(() => {
  const n = negocio.value
  if (!n) return 'Encuentra este negocio en Mandaditoz.'
  const propia = (n.shortDescription || n.description || '').replace(/\s+/g, ' ').trim()
  if (propia.length >= 50) return recortar(propia, 160)

  const lugar = [n.neighborhood?.name, n.city?.name && !n.visibleInAllCities ? n.city.name : null]
    .filter(Boolean).join(', ')
  const que = n.category?.name ? `${n.category.name} en ${lugar || 'Jalisco'}` : `Negocio en ${lugar || 'Jalisco'}`
  const datos = [
    n.phones?.length && 'teléfono',
    n.hours?.length && 'horario',
    fullAddress.value && 'cómo llegar',
  ].filter(Boolean)
  const cola = datos.length ? ` Consulta ${datos.join(', ').replace(/, ([^,]*)$/, ' y $1')}.` : ''
  return recortar(`${nombreSeo.value}: ${que}.${propia ? ` ${propia}.` : ''}${cola}`, 160)
})

function recortar(texto, max) {
  if (texto.length <= max) return texto
  const corte = texto.slice(0, max - 1)
  return `${corte.slice(0, corte.lastIndexOf(' ')).replace(/[.,;:]$/, '')}…`
}

// null = sin foto propia: se queda la imagen por defecto de app.vue.
const seoImageData = computed(() => {
  const n = negocio.value
  if (!n) return null
  return ogImageDe(n.coverPhoto)
    ?? ogImageDe(n.photos?.[0])
    ?? ogImageDe(n.logo, { cuadrada: true })
})
const seoImage = computed(() => seoImageData.value?.url ?? `${siteUrl}/og-default.jpg`)

// Canonical siempre apunta a la URL correcta del negocio (usando el helper),
// independientemente del segmento de ciudad que aparezca en route.path. Esto
// previene contenido duplicado si alguien accede con una ciudad equivocada.
const seoUrl = computed(() => negocio.value
  ? `${siteUrl}${businessUrl(negocio.value)}`
  : `${siteUrl}${route.path}`,
)

useSeoMeta({
  title: () => seoTitle.value,
  description: () => seoDescription.value,

  // 'website' y no 'business.business': ese tipo exige business:contact_data:*
  // y el depurador de Facebook lo marca como error si faltan.
  ogType: 'website',
  ogTitle: () => seoTitle.value,
  ogDescription: () => seoDescription.value,
  ogImage: () => seoImage.value,
  ogImageWidth: () => (seoImageData.value ? seoImageData.value.width : 1200),
  ogImageHeight: () => (seoImageData.value ? seoImageData.value.height : 630),
  ogImageType: () => (seoImageData.value ? seoImageData.value.type : 'image/jpeg'),
  ogImageAlt: () => (negocio.value ? nombreSeo.value : null),
  ogUrl: () => seoUrl.value,

  twitterCard: 'summary_large_image',
  twitterTitle: () => seoTitle.value,
  twitterDescription: () => seoDescription.value,
  twitterImage: () => seoImage.value,
})

// JSON-LD (schema.org) — LocalBusiness + BreadcrumbList.
// Habilita rich results en Google: estrellas, horario, dirección, precio.
const jsonLdScripts = computed(() => {
  if (!negocio.value) return []
  const scripts = []
  const biz = buildBusinessJsonLd(negocio.value, { siteUrl, pageUrl: seoUrl.value })
  if (biz) {
    scripts.push({
      type: 'application/ld+json',
      innerHTML: serializeJsonLd(biz),
    })
  }
  const seg = citySegmentFor(negocio.value)
  const crumbs = [
    { name: 'Inicio', url: `${siteUrl}/` },
    { name: negocio.value.city?.name ?? 'Jalisco', url: `${siteUrl}/${seg}` },
    ...(negocio.value.category
      ? [{ name: negocio.value.category.name, url: `${siteUrl}/${seg}/${negocio.value.category.slug}` }]
      : []),
    { name: negocio.value.name, url: seoUrl.value },
  ]
  scripts.push({
    type: 'application/ld+json',
    innerHTML: serializeJsonLd(buildBreadcrumbJsonLd(crumbs)),
  })
  return scripts
})

useHead(() => ({
  link: [{ rel: 'canonical', href: seoUrl.value }],
  script: jsonLdScripts.value,
}))

const { isLoggedIn, user, token } = useAuthStore()
const { submitClaim} = useClaim()

// Hero: mismo efecto de hora del día que el hero de index.vue (cielo,
// sol/luna, brillo de lámparas). De día el cielo es claro como en index,
// así que los textos/badges que dependían de tinta blanca fija cambian a
// tinta oscura (heroOnLight) para mantener el contraste.
const { heroPeriod, heroTheme, heroBackground, heroCityscapeOpacity, heroCelestialStyle, heroLampGlow } = useHeroTimeOfDay()
const heroOnLight = computed(() => heroPeriod.value === 'day')

const isOwner = ref(false)
const qrOpen = ref(false)

async function checkOwnership() {
  if (!import.meta.client || !token || !slug.value) {
    isOwner.value = false
    return
  }
  try {
    const apiBase = useRuntimeConfig().public.apiBase
    const res = await $fetch(`${apiBase}/businesses/mine`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    const list = res?.data ?? []
    isOwner.value = list.some(n => n?.slug === slug.value)
  } catch {
    isOwner.value = false
  }
}

watch([slug, () => user?.id], checkOwnership, { immediate: true })

// Reclamar negocio
const showClaimModal = ref(false)
const claimForm = ref({ nombre: '', rol: 'owner', telefono: '', mensaje: '' })
const claimSending = ref(false)
const claimSent = ref(false)
const claimError = ref(null)

const ROLES = [
  { value: 'owner',    label: 'Dueño' },
  { value: 'manager',  label: 'Gerente' },
  { value: 'employee', label: 'Empleado' },
  { value: 'other',    label: 'Otro' },
]

function handleClaim() {
  if (!isLoggedIn) {
    router.push(`/login?redirect=${route.fullPath}`)
    return
  }
  // displayName y no username: el username del comensal es su teléfono.
  claimForm.value = { nombre: user?.displayName ?? '', rol: 'owner', telefono: '', mensaje: '' }
  claimSent.value = false
  claimError.value = null
  showClaimModal.value = true
}

async function submitClaimForm() {
  claimSending.value = true
  claimError.value = null
  try {
    await submitClaim({
      businessDocumentId: negocio.value.documentId,
      claimantName: claimForm.value.nombre,
      claimantRole: claimForm.value.rol,
      claimantPhone: claimForm.value.telefono,
      notes: claimForm.value.mensaje,
    })
    claimSent.value = true
  } catch (e) {
    // El backend explica los rechazos esperables ("ya tiene dueño", "ya
    // enviaste una solicitud"); el genérico queda para fallos de red.
    claimError.value = e?.data?.error?.message || 'Ocurrió un error al enviar la solicitud. Intenta de nuevo.'
  } finally {
    claimSending.value = false
  }
}

// -- Reseñas ------------------------------------------------------------------
const businessDocId = computed(() => negocio.value?.documentId ?? null)
const { reviews, pending: reviewsPending, hasMore: reviewsHasMore, refresh: refreshReviews, loadMore: loadMoreReviews } = useReviews(businessDocId)
const { deleteReview } = useReviewSubmit()

const reviewModalOpen = ref(false)
const editingReview = ref(null)
const responseModalOpen = ref(false)
const respondingReview = ref(null)

const myReview = computed(() => {
  const uid = user?.id
  if (!uid) return null
  return reviews.value.find(r => r.author?.id === uid) ?? null
})

async function openWriteReview() {
  // Sin cuenta tambien se puede reseñar: el modal pide nombre y la reseña
  // entra a moderación. Solo los usuarios con cuenta tienen "mi reseña".
  if (!isLoggedIn) {
    editingReview.value = null
    reviewModalOpen.value = true
    return
  }
  if (myReview.value) {
    const result = await Swal.fire({
      icon: 'info',
      title: 'Ya reseñaste este negocio',
      text: 'Solo puedes publicar una reseña por negocio. ¿Quieres editar la que ya tienes?',
      showCancelButton: true,
      confirmButtonText: 'Editar mi reseña',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#1D5A8A',
      cancelButtonColor: '#94A3B8',
    })
    if (!result.isConfirmed) return
    editingReview.value = myReview.value
    reviewModalOpen.value = true
    return
  }
  editingReview.value = null
  reviewModalOpen.value = true
}

function openEditReview(review) {
  editingReview.value = review
  reviewModalOpen.value = true
}

async function onDeleteReview(review) {
  if (!import.meta.client) return
  if (!window.confirm('¿Borrar tu reseña? Esta acción no se puede deshacer.')) return
  try {
    await deleteReview(review.documentId)
    await refreshReviews()
    await refreshNegocio?.()
  } catch {
    if (import.meta.client) window.alert('No se pudo borrar la reseña.')
  }
}

function openRespond(review) {
  respondingReview.value = review
  responseModalOpen.value = true
}

async function onReviewSaved() {
  await refreshReviews()
  await refreshNegocio?.()
}
</script>

<template>
  <div>

    <!-- Loading -->
    <div v-if="pending" class="flex items-center justify-center min-h-96">
      <div class="w-8 h-8 border-4 border-brand-primary border-t-transparent rounded-full animate-spin" />
    </div>

    <!-- Error -->
    <div v-else-if="error || !negocio" class="flex flex-col items-center justify-center min-h-96 gap-4 text-center px-6">
      <p class="font-display font-black text-2xl text-brand-text">Negocio no encontrado</p>
      <p class="text-brand-azulgris text-sm">No pudimos encontrar el negocio que buscas.</p>
      <a href="/list" class="btn-primary">Ver directorio</a>
    </div>

    <!-- Content -->
    <template v-else>

      <!-- Breadcrumb -->
      <div class="bg-white border-b border-gray-100 px-6 md:px-12 py-3">
        <div class="max-w-6xl mx-auto">
          <nav class="flex items-center gap-2 text-sm">
            <a href="/" class="text-brand-primary hover:underline">Inicio</a>
            <span class="text-gray-400">›</span>
            <a :href="`/${citySegmentFor(negocio)}`" class="text-brand-primary hover:underline">{{ negocio.city?.name ?? 'Jalisco' }}</a>
            <span class="text-gray-400">›</span>
            <a
              v-if="negocio.category"
              :href="`/${citySegmentFor(negocio)}/${negocio.category.slug}`"
              class="text-brand-primary hover:underline"
            >{{ negocio.category.name }}</a>
            <span v-else class="text-brand-azulgris">Directorio</span>
            <span class="text-gray-400">›</span>
            <span class="text-brand-text font-medium">{{ negocio.name }}</span>
          </nav>
        </div>
      </div>

      <!-- Hero -->
      <div
        class="relative overflow-hidden px-6 md:px-12 py-8 transition-[background] duration-1000"
        :style="{ backgroundImage: heroBackground }"
      >

        <!-- Cover photo background -->
        <img
          v-if="negocio.coverPhoto?.url"
          :src="negocio.coverPhoto.url"
          :alt="negocio.coverPhoto.alternativeText ?? negocio.name"
          fetchpriority="high"
          class="absolute inset-0 w-full h-full object-cover opacity-20"
        />

        <!-- Sol / luna: posición y color según la hora del día -->
        <div
          class="pointer-events-none absolute rounded-full z-0 transition-all duration-1000"
          :style="heroCelestialStyle"
          aria-hidden="true"
        />

            <!-- Background cityscape -->
        <div
          class="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 md:left-auto md:right-0 md:translate-x-0 z-0 transition-opacity duration-1000"
          :style="{ opacity: heroCityscapeOpacity }"
        >
          <svg viewBox="0 0 640 170" width="640" height="170" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <!-- Ground -->
            <rect x="0" y="157" width="640" height="13" fill="#C8D5E0"/>

            <!-- Building 1: Farmacia (green) -->
            <rect x="6" y="70" width="74" height="87" fill="#2A7A5F"/>
            <path d="M2,70 L82,70 L78,84 L6,84 Z" fill="#1F5A45"/>
            <path d="M2,84 Q9,78 16,84 Q23,78 30,84 Q37,78 44,84 Q51,78 58,84 Q65,78 72,84 Q79,78 82,84" fill="none" stroke="#1F5A45" stroke-width="2.5"/>
            <rect x="13" y="80" width="22" height="18" rx="2" fill="#B8D8C8"/>
            <rect x="45" y="80" width="22" height="18" rx="2" fill="#B8D8C8"/>
            <rect x="8" y="100" width="74" height="14" rx="2" fill="#E4F0EA"/>
            <rect x="35" y="103" width="14" height="3" fill="#2A7A5F"/>
            <rect x="41" y="101" width="3" height="7" fill="#2A7A5F"/>
            <rect x="28" y="122" width="24" height="35" fill="#1F5A45"/>
            <path d="M28,127 A12,12 0 0,1 52,127" fill="#1F5A45"/>

            <!-- Street lamp 1 -->
            <rect x="85" y="102" width="3" height="55" fill="#8094A8"/>
            <path d="M88,102 Q100,102 100,113 L100,122" fill="none" stroke="#8094A8" stroke-width="2.5" stroke-linecap="round"/>
            <g :opacity="heroLampGlow">
            <ellipse cx="100" cy="124" rx="7" ry="3.5" fill="#D48B1A"/>
            <ellipse cx="100" cy="123" rx="4" ry="2" fill="#F5D070"/>
            </g>

            <!-- Building 2: Tall oficina (blue) -->
            <rect x="97" y="38" width="64" height="119" fill="#1D5A8A"/>
            <rect x="105" y="50" width="18" height="14" rx="1" fill="#A8CCEA"/>
            <rect x="134" y="50" width="18" height="14" rx="1" fill="#A8CCEA"/>
            <rect x="105" y="72" width="18" height="14" rx="1" fill="#D48B1A" opacity="0.85"/>
            <rect x="134" y="72" width="18" height="14" rx="1" fill="#A8CCEA"/>
            <rect x="105" y="94" width="18" height="14" rx="1" fill="#A8CCEA"/>
            <rect x="134" y="94" width="18" height="14" rx="1" fill="#D48B1A" opacity="0.85"/>
            <rect x="113" y="129" width="30" height="28" rx="1" fill="#174D7A"/>

            <!-- Building 3: Iglesia (cream/colonial) -->
            <rect x="170" y="24" width="50" height="133" fill="#E8DFD0"/>
            <path d="M176,26 L214,26 L214,54 A19,19 0 0,1 176,54 Z" fill="#C8B89A"/>
            <rect x="191" y="8" width="4" height="20" fill="#8094A8"/>
            <rect x="185" y="14" width="16" height="4" fill="#8094A8"/>
            <rect x="177" y="62" width="14" height="20" rx="7" fill="#A8CCEA"/>
            <rect x="199" y="62" width="14" height="20" rx="7" fill="#A8CCEA"/>
            <rect x="178" y="120" width="26" height="37" fill="#C8B89A"/>
            <path d="M178,126 A13,13 0 0,1 204,126" fill="#C8B89A"/>
            <rect x="166" y="154" width="58" height="4" rx="1" fill="#B8A890"/>

            <!-- Tree between church and taco -->
            <rect x="228" y="132" width="6" height="25" fill="#6B7A8A"/>
            <ellipse cx="231" cy="122" rx="16" ry="17" fill="#2A7A5F"/>
            <ellipse cx="225" cy="126" rx="10" ry="12" fill="#3AAA80"/>

            <!-- Building 4: Tacos (terracotta) -->
            <rect x="246" y="74" width="90" height="83" fill="#B85030"/>
            <path d="M242,74 L340,74 L336,90 L246,90 Z" fill="#D4693A"/>
            <path d="M244,90 Q250,84 256,90 Q262,84 268,90 Q274,84 280,90 Q286,84 292,90 Q298,84 304,90 Q310,84 316,90 Q322,84 328,90 Q334,84 336,90" fill="none" stroke="#D4693A" stroke-width="2.5"/>
            <rect x="254" y="93" width="74" height="16" rx="3" fill="#F5E6D8"/>
            <rect x="261" y="97" width="8" height="3" rx="1" fill="#B85030"/>
            <rect x="273" y="97" width="12" height="3" rx="1" fill="#B85030"/>
            <rect x="289" y="97" width="10" height="3" rx="1" fill="#B85030"/>
            <rect x="303" y="97" width="8" height="3" rx="1" fill="#B85030"/>
            <rect x="252" y="114" width="30" height="22" rx="2" fill="#F0D5C0"/>
            <rect x="290" y="114" width="30" height="22" rx="2" fill="#F0D5C0"/>
            <rect x="262" y="124" width="26" height="33" rx="2" fill="#8B3518"/>

            <!-- Street lamp 2 -->
            <rect x="342" y="112" width="3" height="45" fill="#8094A8"/>
            <path d="M345,112 Q357,112 357,123 L357,131" fill="none" stroke="#8094A8" stroke-width="2.5" stroke-linecap="round"/>
            <g :opacity="heroLampGlow">
            <ellipse cx="357" cy="133" rx="7" ry="3.5" fill="#D48B1A"/>
            <ellipse cx="357" cy="132" rx="4" ry="2" fill="#F5D070"/>
            </g>

            <!-- Building 5: Abarrotes (gold) -->
            <rect x="352" y="54" width="78" height="103" fill="#D48B1A"/>
            <rect x="360" y="66" width="24" height="20" rx="2" fill="#FBF0D4"/>
            <rect x="396" y="66" width="24" height="20" rx="2" fill="#FBF0D4"/>
            <rect x="352" y="90" width="78" height="15" fill="#B87510"/>
            <rect x="362" y="93" width="10" height="3" rx="1" fill="#D48B1A"/>
            <rect x="376" y="93" width="14" height="3" rx="1" fill="#D48B1A"/>
            <rect x="394" y="93" width="10" height="3" rx="1" fill="#D48B1A"/>
            <rect x="370" y="118" width="28" height="39" rx="2" fill="#96630C"/>

            <!-- Small plant outside abarrotes -->
            <rect x="354" y="143" width="5" height="14" fill="#5A3A08"/>
            <ellipse cx="357" cy="137" rx="10" ry="11" fill="#2A7A5F"/>

            <!-- Tree -->
            <rect x="440" y="135" width="6" height="22" fill="#6B7A8A"/>
            <ellipse cx="443" cy="124" rx="15" ry="16" fill="#3AAA80"/>

            <!-- Building 6: Casa colonialita (sky blue) -->
            <rect x="456" y="80" width="68" height="77" fill="#5B9FD4"/>
            <polygon points="451,80 528,80 480,50" fill="#3D7AA8"/>
            <rect x="463" y="94" width="20" height="16" rx="2" fill="#C8E4F8"/>
            <rect x="493" y="94" width="20" height="16" rx="2" fill="#C8E4F8"/>
            <rect x="469" y="123" width="22" height="34" rx="2" fill="#3D7AA8"/>
            <circle cx="489" cy="141" r="2.5" fill="#D48B1A"/>

            <!-- Building 7: Tall dark right edge -->
            <rect x="532" y="34" width="112" height="123" fill="#1A2535"/>
            <rect x="540" y="48" width="16" height="13" rx="1" fill="#D48B1A" opacity="0.8"/>
            <rect x="562" y="48" width="16" height="13" rx="1" fill="#A8CCEA"/>
            <rect x="584" y="48" width="16" height="13" rx="1" fill="#A8CCEA"/>
            <rect x="608" y="48" width="16" height="13" rx="1" fill="#D48B1A" opacity="0.8"/>
            <rect x="540" y="68" width="16" height="13" rx="1" fill="#A8CCEA"/>
            <rect x="562" y="68" width="16" height="13" rx="1" fill="#D48B1A" opacity="0.8"/>
            <rect x="584" y="68" width="16" height="13" rx="1" fill="#D48B1A" opacity="0.8"/>
            <rect x="608" y="68" width="16" height="13" rx="1" fill="#A8CCEA"/>
            <rect x="540" y="88" width="16" height="13" rx="1" fill="#D48B1A" opacity="0.8"/>
            <rect x="562" y="88" width="16" height="13" rx="1" fill="#A8CCEA"/>
            <rect x="584" y="88" width="16" height="13" rx="1" fill="#A8CCEA"/>
            <rect x="608" y="88" width="16" height="13" rx="1" fill="#D48B1A" opacity="0.8"/>
            <rect x="540" y="108" width="16" height="13" rx="1" fill="#A8CCEA"/>
            <rect x="562" y="108" width="16" height="13" rx="1" fill="#D48B1A" opacity="0.8"/>
            <rect x="608" y="108" width="16" height="13" rx="1" fill="#A8CCEA"/>
            <rect x="560" y="130" width="28" height="27" rx="1" fill="#0D1925"/>
          </svg>
        </div>

        <div class="relative z-10 max-w-6xl mx-auto">

          <a
            href="/list"
            :class="[
              'inline-flex items-center gap-1 text-sm transition-colors mb-6',
              heroOnLight ? 'text-brand-text/60 hover:text-brand-text' : 'text-white/60 hover:text-white',
            ]"
          >
            <ChevronLeft class="w-4 h-4" />
            Volver a resultados
          </a>

          <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">

            <div class="flex items-start gap-5">
              <div class="w-20 h-20 rounded-2xl bg-slate-700 overflow-hidden flex items-center justify-center text-white font-bold text-3xl shrink-0">
                <img
                  v-if="negocio.logo?.url"
                  :src="negocio.logo.url"
                  :alt="negocio.logo.alternativeText ?? negocio.name"
                  class="w-full h-full object-cover"
                />
                <span v-else>{{ (negocio.name ?? '?').charAt(0) }}</span>
              </div>
              <div>
                <div class="flex items-center gap-3 flex-wrap">
                  <h1 :class="['font-display font-black text-3xl md:text-4xl leading-tight transition-colors duration-1000', heroTheme.heading]">{{ negocio.name ?? 'Sin nombre' }}</h1>
                  <span
                    v-if="negocio.isVerified"
                    :class="[
                      'inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium',
                      heroOnLight ? 'border-brand-text/20 bg-black/5 text-brand-text' : 'border-white/20 bg-white/10 text-white',
                    ]"
                  >
                    <Check class="w-3 h-3" />
                    Verificado
                  </span>
                  <!-- Iniciativas de zona (Conecta Valles...): campo calculado del backend. -->
                  <IniciativaInsignias
                    v-if="negocio.initiatives?.length"
                    :iniciativas="negocio.initiatives"
                    :sobre-claro="heroOnLight"
                  />
                </div>

                <p v-if="negocio.shortDescription" :class="['text-sm mt-2 leading-snug max-w-xl transition-colors duration-1000', heroTheme.tagline]">
                  {{ negocio.shortDescription }}
                </p>

                <div class="flex items-center gap-2 mt-2.5 flex-wrap">
                  <span
                    v-if="negocio.category"
                    class="text-xs font-medium px-2.5 py-0.5 rounded-full"
                    :class="negocio.category.color ? '' : 'bg-blue-900/70 text-blue-300'"
                    :style="negocio.category.color ? { backgroundColor: negocio.category.color + '40', color: negocio.category.color } : {}"
                  >
                    {{ negocio.category.name }}
                  </span>
                  <span
                    v-for="cat in negocio.secondaryCategories"
                    :key="cat.id ?? cat.slug"
                    :class="[
                      'text-xs font-medium px-2.5 py-0.5 rounded-full border',
                      heroOnLight ? 'bg-black/5 text-brand-text/70 border-black/10' : 'bg-white/10 text-white/80 border-white/10',
                    ]"
                  >
                    {{ cat.name }}
                  </span>
                  <span
                    v-if="priceLabel"
                    :class="[
                      'text-xs font-bold px-2.5 py-0.5 rounded-full',
                      heroOnLight ? 'bg-black/5 text-emerald-700' : 'bg-white/10 text-emerald-300',
                    ]"
                    :title="`Nivel de precio: ${priceLabel}`"
                  >
                    {{ priceLabel }}
                  </span>
                  <span
                    v-if="typeof abiertoAhora(negocio) === 'boolean'"
                    :class="[
                      'inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full',
                      abiertoAhora(negocio) ? 'bg-emerald-900/60 text-emerald-400' : 'bg-red-900/60 text-red-400',
                    ]"
                  >
                    <span :class="['w-1.5 h-1.5 rounded-full', abiertoAhora(negocio) ? 'bg-emerald-400' : 'bg-red-400']" />
                    {{ abiertoAhora(negocio) ? 'Abierto ahora' : 'Cerrado' }}
                  </span>
                </div>

                <div class="flex items-center gap-3 mt-3 flex-wrap">
                  <button
                    v-if="hasReviews"
                    type="button"
                    @click="activeTab = 'resenas'"
                    class="flex items-center gap-1.5 hover:opacity-90 transition-opacity"
                  >
                    <div class="flex gap-0.5">
                      <Star
                        v-for="i in 5"
                        :key="i"
                        :class="[
                          'w-4 h-4',
                          i <= Math.round(negocio.ratingAverage ?? 0)
                            ? 'text-amber-400 fill-amber-400'
                            : heroOnLight ? 'text-gray-300 fill-gray-300' : 'text-gray-600 fill-gray-600',
                        ]"
                      />
                    </div>
                    <span class="text-amber-400 font-black text-2xl leading-none ml-1">{{ (negocio.ratingAverage ?? 0).toFixed(1) }}</span>
                    <span :class="['text-sm transition-colors duration-1000', heroOnLight ? 'text-brand-text/50' : 'text-white/50']">{{ negocio.ratingCount }} {{ negocio.ratingCount === 1 ? 'reseña' : 'reseñas' }}</span>
                  </button>
                  <button
                    v-else-if="!isOwner"
                    type="button"
                    @click="activeTab = 'resenas'; openWriteReview()"
                    :class="[
                      'inline-flex items-center gap-1.5 text-sm font-medium transition-colors duration-1000 hover:underline',
                      heroOnLight ? 'text-brand-text/70' : 'text-white/70',
                    ]"
                  >
                    <Star class="w-4 h-4" />
                    Sin reseñas aún · Escribe la primera
                  </button>
                  <span
                    v-if="fullAddress && (hasReviews || !isOwner)"
                    :class="['hidden sm:inline select-none transition-colors duration-1000', heroOnLight ? 'text-brand-text/20' : 'text-white/20']"
                  >|</span>
                  <div v-if="fullAddress" :class="['flex items-center gap-1.5 text-sm transition-colors duration-1000', heroTheme.hint]">
                    <MapPin class="w-4 h-4 shrink-0" />
                    <span>{{ fullAddress }}</span>
                  </div>
                </div>
              </div>
            </div>

            <div class="flex items-center gap-3 shrink-0">
              <Popover class="relative">
                <PopoverButton
                  ref="shareBtnEl"
                  @click="positionSharePanel"
                  :class="[
                    'flex items-center gap-2 px-5 py-2.5 rounded-xl border text-sm font-semibold transition-colors focus:outline-none',
                    heroOnLight
                      ? 'border-brand-text/20 bg-black/5 text-brand-text hover:bg-black/10'
                      : 'border-white/20 bg-white/10 text-white hover:bg-white/20',
                  ]"
                >
                  <Check v-if="shareCopied" class="w-4 h-4" />
                  <Share2 v-else class="w-4 h-4" />
                  {{ shareCopied ? 'Copiado' : 'Compartir' }}
                </PopoverButton>
                <Teleport to="body">
                  <transition
                    enter-active-class="transition duration-100 ease-out"
                    enter-from-class="transform scale-95 opacity-0"
                    enter-to-class="transform scale-100 opacity-100"
                    leave-active-class="transition duration-75 ease-in"
                    leave-from-class="transform scale-100 opacity-100"
                    leave-to-class="transform scale-95 opacity-0"
                  >
                    <PopoverPanel
                      v-slot="{ close }"
                      :style="sharePanelStyle"
                      class="fixed w-64 origin-top-right rounded-2xl bg-white shadow-xl ring-1 ring-black/5 z-[100] overflow-hidden"
                    >
                    <div class="p-2">
                      <a
                        v-for="opt in shareOptions"
                        :key="opt.key"
                        :href="opt.href"
                        target="_blank"
                        rel="noopener"
                        @click="close"
                        class="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 transition-colors text-brand-text text-sm font-medium"
                      >
                        <span :class="['w-8 h-8 rounded-lg flex items-center justify-center shrink-0', opt.bg]">
                          <svg v-if="opt.key === 'whatsapp'" class="w-4 h-4" :class="opt.iconColor" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                          </svg>
                          <svg v-else-if="opt.key === 'facebook'" class="w-4 h-4" :class="opt.iconColor" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073c0 6.02 4.388 11.01 10.125 11.927v-8.437H7.078v-3.49h3.047V9.412c0-3.017 1.792-4.687 4.533-4.687 1.313 0 2.686.235 2.686.235v2.97h-1.514c-1.49 0-1.955.93-1.955 1.886v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.083 24 18.092 24 12.073z"/>
                          </svg>
                          <svg v-else-if="opt.key === 'x'" class="w-4 h-4" :class="opt.iconColor" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                          </svg>
                          <svg v-else-if="opt.key === 'telegram'" class="w-4 h-4" :class="opt.iconColor" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
                          </svg>
                          <Mail v-else-if="opt.key === 'email'" class="w-4 h-4" :class="opt.iconColor" />
                        </span>
                        <span>Compartir en {{ opt.label }}</span>
                      </a>

                      <div class="my-1 border-t border-gray-100" />

                      <button
                        type="button"
                        @click="copyShareLink(close)"
                        class="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 transition-colors text-brand-text text-sm font-medium text-left"
                      >
                        <span class="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                          <LinkIcon class="w-4 h-4 text-brand-azulgris" />
                        </span>
                        <span>Copiar link</span>
                      </button>

                      <button
                        v-if="canNativeShare"
                        type="button"
                        @click="nativeShare(close)"
                        class="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 transition-colors text-brand-text text-sm font-medium text-left"
                      >
                        <span class="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                          <MoreHorizontal class="w-4 h-4 text-brand-azulgris" />
                        </span>
                        <span>Más opciones…</span>
                      </button>
                    </div>
                    </PopoverPanel>
                  </transition>
                </Teleport>
              </Popover>
              <a
                v-if="primaryPhone"
                :href="`tel:${primaryPhone.number}`"
                @click="handlePhoneClick"
                class="hidden lg:flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold transition-colors"
              >
                <Phone class="w-4 h-4" />
                Llamar
              </a>
            </div>

          </div>
        </div>
      </div>

      <!-- Tab bar -->
      <div class="bg-white border-b border-gray-200 px-6 md:px-12">
        <div class="max-w-6xl mx-auto flex gap-8">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            @click="activeTab = tab.id"
            :class="[
              'py-4 text-sm font-semibold border-b-2 transition-colors',
              activeTab === tab.id
                ? 'border-brand-primary text-brand-primary'
                : 'border-transparent text-brand-azulgris hover:text-brand-text',
            ]"
          >
            {{ tab.label }}
          </button>
        </div>
      </div>

      <!-- Tab content -->
      <div class="bg-slate-100 px-6 md:px-12 py-8">
        <!-- En celular es una columna: contenido → contacto → similares. En
             escritorio, un grid: la tarjeta de contacto ocupa la columna
             derecha a lo alto de las dos filas y los similares quedan debajo
             del contenido. La fila 2 es 1fr para absorber el sobrante si el
             sidebar es más alto, sin abrir hueco entre contenido y similares. -->
        <div class="max-w-6xl mx-auto flex flex-col gap-6 items-start lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr]">

          <!-- Main column -->
          <div class="min-w-0 space-y-5 w-full lg:col-start-1 lg:row-start-1">

            <template v-if="activeTab === 'informacion'">

              <!-- Sobre el negocio -->
              <div v-if="hasAbout" class="bg-white rounded-2xl p-6 shadow-sm">
                <h2 class="font-display font-black text-xl text-brand-text mb-3">Sobre el negocio</h2>
                <p v-if="negocio.description" class="text-brand-text text-sm leading-relaxed whitespace-pre-line">{{ negocio.description }}</p>
                <div v-if="negocio.tags.length" :class="['flex flex-wrap gap-2', negocio.description ? 'mt-4' : '']">
                  <span
                    v-for="tag in negocio.tags"
                    :key="tag.id ?? tag.slug"
                    class="text-xs font-medium px-3 py-1 rounded-full border border-gray-200 text-brand-text bg-gray-50"
                  >
                    {{ tag.name }}
                  </span>
                </div>

                <div v-if="negocio.amenities.length" class="mt-5">
                  <p class="text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-2">Servicios</p>
                  <div class="flex flex-wrap gap-2">
                    <span
                      v-for="a in negocio.amenities"
                      :key="a"
                      class="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-100"
                    >
                      <Check class="w-3 h-3" />
                      {{ a }}
                    </span>
                  </div>
                </div>

                <div v-if="negocio.paymentMethods.length" class="mt-5">
                  <p class="text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-2">Métodos de pago</p>
                  <div class="flex flex-wrap gap-2">
                    <span
                      v-for="pm in negocio.paymentMethods"
                      :key="pm"
                      :class="[
                        'inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border',
                        PAYMENT_METHOD_META[pm]?.bg ?? 'bg-gray-50',
                        PAYMENT_METHOD_META[pm]?.color ?? 'text-brand-text',
                        PAYMENT_METHOD_META[pm]?.border ?? 'border-gray-200',
                      ]"
                    >
                      <component :is="PAYMENT_METHOD_META[pm]?.icon" v-if="PAYMENT_METHOD_META[pm]?.icon" class="w-3.5 h-3.5" />
                      {{ PAYMENT_METHOD_META[pm]?.label ?? pm }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- Menú (preview) -->
              <div v-if="hasMenu" class="bg-white rounded-2xl p-6 shadow-sm">
                <div class="flex items-center justify-between mb-4 gap-4">
                  <h2 class="font-display font-black text-xl text-brand-text">Menú</h2>
                  <button @click="activeTab = 'menu'" class="text-brand-azulgris text-sm font-medium hover:text-brand-text transition-colors">Ver menú →</button>
                </div>
                <div v-if="hasStructuredMenu" class="divide-y divide-brand-border">
                  <div
                    v-for="item in menuPreviewItems"
                    :key="item.id"
                    class="flex items-baseline justify-between gap-4 py-2.5"
                  >
                    <span class="text-sm text-brand-text truncate" :class="item.isAvailable ? '' : 'opacity-60'">
                      {{ item.name }}
                    </span>
                    <span class="text-sm font-semibold text-brand-text shrink-0">
                      {{ menuPriceFormatter.format(item.price) }}
                    </span>
                  </div>
                  <button
                    v-if="menuItemCount > menuPreviewItems.length"
                    type="button"
                    @click="activeTab = 'menu'"
                    class="pt-3 text-brand-primary text-sm font-semibold hover:underline"
                  >
                    Ver los {{ menuItemCount }} platillos →
                  </button>
                </div>

                <div v-else-if="negocio.menuPdf?.url" class="flex items-center gap-4 p-4 rounded-xl border border-gray-200 bg-gray-50">
                  <div class="w-12 h-12 rounded-xl bg-red-50 flex items-center justify-center shrink-0">
                    <FileText class="w-6 h-6 text-red-500" />
                  </div>
                  <div class="flex-1 min-w-0">
                    <p class="font-semibold text-brand-text text-sm truncate">{{ negocio.menuPdf.name || 'Menú' }}</p>
                    <p class="text-brand-azulgris text-xs">Documento PDF</p>
                  </div>
                  <a
                    :href="negocio.menuPdf.url"
                    target="_blank"
                    rel="noopener"
                    class="text-brand-primary text-sm font-semibold hover:underline shrink-0"
                  >Abrir</a>
                </div>
                <div v-else class="grid grid-cols-3 gap-2 h-40">
                  <button
                    v-for="(img, idx) in negocio.menuImages.slice(0, 3)"
                    :key="img.url"
                    type="button"
                    @click="activeTab = 'menu'"
                    class="rounded-xl overflow-hidden bg-brand-bg-dark focus:outline-none focus:ring-2 focus:ring-brand-primary/50"
                  >
                    <img :src="img.url" loading="lazy" class="w-full h-full object-cover" :alt="`Menú ${idx + 1}`" />
                  </button>
                </div>
              </div>

              <!-- Fotos -->
              <div v-if="hasPhotos" class="bg-white rounded-2xl p-4 sm:p-6 shadow-sm">
                <div class="flex items-center justify-between mb-4">
                  <h2 class="font-display font-black text-lg sm:text-xl text-brand-text">Fotos</h2>
                  <button @click="activeTab = 'fotos'" class="text-brand-azulgris text-sm font-medium hover:text-brand-text transition-colors">Ver todas →</button>
                </div>
                <div class="grid grid-cols-2 gap-2 h-48 sm:h-64 md:h-72 overflow-hidden">
                  <button
                    type="button"
                    class="min-h-0 min-w-0 bg-brand-bg-dark rounded-xl overflow-hidden focus:outline-none focus:ring-2 focus:ring-brand-primary/50"
                    :disabled="!negocio.photos[0]?.url"
                    @click="openPhotoLightbox(0)"
                  >
                    <img v-if="negocio.photos[0]?.url" :src="negocio.photos[0].url" :alt="negocio.photos[0].alternativeText" loading="lazy" class="w-full h-full object-cover" />
                    <div v-else class="w-full h-full flex items-center justify-center">
                      <ImageIcon class="w-8 h-8 text-white/20" />
                    </div>
                  </button>
                  <div class="grid grid-cols-2 grid-rows-2 gap-2 min-h-0 min-w-0">
                    <button
                      v-for="idx in 3"
                      :key="idx"
                      type="button"
                      class="min-h-0 min-w-0 bg-brand-bg-dark rounded-xl overflow-hidden focus:outline-none focus:ring-2 focus:ring-brand-primary/50"
                      :disabled="!negocio.photos[idx]?.url"
                      @click="openPhotoLightbox(idx)"
                    >
                      <img v-if="negocio.photos[idx]?.url" :src="negocio.photos[idx].url" loading="lazy" class="w-full h-full object-cover" />
                      <div v-else class="w-full h-full flex items-center justify-center">
                        <ImageIcon class="w-5 h-5 text-white/20" />
                      </div>
                    </button>
                    <button
                      v-if="negocio.photos.length > 4"
                      type="button"
                      class="min-h-0 min-w-0 bg-gray-200 rounded-xl flex items-center justify-center hover:bg-gray-300 transition-colors"
                      @click="activeTab = 'fotos'"
                    >
                      <span class="font-bold text-brand-text text-base sm:text-lg">+{{ negocio.photos.length - 4 }}</span>
                    </button>
                    <div v-else class="min-h-0 min-w-0 bg-brand-bg-dark rounded-xl flex items-center justify-center">
                      <ImageIcon class="w-5 h-5 text-white/20" />
                    </div>
                  </div>
                </div>
              </div>

              <!-- Cartelera: eventos del municipio en los que participa este
                   negocio. Se consulta al reves (filtrando city-posts por el
                   negocio) porque business.events es private en el backend. -->
              <EventBusinessBlock :negocio="negocio" />

            </template>

            <!-- Menú tab -->
            <template v-if="activeTab === 'menu'">
              <div class="bg-white rounded-2xl p-6 shadow-sm">
                <div class="flex items-center justify-between mb-4 gap-4 flex-wrap">
                  <h2 class="font-display font-black text-xl text-brand-text">Menú</h2>
                  <a
                    v-if="!hasStructuredMenu && negocio.menuPdf?.url"
                    :href="negocio.menuPdf.url"
                    target="_blank"
                    rel="noopener"
                    class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-bg-dark text-white text-sm font-semibold hover:opacity-90 transition-opacity"
                  >
                    <Download class="w-4 h-4" />
                    Descargar PDF
                  </a>
                </div>

                <!-- Menú estructurado: es el principal cuando existe -->
                <BusinessMenuOrder v-if="hasStructuredMenu" :sections="menuSections" />

                <!-- Respaldo: PDF embebido -->
                <div v-else-if="negocio.menuPdf?.url" class="rounded-2xl overflow-hidden border border-gray-200 bg-gray-50">
                  <iframe
                    :src="negocio.menuPdf.url"
                    class="w-full h-[720px] block border-0"
                    :title="`Menú de ${negocio.name}`"
                    loading="lazy"
                  />
                  <div class="flex items-center justify-between gap-3 px-4 py-3 border-t border-gray-200 bg-white text-xs">
                    <p class="text-brand-azulgris truncate">
                      ¿No se muestra el menú?
                    </p>
                    <a
                      :href="negocio.menuPdf.url"
                      target="_blank"
                      rel="noopener"
                      class="inline-flex items-center gap-1.5 text-brand-primary font-semibold hover:underline shrink-0"
                    >
                      <FileText class="w-3.5 h-3.5" />
                      Abrir en pestaña nueva
                    </a>
                  </div>
                </div>

                <!-- Galería de imágenes -->
                <div
                  v-else-if="negocio.menuImages.length"
                  class="grid grid-cols-2 sm:grid-cols-3 gap-3"
                >
                  <button
                    v-for="(img, idx) in negocio.menuImages"
                    :key="img.url"
                    type="button"
                    @click="openMenuLightbox(idx)"
                    class="aspect-[3/4] rounded-2xl overflow-hidden bg-brand-bg-dark focus:outline-none focus:ring-2 focus:ring-brand-primary/50"
                  >
                    <img
                      :src="img.url"
                      :alt="img.alternativeText ?? `Menú ${idx + 1}`"
                      loading="lazy"
                      class="w-full h-full object-cover hover:scale-[1.02] transition-transform"
                    />
                  </button>
                </div>

                <div v-else class="text-center py-12 text-brand-azulgris text-sm">
                  Este negocio aún no ha subido su menú.
                </div>
              </div>

              <!--
                Menú en PDF/imágenes cuando ADEMÁS hay menú estructurado.
                Se muestra completo pero en segundo plano: el de arriba manda.
              -->
              <div
                v-if="hasStructuredMenu && hasLegacyMenu"
                class="bg-white rounded-2xl p-6 shadow-sm mt-4"
              >
                <div class="flex items-center justify-between mb-1 gap-4 flex-wrap">
                  <h3 class="font-display font-bold text-base text-brand-text">
                    Menú original del negocio
                  </h3>
                  <a
                    v-if="negocio.menuPdf?.url"
                    :href="negocio.menuPdf.url"
                    target="_blank"
                    rel="noopener"
                    class="inline-flex items-center gap-1.5 text-brand-primary text-sm font-semibold hover:underline shrink-0"
                  >
                    <Download class="w-4 h-4" />
                    Descargar PDF
                  </a>
                </div>
                <p class="text-brand-azulgris text-xs leading-relaxed mb-4">
                  Tal como lo subió el negocio. Puede tener precios o platillos
                  distintos a los de arriba.
                </p>

                <!-- PDF embebido, más corto que cuando es el menú principal -->
                <div
                  v-if="negocio.menuPdf?.url"
                  class="rounded-2xl overflow-hidden border border-gray-200 bg-gray-50"
                >
                  <iframe
                    :src="negocio.menuPdf.url"
                    class="w-full h-[520px] block border-0"
                    :title="`Menú original de ${negocio.name}`"
                    loading="lazy"
                  />
                  <div class="flex items-center justify-between gap-3 px-4 py-3 border-t border-gray-200 bg-white text-xs">
                    <p class="text-brand-azulgris truncate">
                      ¿No se muestra el menú?
                    </p>
                    <a
                      :href="negocio.menuPdf.url"
                      target="_blank"
                      rel="noopener"
                      class="inline-flex items-center gap-1.5 text-brand-primary font-semibold hover:underline shrink-0"
                    >
                      <FileText class="w-3.5 h-3.5" />
                      Abrir en pestaña nueva
                    </a>
                  </div>
                </div>

                <!-- Galería de imágenes: se muestra además del PDF si hay ambos -->
                <div
                  v-if="negocio.menuImages.length"
                  class="grid grid-cols-3 sm:grid-cols-4 gap-3"
                  :class="negocio.menuPdf?.url ? 'mt-4' : ''"
                >
                  <button
                    v-for="(img, idx) in negocio.menuImages"
                    :key="img.url"
                    type="button"
                    @click="openMenuLightbox(idx)"
                    class="aspect-[3/4] rounded-xl overflow-hidden bg-brand-bg-dark focus:outline-none focus:ring-2 focus:ring-brand-primary/50"
                  >
                    <img
                      :src="img.url"
                      :alt="img.alternativeText ?? `Menú ${idx + 1}`"
                      loading="lazy"
                      class="w-full h-full object-cover hover:scale-[1.02] transition-transform"
                    />
                  </button>
                </div>
              </div>
            </template>

            <!-- Reseñas tab -->
            <template v-if="activeTab === 'resenas'">
              <div class="bg-white rounded-2xl p-6 shadow-sm">
                <div class="flex items-center justify-between mb-6 flex-wrap gap-3">
                  <h2 class="font-display font-black text-xl text-brand-text">Reseñas</h2>
                  <button
                    v-if="!isOwner"
                    type="button"
                    @click="openWriteReview"
                    class="bg-brand-bg-dark hover:opacity-90 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-opacity"
                  >
                    {{ myReview ? 'Editar mi reseña' : 'Escribir reseña' }}
                  </button>
                </div>

                <div v-if="reviews.length || (negocio.ratingCount ?? 0) > 0">
                  <div class="flex items-start gap-8 mb-8">
                    <div class="text-center shrink-0">
                      <div class="font-display font-black text-5xl text-brand-text leading-none">{{ (negocio.ratingAverage ?? 0).toFixed(1) }}</div>
                      <div class="flex gap-0.5 justify-center mt-2">
                        <Star v-for="i in 5" :key="i" :class="['w-4 h-4', i <= Math.round(negocio.ratingAverage ?? 0) ? 'text-amber-400 fill-amber-400' : 'text-gray-300 fill-gray-300']" />
                      </div>
                      <p class="text-brand-azulgris text-xs mt-1">{{ negocio.ratingCount ?? 0 }} {{ negocio.ratingCount === 1 ? 'reseña' : 'reseñas' }}</p>
                    </div>
                  </div>

                  <div class="divide-y divide-gray-100">
                    <ReviewCard
                      v-for="r in reviews"
                      :key="r.id"
                      :review="r"
                      :can-edit="!!user && r.author?.id === user.id"
                      :can-respond="isOwner"
                      :business-name="negocio.name"
                      @edit="openEditReview"
                      @delete="onDeleteReview"
                      @respond="openRespond"
                    />
                  </div>

                  <div v-if="reviewsHasMore" class="mt-6 text-center">
                    <button
                      type="button"
                      @click="loadMoreReviews"
                      :disabled="reviewsPending"
                      class="px-5 py-2 rounded-xl border border-gray-200 text-brand-text text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
                    >
                      {{ reviewsPending ? 'Cargando…' : 'Ver más reseñas' }}
                    </button>
                  </div>
                </div>

                <div v-else-if="reviewsPending" class="text-center py-12 text-brand-azulgris text-sm">
                  Cargando reseñas…
                </div>

                <div v-else class="text-center py-12 text-brand-azulgris text-sm">
                  Aún no hay reseñas para este negocio.
                  <span v-if="!isOwner" class="block mt-1">¡Sé el primero en compartir tu experiencia!</span>
                </div>
              </div>

              <ReviewFormModal
                :open="reviewModalOpen"
                :business="negocio"
                :existing-review="editingReview"
                @close="reviewModalOpen = false"
                @saved="onReviewSaved"
              />
              <ReviewResponseModal
                :open="responseModalOpen"
                :review="respondingReview"
                @close="responseModalOpen = false"
                @saved="onReviewSaved"
              />
            </template>

            <!-- Fotos tab -->
            <template v-if="activeTab === 'fotos'">
              <div class="bg-white rounded-2xl p-4 sm:p-6 shadow-sm">
                <h2 class="font-display font-black text-lg sm:text-xl text-brand-text mb-4">Fotos</h2>
                <div v-if="negocio.photos.length" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
                  <button
                    v-for="(foto, idx) in negocio.photos"
                    :key="foto.url"
                    type="button"
                    class="aspect-square rounded-xl overflow-hidden bg-brand-bg-dark focus:outline-none focus:ring-2 focus:ring-brand-primary/50"
                    @click="openPhotoLightbox(idx)"
                  >
                    <img v-if="foto.url" :src="foto.url" :alt="foto.alternativeText" loading="lazy" class="w-full h-full object-cover hover:scale-[1.02] transition-transform" />
                  </button>
                </div>
                <div v-else class="text-center py-12 text-brand-azulgris text-sm">
                  Aún no hay fotos para este negocio.
                </div>
              </div>
            </template>

          </div>

          <!-- Sidebar -->
          <div class="w-full shrink-0 space-y-4 lg:col-start-2 lg:row-start-1 lg:row-span-2">

            <!-- Contact card -->
            <div class="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100">

              <!-- Header oscuro -->
              <div class="bg-brand-bg-dark px-5 pt-5 pb-5">
                <p class="text-white/50 text-xs font-semibold tracking-widest uppercase mb-1">Información de contacto</p>
                <h3 class="font-display font-black text-2xl text-white leading-tight">{{ negocio.name }}</h3>
              </div>

              <!-- Cuerpo blanco -->
              <div class="divide-y divide-gray-100">

                <div v-if="negocio.phones.length" class="flex gap-3 px-5 py-4">
                  <div class="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                    <Phone class="w-4 h-4 text-slate-500" />
                  </div>
                  <div>
                    <p class="text-gray-400 text-xs mb-0.5">Teléfono</p>
                    <p v-for="phone in negocio.phones" :key="phone.number" class="text-brand-text text-sm font-semibold leading-snug">{{ phone.number }}</p>
                  </div>
                </div>

                <div v-if="fullAddress" class="flex gap-3 px-5 py-4">
                  <div class="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                    <MapPin class="w-4 h-4 text-slate-500" />
                  </div>
                  <div>
                    <p class="text-gray-400 text-xs mb-0.5">Dirección</p>
                    <p class="text-brand-text text-sm font-semibold leading-snug">{{ fullAddress }}</p>
                  </div>
                </div>

                <div v-if="negocio.email" class="flex gap-3 px-5 py-4">
                  <div class="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                    <Mail class="w-4 h-4 text-slate-500" />
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="text-gray-400 text-xs mb-0.5">Email</p>
                    <a :href="`mailto:${negocio.email}`" class="text-brand-text text-sm font-semibold leading-snug hover:text-brand-primary break-all">
                      {{ negocio.email }}
                    </a>
                  </div>
                </div>

                <div v-if="negocio.website" class="flex gap-3 px-5 py-4">
                  <div class="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                    <Globe class="w-4 h-4 text-slate-500" />
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="text-gray-400 text-xs mb-0.5">Sitio web</p>
                    <a :href="negocio.website" target="_blank" rel="noopener" class="text-brand-primary text-sm font-semibold leading-snug hover:underline break-all">
                      {{ negocio.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') }}
                    </a>
                  </div>
                </div>

                <div v-if="negocio.socialLinks.length" class="flex gap-3 px-5 py-4">
                  <div class="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                    <Share2 class="w-4 h-4 text-slate-500" />
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="text-gray-400 text-xs mb-2">Redes sociales</p>
                    <div class="flex flex-wrap gap-2">
                      <a
                        v-for="link in negocio.socialLinks"
                        :key="link.id ?? link.url"
                        :href="link.url"
                        target="_blank"
                        rel="noopener"
                        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-brand-text hover:bg-gray-50 transition-colors capitalize"
                      >
                        <svg v-if="link.platform === 'facebook'" class="w-3.5 h-3.5 text-[#1877F2]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073c0 6.02 4.388 11.01 10.125 11.927v-8.437H7.078v-3.49h3.047V9.412c0-3.017 1.792-4.687 4.533-4.687 1.313 0 2.686.235 2.686.235v2.97h-1.514c-1.49 0-1.955.93-1.955 1.886v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.083 24 18.092 24 12.073z"/>
                        </svg>
                        <svg v-else-if="link.platform === 'instagram'" class="w-3.5 h-3.5 text-[#E4405F]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/>
                        </svg>
                        <svg v-else-if="link.platform === 'tiktok'" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5.8 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.84-.1z"/>
                        </svg>
                        <Share2 v-else class="w-3.5 h-3.5 text-brand-azulgris" />
                        {{ link.platform }}
                      </a>
                    </div>
                  </div>
                </div>

                <div v-if="hoursByDay.some(d => d.shifts.length || d.isClosed)" class="flex gap-3 px-5 py-4">
                  <div class="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0 mt-0.5">
                    <Clock class="w-4 h-4 text-slate-500" />
                  </div>
                  <div class="flex-1 min-w-0">
                    <p class="text-gray-400 text-xs mb-2">Horario</p>
                    <div class="space-y-1">
                      <div
                        v-for="day in hoursByDay"
                        :key="day.dayOfWeek"
                        class="flex justify-between items-start text-xs gap-2"
                      >
                        <span :class="day.dayOfWeek === todayKey ? 'text-brand-primary font-bold' : 'text-brand-text'">
                          {{ day.label }}
                        </span>
                        <span :class="['text-right', day.dayOfWeek === todayKey ? 'text-brand-primary font-bold' : 'text-gray-500']">
                          <template v-if="day.isClosed && !day.shifts.length">Cerrado</template>
                          <template v-else-if="!day.shifts.length">—</template>
                          <template v-else>
                            <span v-for="(shift, idx) in day.shifts" :key="idx" class="block">
                              {{ formatShift(shift) }}
                            </span>
                          </template>
                        </span>
                      </div>
                    </div>
                    <p v-if="negocio.hoursText" class="text-[11px] text-gray-400 mt-2 leading-snug">{{ negocio.hoursText }}</p>
                  </div>
                </div>

              </div>

              <!-- Botones de acción -->
              <div class="px-5 pb-5 pt-4 space-y-2.5">
                <a
                  v-for="phone in negocio.phones"
                  :key="phone.number"
                  :href="`tel:${phone.number}`"
                  @click="handlePhoneClick"
                  class="w-full flex items-center justify-center gap-2 bg-brand-bg-dark hover:opacity-90 text-white text-sm font-semibold py-3.5 rounded-xl transition-opacity"
                >
                  <Phone class="w-4 h-4" />
                  Llamar ahora
                </a>
                <a
                  v-if="whatsappUrl"
                  :href="whatsappUrl"
                  target="_blank"
                  rel="noopener"
                  @click="handleWhatsappClick"
                  class="w-full flex items-center justify-center gap-2 bg-green-500 hover:bg-green-600 text-white text-sm font-semibold py-3.5 rounded-xl transition-colors"
                >
                  <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                  </svg>
                  WhatsApp
                </a>
                <button
                  v-if="hasLocation"
                  type="button"
                  @click="openMap"
                  class="w-full flex items-center justify-center gap-2 border border-gray-200 text-brand-text text-sm font-semibold py-3.5 rounded-xl hover:bg-gray-50 transition-colors"
                >
                  <Map class="w-4 h-4" />
                  Ver en el mapa
                </button>
              </div>
            </div>

            <!-- QR del menú (público) -->
            <div v-if="hasMenu" class="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
              <p class="font-semibold text-brand-text text-sm mb-1">QR del menú</p>
              <p class="text-brand-azulgris text-xs leading-relaxed mb-3">
                {{ isOwner
                  ? 'Descarga un QR que abre tu menú al escanearlo. Imprímelo y colócalo en mesas o pared.'
                  : 'Escanea o comparte el QR para abrir el menú de este negocio desde cualquier celular.' }}
              </p>
              <button
                type="button"
                @click="qrOpen = true"
                class="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-brand-bg-dark text-white text-sm font-bold hover:opacity-90 transition-opacity"
              >
                <QrCode class="w-4 h-4" />
                {{ isOwner ? 'Generar QR' : 'Ver QR del menú' }}
              </button>
            </div>

            <!-- Claim card -->
            <!-- Solo para negocios sin dueño: con uno reclamado o con un reclamo
                 en revisión se le ofrecía a cualquiera reclamarlo otra vez. -->
            <div v-if="!isOwner && negocio.ownershipStatus === 'unclaimed'" class="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
              <p class="font-semibold text-brand-text text-sm mb-1">¿Es tu negocio?</p>
              <p class="text-brand-azulgris text-xs leading-relaxed mb-3">
                Reclamarlo te permite actualizar los datos, responder reseñas y acceder a estadísticas.
              </p>
              <button @click="handleClaim" class="text-brand-primary text-sm font-semibold hover:underline">
                Reclamar este negocio →
              </button>
            </div>

          </div>

          <!-- Misma categoría y municipio. Fuera de las pestañas: es la salida
               para quien no encontró aquí lo que buscaba. En celular va debajo
               de la tarjeta de contacto. `empty:hidden` porque el componente no
               pinta nada con menos de dos resultados y el div vacío sumaría un gap. -->
          <div class="w-full min-w-0 empty:hidden lg:col-start-1 lg:row-start-2">
            <BusinessSimilares :negocio="negocio" />
          </div>
        </div>
      </div>

      <!-- Barra de acciones en celular: en pantallas chicas la tarjeta de
           contacto queda debajo de todo el contenido, y llamar es casi
           siempre lo que viene a hacer quien abre la ficha. -->
      <template v-if="primaryPhone || whatsappUrl || hasLocation">
        <div class="h-20 bg-slate-100 lg:hidden" aria-hidden="true" />
        <div class="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-gray-200 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div class="flex gap-2 max-w-xl mx-auto">
            <a
              v-if="primaryPhone"
              :href="`tel:${primaryPhone.number}`"
              @click="handlePhoneClick"
              class="flex-1 flex items-center justify-center gap-2 bg-brand-bg-dark text-white text-sm font-semibold py-3 rounded-xl active:opacity-90"
            >
              <Phone class="w-4 h-4" />
              Llamar
            </a>
            <a
              v-if="whatsappUrl"
              :href="whatsappUrl"
              target="_blank"
              rel="noopener"
              @click="handleWhatsappClick"
              class="flex-1 flex items-center justify-center gap-2 bg-green-500 text-white text-sm font-semibold py-3 rounded-xl active:bg-green-600"
            >
              WhatsApp
            </a>
            <button
              v-if="hasLocation"
              type="button"
              @click="openMap"
              :class="[
                'flex items-center justify-center gap-2 border border-gray-200 text-brand-text text-sm font-semibold py-3 rounded-xl active:bg-gray-50',
                primaryPhone || whatsappUrl ? 'px-4' : 'flex-1',
              ]"
              aria-label="Ver en el mapa"
            >
              <Map class="w-4 h-4" />
              <span v-if="!(primaryPhone && whatsappUrl)">Mapa</span>
            </button>
          </div>
        </div>
      </template>

    </template>

    <!-- Modal: Mapa -->
    <TransitionRoot appear :show="showMapModal" as="template">
      <Dialog as="div" class="relative z-50" @close="showMapModal = false">
        <TransitionChild
          as="template"
          enter="ease-out duration-200" enter-from="opacity-0" enter-to="opacity-100"
          leave="ease-in duration-150" leave-from="opacity-100" leave-to="opacity-0"
        >
          <div class="fixed inset-0 bg-black/80 backdrop-blur-sm" aria-hidden="true" />
        </TransitionChild>

        <div class="fixed inset-0 flex items-center justify-center p-4 sm:p-8">
          <TransitionChild
            as="template"
            enter="ease-out duration-200" enter-from="opacity-0 scale-95" enter-to="opacity-100 scale-100"
            leave="ease-in duration-150" leave-from="opacity-100 scale-100" leave-to="opacity-0 scale-95"
          >
            <DialogPanel class="relative w-full max-w-4xl">
              <button
                type="button"
                @click="showMapModal = false"
                class="absolute -top-2 -right-2 w-10 h-10 rounded-full bg-white text-brand-text flex items-center justify-center shadow-lg hover:bg-gray-100 transition-colors z-10"
              >
                <X class="w-5 h-5" />
              </button>
              <div class="rounded-2xl overflow-hidden bg-white shadow-2xl">
                <iframe
                  v-if="negocio?.mapEmbedUrl"
                  :src="negocio.mapEmbedUrl"
                  class="w-full h-[70vh] block border-0"
                  loading="lazy"
                  referrerpolicy="no-referrer-when-downgrade"
                  allowfullscreen
                  :title="`Mapa de ${negocio.name}`"
                />
                <div class="px-5 py-4 flex items-center justify-between gap-3 border-t border-gray-100">
                  <div class="min-w-0 flex-1">
                    <p class="font-semibold text-brand-text text-sm truncate">{{ negocio?.name }}</p>
                    <p class="text-brand-azulgris text-xs truncate">{{ fullAddress || 'Sin dirección' }}</p>
                  </div>
                  <a
                    :href="mapDirectionsUrl"
                    target="_blank"
                    rel="noopener"
                    class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-primary text-white text-sm font-semibold hover:opacity-90 transition-opacity shrink-0 whitespace-nowrap"
                  >
                    Cómo llegar →
                  </a>
                </div>
              </div>
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </TransitionRoot>

    <!-- Lightbox: Menú imágenes -->
    <TransitionRoot appear :show="menuLightbox.open" as="template">
      <Dialog as="div" class="relative z-50" @close="closeMenuLightbox">
        <TransitionChild
          as="template"
          enter="ease-out duration-200" enter-from="opacity-0" enter-to="opacity-100"
          leave="ease-in duration-150" leave-from="opacity-100" leave-to="opacity-0"
        >
          <div class="fixed inset-0 bg-black/80 backdrop-blur-sm" aria-hidden="true" />
        </TransitionChild>

        <div class="fixed inset-0 flex items-center justify-center p-4 sm:p-8">
          <TransitionChild
            as="template"
            enter="ease-out duration-200" enter-from="opacity-0 scale-95" enter-to="opacity-100 scale-100"
            leave="ease-in duration-150" leave-from="opacity-100 scale-100" leave-to="opacity-0 scale-95"
          >
            <DialogPanel class="relative w-full max-w-4xl">
              <button
                type="button"
                @click="closeMenuLightbox"
                class="absolute -top-2 -right-2 w-10 h-10 rounded-full bg-white text-brand-text flex items-center justify-center shadow-lg hover:bg-gray-100 transition-colors z-10"
              >
                <X class="w-5 h-5" />
              </button>
              <img
                v-if="negocio?.menuImages?.[menuLightbox.index]?.url"
                :src="negocio.menuImages[menuLightbox.index].url"
                :alt="`Menú ${menuLightbox.index + 1}`"
                class="w-full max-h-[85vh] object-contain rounded-2xl bg-white"
              />
              <div v-if="(negocio?.menuImages?.length ?? 0) > 1" class="mt-4 flex items-center justify-center gap-3 text-white">
                <button
                  type="button"
                  @click="menuPrev"
                  class="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-semibold transition-colors"
                >
                  ← Anterior
                </button>
                <span class="text-white/70 text-sm">{{ menuLightbox.index + 1 }} / {{ negocio.menuImages.length }}</span>
                <button
                  type="button"
                  @click="menuNext"
                  class="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-semibold transition-colors"
                >
                  Siguiente →
                </button>
              </div>
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </TransitionRoot>

    <!-- Lightbox: Fotos del negocio -->
    <TransitionRoot appear :show="photoLightbox.open" as="template">
      <Dialog as="div" class="relative z-50" @close="closePhotoLightbox">
        <TransitionChild
          as="template"
          enter="ease-out duration-200" enter-from="opacity-0" enter-to="opacity-100"
          leave="ease-in duration-150" leave-from="opacity-100" leave-to="opacity-0"
        >
          <div class="fixed inset-0 bg-black/80 backdrop-blur-sm" aria-hidden="true" />
        </TransitionChild>

        <div class="fixed inset-0 flex items-center justify-center p-4 sm:p-8">
          <TransitionChild
            as="template"
            enter="ease-out duration-200" enter-from="opacity-0 scale-95" enter-to="opacity-100 scale-100"
            leave="ease-in duration-150" leave-from="opacity-100 scale-100" leave-to="opacity-0 scale-95"
          >
            <DialogPanel class="relative w-full max-w-4xl">
              <button
                type="button"
                @click="closePhotoLightbox"
                class="absolute -top-2 -right-2 w-10 h-10 rounded-full bg-white text-brand-text flex items-center justify-center shadow-lg hover:bg-gray-100 transition-colors z-10"
              >
                <X class="w-5 h-5" />
              </button>

              <div class="relative">
                <img
                  v-if="negocio?.photos?.[photoLightbox.index]?.url"
                  :src="negocio.photos[photoLightbox.index].url"
                  :alt="negocio.photos[photoLightbox.index].alternativeText || `Foto ${photoLightbox.index + 1}`"
                  class="w-full max-h-[75vh] object-contain rounded-2xl bg-white"
                />
                <template v-if="(negocio?.photos?.length ?? 0) > 1">
                  <button
                    type="button"
                    @click="photoPrev"
                    class="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-brand-text items-center justify-center shadow-lg hover:bg-white transition-colors"
                    aria-label="Foto anterior"
                  >
                    <ChevronLeft class="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    @click="photoNext"
                    class="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-brand-text items-center justify-center shadow-lg hover:bg-white transition-colors"
                    aria-label="Foto siguiente"
                  >
                    <ChevronRight class="w-5 h-5" />
                  </button>
                </template>
              </div>

              <div v-if="(negocio?.photos?.length ?? 0) > 1" class="mt-4 flex items-center justify-center gap-3 text-white">
                <button
                  type="button"
                  @click="photoPrev"
                  class="sm:hidden px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-semibold transition-colors"
                >
                  ← Anterior
                </button>
                <span class="text-white/70 text-sm">{{ photoLightbox.index + 1 }} / {{ negocio.photos.length }}</span>
                <button
                  type="button"
                  @click="photoNext"
                  class="sm:hidden px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-semibold transition-colors"
                >
                  Siguiente →
                </button>
              </div>

              <!-- Tira de miniaturas -->
              <div v-if="(negocio?.photos?.length ?? 0) > 1" class="mt-4 flex gap-2 overflow-x-auto pb-1">
                <button
                  v-for="(foto, idx) in negocio.photos"
                  :key="foto.url"
                  type="button"
                  @click="photoLightbox.index = idx"
                  :class="[
                    'shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-colors',
                    idx === photoLightbox.index ? 'border-white' : 'border-transparent opacity-60 hover:opacity-100',
                  ]"
                >
                  <img :src="foto.url" :alt="foto.alternativeText || `Foto ${idx + 1}`" class="w-full h-full object-cover" />
                </button>
              </div>
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </TransitionRoot>

    <!-- Modal: Reclamar negocio -->
    <TransitionRoot appear :show="showClaimModal" as="template">
      <Dialog as="div" class="relative z-50" @close="showClaimModal = false">

        <TransitionChild
          as="template"
          enter="ease-out duration-200" enter-from="opacity-0" enter-to="opacity-100"
          leave="ease-in duration-150" leave-from="opacity-100" leave-to="opacity-0"
        >
          <div class="fixed inset-0 bg-black/60 backdrop-blur-sm" aria-hidden="true" />
        </TransitionChild>

        <div class="fixed inset-0 flex items-center justify-center p-4">
          <TransitionChild
            as="template"
            enter="ease-out duration-200" enter-from="opacity-0 scale-95" enter-to="opacity-100 scale-100"
            leave="ease-in duration-150" leave-from="opacity-100 scale-100" leave-to="opacity-0 scale-95"
          >
            <DialogPanel class="w-full max-w-md bg-white rounded-2xl shadow-xl overflow-hidden">

              <!-- Header -->
              <div class="flex items-start justify-between px-6 pt-6 pb-4">
                <div>
                  <DialogTitle class="font-display font-black text-xl text-brand-text">Reclamar negocio</DialogTitle>
                  <p class="text-brand-azulgris text-xs mt-1">{{ negocio?.name }}</p>
                </div>
                <button @click="showClaimModal = false" class="text-brand-azulgris hover:text-brand-text transition-colors mt-0.5">
                  <X class="w-5 h-5" />
                </button>
              </div>

              <!-- Éxito -->
              <div v-if="claimSent" class="px-6 pb-8 pt-2 text-center">
                <div class="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-4">
                  <Check class="w-7 h-7 text-emerald-600" />
                </div>
                <p class="font-semibold text-brand-text mb-1">¡Solicitud enviada!</p>
                <p class="text-brand-azulgris text-sm">Revisaremos tu solicitud y nos pondremos en contacto contigo en breve.</p>
                <button @click="showClaimModal = false" class="mt-6 btn-primary w-full">Cerrar</button>
              </div>

              <!-- Formulario -->
              <form v-else @submit.prevent="submitClaimForm" class="px-6 pb-6 space-y-4">
                <div>
                  <label class="block text-xs font-semibold text-brand-text mb-1.5">Nombre completo</label>
                  <input
                    v-model="claimForm.nombre"
                    type="text"
                    required
                    placeholder="Tu nombre"
                    class="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition"
                  />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-brand-text mb-1.5">Tu relación con el negocio</label>
                  <select
                    v-model="claimForm.rol"
                    required
                    class="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition bg-white"
                  >
                    <option v-for="r in ROLES" :key="r.value" :value="r.value">{{ r.label }}</option>
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-brand-text mb-1.5">Teléfono de contacto</label>
                  <input
                    v-model="claimForm.telefono"
                    type="tel"
                    required
                    placeholder="+52 33 1234 5678"
                    class="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition"
                  />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-brand-text mb-1.5">Notas <span class="text-brand-azulgris font-normal">(opcional)</span></label>
                  <textarea
                    v-model="claimForm.mensaje"
                    rows="3"
                    placeholder="Cuéntanos cómo podemos verificar que eres el propietario…"
                    class="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition resize-none"
                  />
                </div>
                <p v-if="claimError" class="text-red-500 text-xs">{{ claimError }}</p>
                <button
                  type="submit"
                  :disabled="claimSending"
                  class="btn-primary w-full disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <span v-if="claimSending" class="inline-flex items-center gap-2">
                    <span class="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    Enviando…
                  </span>
                  <span v-else>Enviar solicitud</span>
                </button>
              </form>

            </DialogPanel>
          </TransitionChild>
        </div>

      </Dialog>
    </TransitionRoot>

    <!-- Modal: QR del menú -->
    <BusinessQrModal :open="qrOpen" :negocio="negocio" @close="qrOpen = false" />

  </div>
</template>
