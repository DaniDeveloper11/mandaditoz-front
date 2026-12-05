<script setup>
import {
  LayoutList, Phone, Clock, Image as ImageIcon,
  Share2, Star, X, Pencil, ChevronDown, MapPin, Globe, Info, Plus, PlusCircle, Check,
  FileText, UploadCloud, Menu as MenuIcon,
  CreditCard, Banknote, ArrowLeftRight, Wallet, QrCode, UtensilsCrossed, ArrowRight, Sparkles,
} from '@lucide/vue'
import {
  Combobox, ComboboxInput, ComboboxButton, ComboboxOptions, ComboboxOption,
} from '@headlessui/vue'
import { businessUrl } from '~/utils/urls'
import { direccionDeCoordenadas, normalizarNombre } from '~/utils/geocodificar'
import { useMisIniciativas } from '~/composables/useInitiatives'

// Sin `middleware: 'auth'` cualquiera, con o sin sesión, veía el editor
// completo de cualquier negocio (el guardado sí lo bloqueaba el backend).
definePageMeta({ layout: 'editor', middleware: 'auth' })

const route = useRoute()
const slug = computed(() => route.params.slug)
const { negocio, pending, error, refresh: refreshNegocio, raw: rawNegocio } = useNegocio(slug, { includeDrafts: true })
const esDueno = useEsDueno(slug)

if (import.meta.dev) {
  watch(rawNegocio, (val) => {
    if (val) console.log('[edit] raw backend →', JSON.parse(JSON.stringify(val)))
  }, { immediate: true })
  watch(negocio, (val) => {
    if (val) console.log('[edit] negocio mapeado →', JSON.parse(JSON.stringify(val)))
  }, { immediate: true })
}
const { categorias } = useCategorias({ limit: 100, allDepths: true })
const { updateBusiness, loading, error: saveError, clearError } = useNegocioEdit()
const cityStore = useCityStore()

const editorMeta = useState('editorMeta', () => ({
  name: '',
  slug: '',
  publicUrl: '',
  isPublished: false,
  lastUpdated: null,
  saving: false,
  onSave: null,
}))

// `?seccion=fotos` abre directo esa sección (lo usa el checklist de requisitos
// de las iniciativas en "Mis negocios"). Un valor desconocido cae a información.
const SECCIONES_VALIDAS = ['informacion', 'contacto', 'horario', 'fotos', 'menu', 'pago', 'redes', 'estado']
const activeSection = ref(SECCIONES_VALIDAS.includes(route.query.seccion) ? route.query.seccion : 'informacion')

const qrOpen = ref(false)

const sections = [
  { id: 'informacion', label: 'Información básica', icon: LayoutList },
  { id: 'contacto',    label: 'Contacto',            icon: Phone },
  { id: 'horario',     label: 'Horario',             icon: Clock },
  { id: 'fotos',       label: 'Fotos',               icon: ImageIcon },
  { id: 'menu',        label: 'Menú',                icon: MenuIcon },
  { id: 'pago',        label: 'Métodos de pago',     icon: Wallet },
  { id: 'redes',       label: 'Redes sociales',      icon: Share2 },
  { id: 'estado',      label: 'Estado y visibilidad', icon: Star },
]

const PAYMENT_METHODS = [
  { value: 'cash',     label: 'Efectivo',      description: 'Pagos en efectivo al recibir.',   icon: Banknote,        iconBg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
  { value: 'transfer', label: 'Transferencia', description: 'SPEI o transferencia bancaria.',  icon: ArrowLeftRight,  iconBg: 'bg-blue-50',    iconColor: 'text-blue-700' },
  { value: 'card',     label: 'Tarjeta',       description: 'Débito o crédito con terminal.',  icon: CreditCard,      iconBg: 'bg-purple-50',  iconColor: 'text-purple-600' },
]

const currentSection = computed(() => sections.find(s => s.id === activeSection.value))

const DAY_ORDER  = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const DAY_LABELS = { mon: 'Lunes', tue: 'Martes', wed: 'Miércoles', thu: 'Jueves', fri: 'Viernes', sat: 'Sábado', sun: 'Domingo' }

const ESTADOS_MX = [
  'Aguascalientes','Baja California','Baja California Sur','Campeche','Chiapas',
  'Chihuahua','Ciudad de México','Coahuila','Colima','Durango','Guanajuato',
  'Guerrero','Hidalgo','Jalisco','México','Michoacán','Morelos','Nayarit',
  'Nuevo León','Oaxaca','Puebla','Querétaro','Quintana Roo','San Luis Potosí',
  'Sinaloa','Sonora','Tabasco','Tamaulipas','Tlaxcala','Veracruz','Yucatán','Zacatecas',
]

function stripCountryCode(num) {
  return (num ?? '').replace(/^\+?52\s*/, '').trim()
}

const form = reactive({
  // Información básica
  name: '',
  categoryId: null,
  description: '',
  shortDescription: '',
  tags: [],
  // Contacto
  phone: '',
  whatsapp: '',
  email: '',
  calle: '',
  numero: '',
  colonia: '',
  cityDocumentId: null,
  estado: 'Jalisco',
  website: '',
  // Ubicación en el mapa: { lat, lng } | null
  geo: null,
  // Horario (array plano; múltiples franjas por día)
  hours: DAY_ORDER.map(day => ({
    documentId: null,
    dayOfWeek: day,
    openTime: '07:00',
    closeTime: '14:00',
    isClosed: false,
    is24Hours: false,
    sortOrder: 0,
  })),
  // Métodos de pago
  paymentMethods: [],
  // Logo
  logo: {
    url: null,
    file: null,
    removed: false,
    isNew: false,
  },
  // Fotos
  photos: [],
  // Menú
  menu: {
    mode: 'pdf',
    pdf: null,
    pdfFile: null,
    pdfRemoved: false,
    images: [],
  },
  // Redes sociales
  social: {
    facebook: '',
    instagram: '',
    tiktok: '',
  },
  // Estado y visibilidad
  visibility: {
    isPublished: true,
    visibleInAllCities: false,
  },
})

const newTag = ref('')
const deletedPhotoIds = ref([])
const deletedHourIds = ref([])
const photoError = ref('')
const menuError = ref('')
const logoError = ref('')

watch(negocio, (val) => {
  if (!val) return

  const primaryPhone = val.phones?.[0]
  const waPhone = val.phones?.find(p => p.hasWhatsapp) ?? primaryPhone

  form.name             = val.name ?? ''
  form.categoryId       = val.category?.documentId ?? null
  form.description      = val.description ?? ''
  form.shortDescription = val.shortDescription ?? ''
  form.tags             = (val.tags ?? []).map(t => ({ documentId: t.documentId, name: t.name, slug: t.slug }))
  form.phone            = stripCountryCode(primaryPhone?.number)
  form.whatsapp         = stripCountryCode(waPhone?.number)
  form.email            = val.email ?? ''
  form.calle            = val.addressRaw?.street ?? ''
  form.numero           = val.addressRaw?.exteriorNumber ?? ''
  form.colonia          = val.neighborhood?.name ?? ''
  form.cityDocumentId   = val.city?.documentId ?? cityStore.activeCity?.documentId ?? null
  form.estado           = 'Jalisco'
  form.website          = val.website ?? ''
  form.geo              = val.geo?.lat != null && val.geo?.lng != null
    ? { lat: Number(val.geo.lat), lng: Number(val.geo.lng) }
    : null

  const slotsByDay = {}
  ;(val.hours ?? []).forEach((h) => {
    (slotsByDay[h.dayOfWeek] ??= []).push(h)
  })
  form.hours = DAY_ORDER.flatMap((day) => {
    const slots = (slotsByDay[day] ?? []).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    if (!slots.length) {
      return [{
        documentId: null,
        dayOfWeek: day,
        openTime: '09:00',
        closeTime: '18:00',
        isClosed: true,
        is24Hours: false,
        sortOrder: 0,
      }]
    }
    return slots.map((s, i) => ({
      documentId: s.documentId ?? null,
      dayOfWeek: day,
      openTime: (s.openTime ?? '07:00').slice(0, 5),
      closeTime: (s.closeTime ?? '14:00').slice(0, 5),
      isClosed: !!s.isClosed,
      is24Hours: !!s.is24Hours,
      sortOrder: i,
    }))
  })
  deletedHourIds.value = []

  const socialMap = Object.fromEntries(
    (val.socialLinks ?? []).map(s => [s.platform?.toLowerCase(), s.url ?? s.handle ?? ''])
  )
  form.social.facebook  = extractSocialHandle(socialMap.facebook,  'facebook.com/')
  form.social.instagram = extractSocialHandle(socialMap.instagram, 'instagram.com/')
  form.social.tiktok    = extractSocialHandle(socialMap.tiktok,    'tiktok.com/@')

  form.paymentMethods = Array.isArray(val.paymentMethods) ? [...val.paymentMethods] : []

  if (form.logo.url?.startsWith('blob:')) URL.revokeObjectURL(form.logo.url)
  form.logo.url = val.logo?.url ?? null
  form.logo.file = null
  form.logo.removed = false
  form.logo.isNew = false
  logoError.value = ''

  form.visibility.isPublished        = val.businessStatus !== 'draft'
  form.visibility.visibleInAllCities = val.visibleInAllCities ?? false

  form.photos = (val.photos ?? []).map((p, i) => ({
    id: p.id ?? null,
    documentId: p.documentId ?? null,
    url: p.url,
    alternativeText: p.alternativeText ?? '',
    order: i,
    file: null,
    isNew: false,
  }))
  deletedPhotoIds.value = []

  // Menú
  const hasPdf = !!val.menuPdf?.url
  const hasImages = (val.menuImages ?? []).length > 0
  form.menu.mode = hasImages && !hasPdf ? 'images' : 'pdf'
  form.menu.pdf = hasPdf
    ? { url: val.menuPdf.url, name: val.menuPdf.name ?? 'Menú.pdf' }
    : null
  form.menu.pdfFile = null
  form.menu.pdfRemoved = false
  form.menu.images = (val.menuImages ?? []).map((m) => ({
    id: m.id,
    url: m.url,
    name: m.name ?? '',
    file: null,
    isNew: false,
  }))
  menuError.value = ''

  editorMeta.value.name        = val.name ?? ''
  editorMeta.value.slug        = slug.value
  editorMeta.value.publicUrl   = businessUrl(val)
  editorMeta.value.isPublished = true
  // El pie decía "Sin cambios guardados" hasta guardar en esta sesión, aunque
  // el negocio se hubiera editado ayer: se arranca con la fecha real.
  editorMeta.value.lastUpdated = rawNegocio.value?.updatedAt ?? null
  // En nextTick: con `immediate` este watch corre antes de que se declaren
  // los refs que usa buildPayload().
  nextTick(() => { huellaGuardada.value = huella() })
}, { immediate: true })

// ── Información básica helpers ──
const { tags: availableTags } = useTags()

const availableTagOptions = computed(() => {
  const usedIds = new Set(form.tags.map(t => t.documentId))
  const q = newTag.value.trim().toLowerCase()
  return availableTags.value
    .filter(t => !usedIds.has(t.documentId))
    .filter(t => !q || t.name.toLowerCase().includes(q))
})

function addTag(tag) {
  if (!tag) return
  if (!form.tags.some(t => t.documentId === tag.documentId)) {
    form.tags.push({ documentId: tag.documentId, name: tag.name, slug: tag.slug })
  }
  newTag.value = ''
}

function removeTag(tag) {
  form.tags = form.tags.filter(t => t.documentId !== tag.documentId)
}

// ── Contacto helpers ──
const selectedCity = computed(() =>
  cityStore.cities.find(c => c.documentId === form.cityDocumentId) ?? null
)
const selectedCityName = computed(() =>
  selectedCity.value?.name ?? cityStore.activeCityName
)
// ── Horario helpers ──
const hoursByDay = computed(() => {
  const map = Object.fromEntries(DAY_ORDER.map(d => [d, []]))
  form.hours.forEach((h) => { map[h.dayOfWeek]?.push(h) })
  DAY_ORDER.forEach(d => map[d].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)))
  return map
})

function isDayClosed(day) {
  const slots = hoursByDay.value[day]
  return !slots.length || slots.every(s => s.isClosed)
}

function toggleDayClosed(day) {
  const slots = hoursByDay.value[day]
  if (isDayClosed(day)) {
    if (slots.length) {
      slots.forEach((s) => { s.isClosed = false })
    } else {
      form.hours.push({
        documentId: null,
        dayOfWeek: day,
        openTime: '09:00',
        closeTime: '18:00',
        isClosed: false,
        is24Hours: false,
        sortOrder: 0,
      })
    }
  } else {
    slots.forEach((s) => { s.isClosed = true })
  }
}

/**
 * Un día es 24 h cuando su única franja está marcada así. Se guarda como una
 * sola fila con `is24Hours`, que es lo que leen el badge de "abierto ahora",
 * el filtro del listado y el JSON-LD.
 */
function isDay24h(day) {
  const slots = hoursByDay.value[day]
  return slots.length === 1 && !!slots[0].is24Hours
}

function toggleDay24h(day) {
  const slots = hoursByDay.value[day]
  if (isDay24h(day)) {
    slots[0].is24Hours = false
    slots[0].openTime = '09:00'
    slots[0].closeTime = '18:00'
    return
  }
  // Colapsa el día a una sola franja: varias franjas y 24 h se contradicen.
  while (hoursByDay.value[day].length > 1) removeSlot(day, 1)
  const slot = hoursByDay.value[day][0]
  if (!slot) {
    form.hours.push({
      documentId: null,
      dayOfWeek: day,
      openTime: '00:00',
      closeTime: '00:00',
      isClosed: false,
      is24Hours: true,
      sortOrder: 0,
    })
    return
  }
  slot.isClosed = false
  slot.is24Hours = true
  slot.openTime = '00:00'
  slot.closeTime = '00:00'
}

// "HH:mm" + horas, topado a 23:59 para no dar la vuelta al día.
function sumarHoras(hhmm, horas) {
  const [h, m] = String(hhmm ?? '00:00').split(':').map(Number)
  const total = Math.min((h || 0) * 60 + (m || 0) + horas * 60, 23 * 60 + 59)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

function addSlot(day) {
  const slots = hoursByDay.value[day]
  const lastClose = slots[slots.length - 1]?.closeTime ?? '14:00'
  // La franja nueva empieza una hora después del cierre anterior y dura
  // cuatro. Antes cerraba siempre a las 18:00, así que tras un turno que
  // acababa a las 19:00 nacía "19:00–18:00": cerraba antes de abrir.
  const openTime = sumarHoras(lastClose, 1)
  form.hours.push({
    documentId: null,
    dayOfWeek: day,
    openTime,
    closeTime: sumarHoras(openTime, 4),
    isClosed: false,
    is24Hours: false,
    sortOrder: slots.length,
  })
}

function removeSlot(day, idx) {
  const slot = hoursByDay.value[day][idx]
  if (!slot) return
  if (slot.documentId) deletedHourIds.value.push(slot.documentId)
  const globalIdx = form.hours.indexOf(slot)
  if (globalIdx > -1) form.hours.splice(globalIdx, 1)
}

// ── Redes sociales helpers ──
function extractSocialHandle(raw, domainPrefix) {
  if (!raw) return ''
  let clean = String(raw).trim()
  const prefix = domainPrefix.toLowerCase()
  for (let i = 0; i < 5; i++) {
    const before = clean
    clean = clean.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '')
    if (clean.toLowerCase().startsWith(prefix)) {
      clean = clean.slice(prefix.length).replace(/^@/, '')
    }
    if (clean === before) break
  }
  return clean
}

// ── Fotos helpers ──
const MAX_PHOTOS = 10
const MAX_PHOTO_MB = 20
const MAX_LOGO_MB = 10
const MAX_PHOTO_SIZE = MAX_PHOTO_MB * 1024 * 1024
const MAX_LOGO_SIZE = MAX_LOGO_MB * 1024 * 1024
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp']
const fileInputRef = ref(null)
const logoInputRef = ref(null)

function triggerLogoInput() {
  logoInputRef.value?.click()
}

function onLogoSelected(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  logoError.value = ''
  if (!file) return
  if (!ALLOWED_MIME.includes(file.type)) {
    logoError.value = 'Formato no soportado (JPG, PNG o WebP)'
    return
  }
  if (file.size > MAX_LOGO_SIZE) {
    logoError.value = `El logo supera los ${MAX_LOGO_MB} MB`
    return
  }
  if (form.logo.url?.startsWith('blob:')) URL.revokeObjectURL(form.logo.url)
  form.logo.url = URL.createObjectURL(file)
  form.logo.file = file
  form.logo.isNew = true
  form.logo.removed = false
}

function removeLogo() {
  if (form.logo.url?.startsWith('blob:')) URL.revokeObjectURL(form.logo.url)
  form.logo.url = null
  form.logo.file = null
  form.logo.isNew = false
  form.logo.removed = true
  logoError.value = ''
}

function triggerFileInput() {
  fileInputRef.value?.click()
}

function onFilesSelected(e) {
  const files = Array.from(e.target.files ?? [])
  const remaining = MAX_PHOTOS - form.photos.length
  photoError.value = ''
  files.slice(0, remaining).forEach((file) => {
    if (!ALLOWED_MIME.includes(file.type)) {
      photoError.value = `Formato no soportado: ${file.name}`
      return
    }
    if (file.size > MAX_PHOTO_SIZE) {
      photoError.value = `${file.name} supera los ${MAX_PHOTO_MB} MB`
      return
    }
    form.photos.push({
      id: null,
      documentId: null,
      url: URL.createObjectURL(file),
      alternativeText: '',
      order: form.photos.length,
      file,
      isNew: true,
    })
  })
  e.target.value = ''
}

function removePhoto(index) {
  const photo = form.photos[index]
  if (photo.isNew && photo.url.startsWith('blob:')) URL.revokeObjectURL(photo.url)
  if (!photo.isNew && photo.documentId) deletedPhotoIds.value.push(photo.documentId)
  form.photos.splice(index, 1)
}

// ── Menú helpers ──
const MAX_MENU_IMAGES = 12
const MAX_MENU_PDF_MB    = 50
const MAX_MENU_IMAGE_MB  = 20
const MAX_MENU_PDF_SIZE  = MAX_MENU_PDF_MB * 1024 * 1024
const MAX_MENU_IMAGE_SIZE = MAX_MENU_IMAGE_MB * 1024 * 1024
const menuPdfInputRef = ref(null)
const menuImagesInputRef = ref(null)

function triggerMenuPdfInput()    { menuPdfInputRef.value?.click() }
function triggerMenuImagesInput() { menuImagesInputRef.value?.click() }

function onMenuPdfSelected(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  menuError.value = ''
  if (!file) return
  if (file.type !== 'application/pdf') {
    menuError.value = 'El archivo debe ser un PDF'
    return
  }
  if (file.size > MAX_MENU_PDF_SIZE) {
    menuError.value = `El PDF supera los ${MAX_MENU_PDF_MB} MB`
    return
  }
  if (form.menu.pdf?.url?.startsWith('blob:')) URL.revokeObjectURL(form.menu.pdf.url)
  form.menu.pdf = { url: URL.createObjectURL(file), name: file.name }
  form.menu.pdfFile = file
  form.menu.pdfRemoved = false
}

function removeMenuPdf() {
  if (form.menu.pdf?.url?.startsWith('blob:')) URL.revokeObjectURL(form.menu.pdf.url)
  form.menu.pdf = null
  form.menu.pdfFile = null
  form.menu.pdfRemoved = true
  menuError.value = ''
}

function onMenuImagesSelected(e) {
  const files = Array.from(e.target.files ?? [])
  e.target.value = ''
  menuError.value = ''
  const remaining = MAX_MENU_IMAGES - form.menu.images.length
  files.slice(0, remaining).forEach((file) => {
    if (!ALLOWED_MIME.includes(file.type)) {
      menuError.value = `Formato no soportado: ${file.name}`
      return
    }
    if (file.size > MAX_MENU_IMAGE_SIZE) {
      menuError.value = `${file.name} supera los ${MAX_MENU_IMAGE_MB} MB`
      return
    }
    form.menu.images.push({
      id: null,
      url: URL.createObjectURL(file),
      name: file.name,
      file,
      isNew: true,
    })
  })
}

function removeMenuImage(index) {
  const img = form.menu.images[index]
  if (img.isNew && img.url?.startsWith('blob:')) URL.revokeObjectURL(img.url)
  form.menu.images.splice(index, 1)
}

function setMenuMode(mode) {
  form.menu.mode = mode
  menuError.value = ''
}

// ── Métodos de pago helpers ──
function togglePaymentMethod(value) {
  const idx = form.paymentMethods.indexOf(value)
  if (idx >= 0) form.paymentMethods.splice(idx, 1)
  else form.paymentMethods.push(value)
}

// ── Guardar ──
watch(loading, (val) => {
  editorMeta.value.saving = val
})

// ¿Hay algo sin guardar? Se compara lo que se mandaría al guardar con lo que
// se mandaría justo después de cargar. `rawText` se ignora: depende del nombre
// del municipio, que llega después y no es un cambio del dueño. Los archivos
// nuevos (logo, fotos, menú) cuentan por nombre y tamaño.
const huellaGuardada = ref(null)
function huella() {
  return JSON.stringify(buildPayload(), (k, v) => {
    if (k === 'rawText') return undefined
    if (import.meta.client && v instanceof File) return `archivo:${v.name}:${v.size}`
    return v
  })
}
const hayCambios = computed(() => huellaGuardada.value === null ? null : huella() !== huellaGuardada.value)
watch(hayCambios, (v) => { editorMeta.value.dirty = v }, { immediate: true })
onBeforeUnmount(() => { editorMeta.value.dirty = null })

function buildPayload() {
  const fbHandle = extractSocialHandle(form.social.facebook,  'facebook.com/')
  const igHandle = extractSocialHandle(form.social.instagram, 'instagram.com/')
  const ttHandle = extractSocialHandle(form.social.tiktok,    'tiktok.com/@')
  const socialLinks = [
    fbHandle && { platform: 'facebook',  url: `https://facebook.com/${fbHandle}` },
    igHandle && { platform: 'instagram', url: `https://instagram.com/${igHandle}` },
    ttHandle && { platform: 'tiktok',    url: `https://tiktok.com/@${ttHandle}` },
  ].filter(Boolean)

  const cleanPhone = form.phone.replace(/\D/g, '')
  const cleanWa    = form.whatsapp.replace(/\D/g, '')
  const samePhone  = cleanPhone && cleanWa && cleanPhone === cleanWa

  const phones = []
  if (cleanPhone) {
    phones.push({
      number: `+52${cleanPhone}`,
      label: 'mobile',
      hasWhatsapp: samePhone || !cleanWa,
      isPrimary: true,
    })
  }
  if (cleanWa && !samePhone) {
    phones.push({
      number: `+52${cleanWa}`,
      label: 'whatsapp',
      hasWhatsapp: true,
      isPrimary: !cleanPhone,
    })
  }

  const rawText = [
    [form.calle, form.numero].filter(Boolean).join(' '),
    form.colonia,
    selectedCityName.value,
    form.estado,
  ].filter(Boolean).join(', ')

  const address = form.calle
    ? {
        street: form.calle,
        exteriorNumber: form.numero || null,
        rawText,
      }
    : null

  return {
    name: form.name,
    description: form.description,
    shortDescription: form.shortDescription || null,
    email: form.email || null,
    website: form.website || null,
    tags: form.tags.map(t => t.documentId),
    paymentMethods: form.paymentMethods.length ? [...form.paymentMethods] : null,
    category: form.categoryId ?? null,
    city: form.cityDocumentId ?? null,
    address,
    geo: form.geo ? { lat: form.geo.lat, lng: form.geo.lng } : null,
    phones,
    hours: {
      current: DAY_ORDER.flatMap(day =>
        form.hours
          .filter(h => h.dayOfWeek === day)
          .map((h, i) => ({
            documentId: h.documentId,
            dayOfWeek:  h.dayOfWeek,
            openTime:   h.openTime,
            closeTime:  h.closeTime,
            isClosed:   h.isClosed,
            is24Hours:  h.is24Hours,
            sortOrder:  i,
          }))
      ),
      toDelete: deletedHourIds.value.slice(),
    },
    socialLinks,
    visibleInAllCities: form.visibility.visibleInAllCities,
    businessStatus:     form.visibility.isPublished ? 'published' : 'draft',
    logo: {
      file: form.logo.file,
      remove: form.logo.removed && !form.logo.file,
    },
    photos: {
      current: form.photos.map((p, i) => ({
        isNew: p.isNew,
        file: p.file,
        documentId: p.documentId,
        order: i,
        alternativeText: p.alternativeText,
      })),
      toDelete: deletedPhotoIds.value,
    },
    menu: {
      pdf: form.menu.mode === 'pdf'
        ? {
            file: form.menu.pdfFile,
            remove: form.menu.pdfRemoved && !form.menu.pdfFile,
          }
        : { remove: true },
      images: form.menu.mode === 'images'
        ? form.menu.images.map(img => ({
            id: img.id,
            isNew: img.isNew,
            file: img.file,
          }))
        : [],
    },
  }
}

async function handleSave() {
  if (!negocio.value?.documentId) return
  clearError()
  photoError.value = ''
  try {
    await updateBusiness(negocio.value.documentId, buildPayload())
    editorMeta.value.lastUpdated  = new Date().toISOString()
    editorMeta.value.isPublished  = form.visibility.isPublished
    editorMeta.value.name         = form.name
    await refreshNegocio()
    // Los requisitos de la iniciativa se calculan sobre lo guardado.
    refreshIniciativas()
  } catch {
    // saveError y editorMeta.saving son gestionados por useNegocioEdit
  }
}

onMounted(() => {
  editorMeta.value.onSave = handleSave
  cityStore.fetchCities()
})

// Las estadísticas solo se piden una vez confirmado el dueño (a otro el
// backend le responde 403).
const businessDocumentId = computed(() => (esDueno.value ? negocio.value?.documentId : null) ?? null)
const { counts: statsCounts, pending: statsPending } = useBusinessStats(businessDocumentId, { range: '30d' })

const stats = computed(() => [
  { value: statsCounts.value.profile_view,   label: 'Vistas al perfil',  color: 'text-brand-text' },
  { value: statsCounts.value.phone_click,    label: 'Clics en teléfono', color: 'text-amber-500' },
  { value: statsCounts.value.whatsapp_click, label: 'Clics en WhatsApp', color: 'text-brand-text' },
])

// Lo mínimo que hace útil una ficha para quien la está viendo. Se calcula sobre
// `form` y no sobre `negocio` para que la barra avance mientras el dueño escribe,
// aunque todavía no haya guardado.
const checklist = computed(() => [
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    hint: 'Es por donde más te van a contactar.',
    section: 'contacto',
    done: !!form.whatsapp.trim() || !!form.phone.trim(),
  },
  {
    id: 'horario',
    label: 'Horario',
    hint: 'Para que sepan cuándo estás disponible.',
    section: 'horario',
    done: form.hours.some(h => !h.isClosed),
  },
  {
    id: 'descripcion',
    label: 'Descripción',
    hint: 'Cuenta en dos líneas qué haces y a dónde llegas.',
    section: 'informacion',
    done: form.description.trim().length >= 40,
  },
  {
    id: 'logo',
    label: 'Logo',
    hint: 'Tu ficha se ve más confiable con tu logo o tu foto.',
    section: 'informacion',
    done: !!form.logo.url && !form.logo.removed,
  },
  {
    id: 'fotos',
    label: 'Fotos',
    hint: 'Una foto de tu negocio, tu moto o tu producto.',
    section: 'fotos',
    done: form.photos.length > 0,
  },
  {
    id: 'pago',
    label: 'Formas de pago',
    hint: 'Efectivo, transferencia o tarjeta.',
    section: 'pago',
    done: form.paymentMethods.length > 0,
  },
  {
    id: 'ubicacion',
    label: 'Ubicación en el mapa',
    hint: 'Para que lleguen a tu local con un toque.',
    section: 'contacto',
    done: !!form.geo,
  },
])

// ── Dirección desde "Usar mi ubicación" ──
// Los campos vacíos se llenan solos; si el dueño ya escribió algo distinto no
// se pisa: se le muestra lo encontrado con un botón para usarlo.
const buscandoDireccion = ref(false)
const avisoDireccion = ref('')
const direccionSugerida = ref(null)

function camposDeDireccion(dir) {
  const ciudad = [dir.municipio, dir.municipioAlterno]
    .map(normalizarNombre)
    .filter(Boolean)
    .map(n => cityStore.cities.find(c => normalizarNombre(c.name) === n))
    .find(Boolean)
  const estado = ESTADOS_MX.find(e => normalizarNombre(e) === normalizarNombre(dir.estado))
  return {
    calle: dir.calle || null,
    numero: dir.numero || null,
    colonia: dir.colonia || null,
    cityDocumentId: ciudad?.documentId ?? null,
    estado: estado ?? null,
  }
}

function textoDireccion(campos) {
  const ciudad = cityStore.cities.find(c => c.documentId === campos.cityDocumentId)?.name
  return [[campos.calle, campos.numero].filter(Boolean).join(' '), campos.colonia, ciudad, campos.estado]
    .filter(Boolean).join(', ')
}

async function alUsarGps({ lat, lng }) {
  avisoDireccion.value = ''
  direccionSugerida.value = null
  buscandoDireccion.value = true
  const dir = await direccionDeCoordenadas(lat, lng)
  buscandoDireccion.value = false
  if (!dir) {
    avisoDireccion.value = 'No encontramos la dirección de ese punto. Escríbela a mano.'
    return
  }
  const campos = camposDeDireccion(dir)
  let llenados = 0
  let distintos = 0
  for (const [k, v] of Object.entries(campos)) {
    if (!v) continue
    const actual = form[k]
    // municipio y estado siempre traen valor: cuentan como vacíos si no cambian nada.
    if (!actual || (typeof actual === 'string' && !actual.trim())) {
      form[k] = v
      llenados++
    } else if (normalizarNombre(actual) !== normalizarNombre(v)) {
      distintos++
    }
  }
  if (distintos) direccionSugerida.value = campos
  else if (llenados) avisoDireccion.value = 'Llenamos tu dirección con tu ubicación. Revisa que esté bien.'
}

function usarDireccionSugerida() {
  for (const [k, v] of Object.entries(direccionSugerida.value ?? {})) {
    if (v) form[k] = v
  }
  direccionSugerida.value = null
  avisoDireccion.value = 'Listo, cambiamos tu dirección. Revisa que esté bien.'
}

// ── Invitación a la iniciativa de su municipio ──
// Solo cuando el negocio ya cumple TODOS los requisitos (calculados por el
// backend sobre lo guardado) y no tiene una solicitud o adhesión vigente.
const {
  porNegocio: iniciativasPorNegocio,
  refresh: refreshIniciativas,
  unirse,
} = useMisIniciativas()

const entradaIniciativa = computed(() =>
  negocio.value?.documentId ? iniciativasPorNegocio.value[negocio.value.documentId] ?? null : null,
)
const invitacion = computed(() => {
  const entrada = entradaIniciativa.value
  if (!entrada || !(entrada.requirements ?? []).every(r => r.ok)) return null
  const item = (entrada.initiatives ?? []).find((i) => {
    if (!i.eligible) return false
    const m = i.membership
    if (!m) return true
    if (!['rejected', 'withdrawn'].includes(m.membershipStatus)) return false
    return !m.canReapplyAt || new Date(m.canReapplyAt).getTime() <= Date.now()
  })
  return item ? { entrada, item } : null
})

const objetivoIniciativa = ref(null)
function abrirUnirse() {
  const inv = invitacion.value
  if (inv) objetivoIniciativa.value = { negocio: inv.entrada.business, requisitos: inv.entrada.requirements, item: inv.item }
}
// Tras TERMS_OUTDATED: recarga y vuelve a apuntar el modal a la versión nueva.
async function recargarObjetivo() {
  const actual = objetivoIniciativa.value
  await refreshIniciativas()
  if (!actual) return
  const entrada = entradaIniciativa.value
  const item = entrada?.initiatives?.find(i => i.initiative.slug === actual.item.initiative.slug)
  if (entrada && item) objetivoIniciativa.value = { negocio: entrada.business, requisitos: entrada.requirements, item }
}

function irASeccion(id) {
  activeSection.value = id
  if (import.meta.client) window.scrollTo({ top: 0, behavior: 'smooth' })
}
</script>

<template>
  <div class="max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-8">

    <div v-if="pending || esDueno === null" class="flex items-center justify-center min-h-60">
      <div class="w-8 h-8 border-4 border-brand-primary border-t-transparent rounded-full animate-spin" />
    </div>

    <div v-else-if="error || !negocio" class="text-center py-20 text-brand-azulgris">
      Negocio no encontrado.
    </div>

    <div v-else-if="!esDueno" class="text-center py-20 text-brand-azulgris">
      Solo el dueño de este negocio puede editarlo.
      <NuxtLink to="/mis-negocios" class="block mt-3 font-semibold text-brand-primary">Ir a Mis negocios</NuxtLink>
    </div>

    <template v-else>
    <!-- Banner de error de guardado -->
    <div
      v-if="saveError"
      class="mb-4 flex items-center justify-between gap-4 px-5 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm"
    >
      <span>{{ saveError }}</span>
      <button type="button" @click="clearError" class="shrink-0 hover:text-red-900 transition-colors">
        <X class="w-4 h-4" />
      </button>
    </div>

    <!-- Qué le falta a la ficha -->
    <BusinessChecklist :items="checklist" @ir="irASeccion">
      <div
        v-if="invitacion"
        class="mt-4 flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-brand-primary/25 bg-brand-primary/5 px-4 py-3"
      >
        <div class="flex items-start gap-3 flex-1 min-w-0">
          <img
            v-if="invitacion.item.initiative.logo?.url"
            :src="invitacion.item.initiative.logo.url"
            :alt="invitacion.item.initiative.name"
            class="w-9 h-9 rounded-lg object-contain bg-white shrink-0"
          />
          <div v-else class="w-9 h-9 rounded-lg bg-white flex items-center justify-center shrink-0">
            <Sparkles class="w-4 h-4 text-brand-primary" />
          </div>
          <div class="min-w-0">
            <p class="font-semibold text-sm text-brand-text">
              Tu negocio ya puede unirse a {{ invitacion.item.initiative.name }}
            </p>
            <p class="text-xs text-brand-azulgris mt-0.5">
              {{ invitacion.item.initiative.tagline || 'Cumples todos los requisitos. Únete y aparece en su página.' }}
            </p>
          </div>
        </div>
        <button type="button" class="btn-primary !py-2 text-sm shrink-0" @click="abrirUnirse">
          Unirme
        </button>
      </div>
    </BusinessChecklist>

    <IniciativaUnirseModal
      :objetivo="objetivoIniciativa"
      :unirse="unirse"
      @cerrar="objetivoIniciativa = null"
      @hecho="refreshIniciativas()"
      @recargar="recargarObjetivo"
    />

    <div class="flex flex-col lg:flex-row gap-6 lg:gap-8 lg:items-start">

      <!-- ── Sidebar ── -->
      <aside class="w-full lg:w-52 lg:shrink-0 lg:sticky lg:top-20">

        <p class="hidden lg:block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-3 px-3">Secciones</p>

        <nav class="flex lg:flex-col gap-1 lg:gap-0.5 overflow-x-auto lg:overflow-visible -mx-4 sm:-mx-6 lg:mx-0 px-4 sm:px-6 lg:px-0 pb-2 lg:pb-0 no-scrollbar">
          <button
            v-for="section in sections"
            :key="section.id"
            @click="activeSection = section.id"
            :class="[
              'w-auto lg:w-full flex items-center gap-2 lg:gap-3 px-3 py-2 lg:py-2.5 rounded-xl text-sm font-semibold transition-colors text-left shrink-0 whitespace-nowrap',
              activeSection === section.id
                ? 'bg-brand-bg-dark text-white'
                : 'text-brand-text hover:bg-gray-200/70 bg-white/70 lg:bg-transparent border border-gray-200 lg:border-0',
            ]"
          >
            <component :is="section.icon" class="w-4 h-4 shrink-0" />
            {{ section.label }}
          </button>
        </nav>

        <!-- Stats card -->
        <div class="hidden lg:block mt-5 bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
          <p class="text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-4">Últimos 30 días</p>
          <div class="divide-y divide-gray-100">
            <div v-for="stat in stats" :key="stat.label" class="py-3 first:pt-0 last:pb-0">
              <p :class="['font-display font-black text-3xl leading-none', stat.color]">
                <span v-if="statsPending" class="text-gray-300">—</span>
                <span v-else>{{ stat.value.toLocaleString('es-MX') }}</span>
              </p>
              <p class="text-brand-azulgris text-xs mt-1">{{ stat.label }}</p>
            </div>
          </div>
        </div>

      </aside>

      <!-- ── Contenido de sección ── -->
      <div class="flex-1 min-w-0">
        <div class="bg-white rounded-2xl shadow-sm p-4 sm:p-6 lg:p-8">

          <!-- Encabezado de sección -->
          <div class="flex items-center gap-3 pb-4 sm:pb-5 border-b border-gray-100 mb-6 sm:mb-7">
            <div class="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
              <component :is="currentSection.icon" class="w-4 h-4 text-brand-text" />
            </div>
            <h2 class="font-display font-black text-xl sm:text-2xl text-brand-text flex-1 min-w-0">{{ currentSection.label }}</h2>
            <span v-if="activeSection === 'fotos'" class="text-xs sm:text-sm text-brand-azulgris shrink-0 whitespace-nowrap">
              {{ form.photos.length }} / {{ MAX_PHOTOS }}
            </span>
          </div>

          <!-- ══ Información básica ══ -->
          <template v-if="activeSection === 'informacion'">

            <!-- Logo + nombre -->
            <div class="flex items-start gap-5 mb-7">
              <div class="flex flex-col items-center gap-2 shrink-0">
                <div class="relative">
                  <div class="w-16 h-16 rounded-xl bg-brand-bg-dark flex items-center justify-center text-white font-bold text-2xl overflow-hidden">
                    <img v-if="form.logo.url" :src="form.logo.url" :alt="form.name" class="w-full h-full object-cover" />
                    <span v-else>{{ (form.name || '?').charAt(0).toUpperCase() }}</span>
                  </div>
                  <button
                    type="button"
                    @click="triggerLogoInput"
                    class="absolute -bottom-1.5 -right-1.5 w-6 h-6 bg-amber-500 hover:bg-amber-600 rounded-full flex items-center justify-center shadow transition-colors"
                    title="Cambiar logo"
                  >
                    <Pencil class="w-3 h-3 text-white" />
                  </button>
                </div>
                <button
                  v-if="form.logo.url"
                  type="button"
                  @click="removeLogo"
                  class="text-[11px] text-brand-azulgris hover:text-red-600 transition-colors"
                >
                  Quitar
                </button>
                <input
                  ref="logoInputRef"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  class="hidden"
                  @change="onLogoSelected"
                />
              </div>
              <div class="flex-1">
                <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">Nombre del negocio</label>
                <input v-model="form.name" type="text" placeholder="Nombre del negocio" class="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition" />
                <p v-if="logoError" class="text-red-600 text-xs mt-1.5">{{ logoError }}</p>
                <p v-else-if="form.logo.isNew" class="text-brand-azulgris text-xs mt-1.5">Logo nuevo. Se subirá al guardar.</p>
                <p v-else-if="form.logo.removed" class="text-brand-azulgris text-xs mt-1.5">Logo eliminado. Se aplicará al guardar.</p>
                <p v-else class="text-gray-400 text-xs mt-1.5">JPG, PNG o WebP. Máx. {{ MAX_LOGO_MB }} MB.</p>
              </div>
            </div>

            <!-- Categoría -->
            <div class="mb-7">
              <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">Categoría</label>
              <div class="relative">
                <select v-model="form.categoryId" class="w-full appearance-none border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition pr-10">
                  <option :value="null" disabled>Selecciona una categoría</option>
                  <option v-for="cat in categorias" :key="cat.documentId" :value="cat.documentId">{{ cat.name }}</option>
                </select>
                <ChevronDown class="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              </div>
            </div>

            <!-- Descripción corta -->
            <div class="mb-7">
              <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">
                Descripción corta <span class="font-normal normal-case text-gray-400">(opcional)</span>
              </label>
              <input v-model="form.shortDescription" type="text" maxlength="140" placeholder="Una frase que describa tu negocio" class="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition" />
              <p class="text-gray-400 text-xs mt-1.5">Se muestra en los listados y tarjetas. Máx. 140 caracteres.</p>
            </div>

            <!-- Descripción -->
            <div class="mb-7">
              <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">Descripción del negocio</label>
              <textarea v-model="form.description" rows="5" maxlength="400" placeholder="Describe tu negocio para que los clientes te conozcan mejor…" class="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition resize-none" />
              <p class="text-gray-400 text-xs mt-1.5">Escribe una descripción que ayude a los clientes a conocer tu negocio. Máx. 400 caracteres.</p>
            </div>

            <!-- Tags -->
            <div>
              <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-2">Especialidades o servicios</label>
              <div v-if="form.tags.length" class="flex flex-wrap gap-2 mb-3">
                <span v-for="tag in form.tags" :key="tag.documentId" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gray-100 text-brand-text text-sm font-medium">
                  {{ tag.name }}
                  <button type="button" @click="removeTag(tag)" class="text-gray-400 hover:text-brand-text transition-colors">
                    <X class="w-3.5 h-3.5" />
                  </button>
                </span>
              </div>

              <Combobox
                :model-value="null"
                @update:model-value="addTag"
                nullable
                as="div"
                class="relative w-full max-w-md"
              >
                <div class="relative border border-gray-200 rounded-xl bg-white focus-within:ring-2 focus-within:ring-brand-primary/30 focus-within:border-brand-primary transition">
                  <ComboboxInput
                    :display-value="() => newTag"
                    @change="newTag = $event.target.value"
                    placeholder="Selecciona o busca una etiqueta…"
                    class="w-full bg-transparent px-4 py-2.5 pr-10 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none"
                  />
                  <ComboboxButton class="absolute inset-y-0 right-0 flex items-center pr-3">
                    <ChevronDown class="w-4 h-4 text-gray-400" />
                  </ComboboxButton>
                </div>

                <ComboboxOptions class="absolute z-10 left-0 right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden max-h-72 overflow-y-auto focus:outline-none">
                  <div v-if="!availableTagOptions.length" class="px-4 py-3 text-sm text-gray-400 text-center">
                    {{ newTag ? 'Sin coincidencias' : 'No hay más etiquetas disponibles' }}
                  </div>
                  <ComboboxOption
                    v-for="tag in availableTagOptions"
                    :key="tag.documentId"
                    :value="tag"
                    v-slot="{ active }"
                    as="template"
                  >
                    <li
                      :class="[
                        'cursor-pointer px-4 py-2 text-sm flex items-center justify-between gap-3',
                        active ? 'bg-gray-50 text-brand-text' : 'text-brand-text',
                      ]"
                    >
                      <span class="flex items-center gap-2 min-w-0 flex-1">
                        <Check :class="['w-3.5 h-3.5 shrink-0', active ? 'text-brand-primary' : 'text-transparent']" />
                        <span class="truncate min-w-0">{{ tag.name }}</span>
                      </span>
                      <span class="text-xs text-gray-400 shrink-0">{{ tag.businessCount }}</span>
                    </li>
                  </ComboboxOption>
                </ComboboxOptions>
              </Combobox>

              <p class="text-gray-400 text-xs mt-2">Haz clic para desplegar todas las etiquetas disponibles o escribe para filtrar.</p>
            </div>

          </template>

          <!-- ══ Contacto ══ -->
          <template v-else-if="activeSection === 'contacto'">

            <!-- Teléfono + WhatsApp -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-7">
              <div>
                <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">Teléfono</label>
                <div class="flex items-center border border-gray-200 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-brand-primary/30 focus-within:border-brand-primary transition">
                  <span class="px-3 py-2.5 text-sm font-semibold text-brand-primary bg-gray-50 border-r border-gray-200 shrink-0">+52</span>
                  <input v-model="form.phone" type="tel" placeholder="374 742 1234" class="flex-1 px-3 py-2.5 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none bg-transparent" />
                </div>
              </div>
              <div>
                <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">WhatsApp</label>
                <div class="flex items-center border border-gray-200 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-brand-primary/30 focus-within:border-brand-primary transition">
                  <span class="px-3 py-2.5 text-sm font-semibold text-brand-primary bg-gray-50 border-r border-gray-200 shrink-0">+52</span>
                  <input v-model="form.whatsapp" type="tel" placeholder="374 742 1234" class="flex-1 px-3 py-2.5 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none bg-transparent" />
                </div>
                <p class="text-brand-azulgris text-xs mt-1.5">Puedes usar un número diferente al teléfono</p>
              </div>
            </div>

            <!-- Email -->
            <div class="mb-7">
              <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">
                Email <span class="font-normal normal-case text-gray-400">(opcional)</span>
              </label>
              <input v-model="form.email" type="email" placeholder="contacto@minegocio.com" class="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition" />
            </div>

            <!-- Calle + Número -->
            <div class="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-5 mb-7">
              <div>
                <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">Calle</label>
                <input v-model="form.calle" type="text" placeholder="Av. Independencia" class="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition" />
              </div>
              <div>
                <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">Número</label>
                <input v-model="form.numero" type="text" placeholder="42" class="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition" />
              </div>
            </div>

            <!-- Colonia -->
            <div class="mb-7">
              <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">
                Colonia <span class="font-normal normal-case text-gray-400">(opcional)</span>
              </label>
              <input v-model="form.colonia" type="text" placeholder="Centro" class="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition" />
            </div>

            <!-- Municipio + Estado -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-7">
              <div>
                <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">Municipio</label>
                <div class="relative">
                  <select
                    v-model="form.cityDocumentId"
                    class="w-full appearance-none border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition pr-10"
                  >
                    <option :value="null" disabled>
                      {{ cityStore.citiesPending ? 'Cargando municipios…' : 'Selecciona un municipio' }}
                    </option>
                    <option v-for="c in cityStore.cities" :key="c.documentId" :value="c.documentId">
                      {{ c.name }}<span v-if="c.stateName">, {{ c.stateName }}</span>
                    </option>
                  </select>
                  <ChevronDown class="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
              <div>
                <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">Estado</label>
                <div class="relative">
                  <select v-model="form.estado" class="w-full appearance-none border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition pr-10">
                    <option v-for="est in ESTADOS_MX" :key="est" :value="est">{{ est }}</option>
                  </select>
                  <ChevronDown class="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
            </div>

            <!-- Sitio web -->
            <div class="mb-7">
              <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">
                Sitio web <span class="font-normal normal-case text-gray-400">(opcional)</span>
              </label>
              <input v-model="form.website" type="url" placeholder="https://mipagina.com" class="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-brand-text placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition" />
            </div>

            <!-- Ubicación en el mapa -->
            <div>
              <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">Ubicación en el mapa</label>
              <ClientOnly>
                <BusinessUbicacion v-model="form.geo" @gps="alUsarGps" />
                <template #fallback>
                  <div class="h-72 rounded-xl bg-slate-100 border border-slate-200" />
                </template>
              </ClientOnly>
              <p v-if="buscandoDireccion" class="flex items-center gap-1.5 text-xs text-brand-azulgris mt-2">
                <span class="w-3 h-3 border-2 border-brand-primary border-t-transparent rounded-full animate-spin" />
                Buscando la dirección de tu ubicación…
              </p>
              <div v-else-if="direccionSugerida" class="mt-3 rounded-xl border border-brand-primary/30 bg-brand-primary/5 px-4 py-3 text-sm">
                <p class="text-brand-text">
                  Tu ubicación corresponde a <span class="font-semibold">{{ textoDireccion(direccionSugerida) }}</span>.
                  Es distinta de la dirección que escribiste arriba.
                </p>
                <div class="flex flex-wrap gap-4 mt-2">
                  <button type="button" class="text-brand-primary font-semibold hover:underline" @click="usarDireccionSugerida">
                    Usar esta dirección
                  </button>
                  <button type="button" class="text-brand-azulgris hover:text-brand-text" @click="direccionSugerida = null">
                    Dejar la mía
                  </button>
                </div>
              </div>
              <p v-else-if="avisoDireccion" class="text-xs text-emerald-700 mt-2">{{ avisoDireccion }}</p>
            </div>

          </template>

          <!-- ══ Horario ══ -->
          <template v-else-if="activeSection === 'horario'">

            <!-- Cabecera de columnas (solo desktop) -->
            <div class="hidden sm:grid sm:grid-cols-[120px_1fr_64px] gap-4 items-center pb-3 mb-1 border-b border-gray-100">
              <span class="text-[10px] font-bold tracking-widest uppercase text-gray-400">Día</span>
              <span class="text-[10px] font-bold tracking-widest uppercase text-gray-400">Horarios</span>
              <span class="text-[10px] font-bold tracking-widest uppercase text-gray-400 text-right">Abierto</span>
            </div>

            <!-- Filas por día -->
            <div
              v-for="day in DAY_ORDER"
              :key="day"
              class="grid grid-cols-[1fr_auto] sm:grid-cols-[120px_1fr_64px] gap-x-4 gap-y-3 sm:gap-y-0 items-start py-4 border-b border-gray-50 last:border-0"
            >
              <span class="font-semibold text-sm text-brand-text sm:pt-2.5">{{ DAY_LABELS[day] }}</span>

              <!-- Toggle abierto/cerrado (mobile: derecha del día; desktop: columna 3) -->
              <div class="flex justify-end sm:col-start-3 sm:row-start-1 sm:pt-2">
                <button
                  type="button"
                  @click="toggleDayClosed(day)"
                  :class="[
                    'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none',
                    !isDayClosed(day) ? 'bg-brand-bg-dark' : 'bg-gray-200',
                  ]"
                  :aria-label="DAY_LABELS[day]"
                >
                  <span
                    :class="[
                      'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
                      !isDayClosed(day) ? 'translate-x-6' : 'translate-x-1',
                    ]"
                  />
                </button>
              </div>

              <!-- Franjas del día (mobile: fila 2 col-span-2; desktop: columna 2) -->
              <div
                v-if="!isDayClosed(day)"
                class="col-span-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 space-y-2"
              >
                <div
                  v-for="(slot, idx) in isDay24h(day) ? [] : hoursByDay[day]"
                  :key="slot.documentId ?? `new-${day}-${idx}`"
                  class="grid grid-cols-[1fr_20px_1fr_32px] sm:grid-cols-[1fr_24px_1fr_32px] gap-2 sm:gap-3 items-center"
                >
                  <input
                    v-model="slot.openTime"
                    type="time"
                    class="w-full min-w-0 border border-gray-200 rounded-xl px-2 sm:px-4 py-2.5 text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition"
                  />
                  <span class="text-gray-400 text-center text-sm select-none">–</span>
                  <input
                    v-model="slot.closeTime"
                    type="time"
                    class="w-full min-w-0 border border-gray-200 rounded-xl px-2 sm:px-4 py-2.5 text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary transition"
                  />
                  <button
                    v-if="hoursByDay[day].length > 1"
                    type="button"
                    @click="removeSlot(day, idx)"
                    class="w-8 h-8 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 flex items-center justify-center transition-colors"
                    :title="`Quitar franja ${idx + 1}`"
                  >
                    <X class="w-3.5 h-3.5" />
                  </button>
                  <span v-else />
                </div>
                <p
                  v-if="isDay24h(day)"
                  class="text-sm font-semibold text-emerald-600 py-2.5"
                >Abierto las 24 horas</p>

                <div class="flex items-center gap-4 flex-wrap">
                  <button
                    v-if="!isDay24h(day)"
                    type="button"
                    @click="addSlot(day)"
                    class="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-primary hover:underline"
                  >
                    <Plus class="w-3.5 h-3.5" />
                    Agregar franja
                  </button>
                  <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      :checked="isDay24h(day)"
                      @change="toggleDay24h(day)"
                      class="w-3.5 h-3.5 rounded border-gray-300 text-brand-primary focus:ring-brand-primary/30"
                    />
                    Abierto 24 h
                  </label>
                </div>
              </div>
              <div
                v-else
                class="col-span-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 text-sm text-gray-400 sm:pt-2.5 italic"
              >Cerrado</div>
            </div>

            <!-- Nota informativa -->
            <div class="mt-6 flex items-start gap-2.5 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200">
              <Info class="w-4 h-4 text-brand-azulgris shrink-0 mt-0.5" />
              <p class="text-brand-azulgris text-xs leading-relaxed">
                El horario se muestra a los clientes en tiempo real. "Abierto ahora" aparece automáticamente.
              </p>
            </div>

          </template>

          <!-- ══ Fotos ══ -->
          <template v-else-if="activeSection === 'fotos'">

            <!-- Grid de fotos -->
            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-[2fr_1fr_1fr_1fr] gap-3 auto-rows-[140px] sm:auto-rows-[170px] lg:auto-rows-[200px]">

              <!-- Foto principal (col-span-2 row-span-2) -->
              <div class="col-span-2 row-span-2 sm:col-span-2 lg:col-span-1 relative rounded-2xl overflow-hidden bg-brand-bg-dark group">
                <img
                  v-if="form.photos[0]?.url"
                  :src="form.photos[0].url"
                  class="w-full h-full object-cover"
                  alt="Foto principal"
                />
                <div v-else class="w-full h-full flex flex-col items-center justify-center gap-2">
                  <ImageIcon class="w-8 h-8 text-white/30" />
                  <span class="text-white/40 text-sm">Foto principal</span>
                </div>

                <!-- Controles -->
                <div class="absolute top-3 right-3 flex gap-1.5">
                  <button
                    type="button"
                    @click="triggerFileInput"
                    class="w-8 h-8 rounded-lg bg-brand-bg-dark/90 hover:bg-brand-bg-dark flex items-center justify-center text-white shadow transition-colors"
                  >
                    <Pencil class="w-3.5 h-3.5" />
                  </button>
                  <button
                    v-if="form.photos[0]"
                    type="button"
                    @click="removePhoto(0)"
                    class="w-8 h-8 rounded-lg bg-amber-600/90 hover:bg-amber-600 flex items-center justify-center text-white shadow transition-colors"
                  >
                    <X class="w-3.5 h-3.5" />
                  </button>
                </div>

                <!-- Badge principal -->
                <div class="absolute bottom-3 left-3">
                  <span class="px-3 py-1 rounded-lg bg-amber-500 text-white text-xs font-bold">Principal</span>
                </div>
              </div>

              <!-- Fotos secundarias (índices 1..N) -->
              <template v-for="(photo, idx) in form.photos.slice(1, MAX_PHOTOS)" :key="photo.url">
                <div class="relative rounded-2xl overflow-hidden bg-brand-bg-dark group">
                  <img
                    v-if="photo.url"
                    :src="photo.url"
                    class="w-full h-full object-cover"
                    :alt="`Foto ${idx + 2}`"
                  />
                  <div v-else class="w-full h-full flex items-center justify-center">
                    <ImageIcon class="w-6 h-6 text-white/30" />
                  </div>
                  <button
                    type="button"
                    @click="removePhoto(idx + 1)"
                    class="absolute top-2.5 right-2.5 w-7 h-7 rounded-lg bg-brand-bg-dark/90 hover:bg-brand-bg-dark flex items-center justify-center text-white shadow transition-colors"
                  >
                    <X class="w-3.5 h-3.5" />
                  </button>
                </div>
              </template>

              <!-- Tile Agregar -->
              <button
                v-if="form.photos.length < MAX_PHOTOS"
                type="button"
                @click="triggerFileInput"
                class="rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 hover:bg-gray-100 hover:border-gray-300 flex flex-col items-center justify-center gap-2 text-gray-400 hover:text-gray-500 transition-colors"
              >
                <Plus class="w-6 h-6" />
                <span class="text-sm">Agregar</span>
              </button>

            </div>

            <!-- Input file oculto -->
            <input
              ref="fileInputRef"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              class="hidden"
              @change="onFilesSelected"
            />

            <!-- Botón subir + nota -->
            <div class="mt-6 space-y-3">
              <button
                type="button"
                @click="triggerFileInput"
                class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-gray-300 text-sm font-semibold text-brand-text hover:bg-gray-50 transition-colors"
              >
                <PlusCircle class="w-4 h-4" />
                Subir fotos nuevas
              </button>
              <p v-if="photoError" class="text-red-600 text-xs">{{ photoError }}</p>
              <p class="text-gray-400 text-xs">
                Sube hasta {{ MAX_PHOTOS }} fotos. Formatos: JPG, PNG, WebP. Máximo {{ MAX_PHOTO_MB }} MB por foto.
              </p>
            </div>

          </template>

          <!-- ══ Menú ══ -->
          <template v-else-if="activeSection === 'menu'">

            <!-- Menú dinámico: secciones y platillos con precio y foto -->
            <NuxtLink
              :to="`/negocios/${slug}/menu`"
              class="mb-6 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-4 rounded-2xl border border-brand-primary/20 bg-gradient-to-br from-brand-primary/5 to-white hover:border-brand-primary/40 transition-colors group"
            >
              <div class="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
                <div class="w-11 h-11 rounded-xl bg-white border border-gray-200 flex items-center justify-center shrink-0">
                  <UtensilsCrossed class="w-5 h-5 text-brand-primary" />
                </div>
                <div class="flex-1 min-w-0">
                  <p class="font-semibold text-brand-text text-sm">Menú dinámico</p>
                  <p class="text-brand-azulgris text-xs mt-0.5">Arma tu menú por secciones, con precio y foto de cada platillo — se muestra directo en tu página, sin depender de un PDF.</p>
                </div>
              </div>
              <span class="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-brand-primary text-white text-sm font-bold group-hover:opacity-90 transition-opacity shrink-0 w-full sm:w-auto">
                Editar menú
                <ArrowRight class="w-4 h-4" />
              </span>
            </NuxtLink>

            <!-- QR del menú -->
            <div class="mb-6 p-4 rounded-2xl border border-gray-200 bg-gradient-to-br from-blue-50 to-white flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
              <div class="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
                <div class="w-11 h-11 rounded-xl bg-white border border-gray-200 flex items-center justify-center shrink-0">
                  <QrCode class="w-5 h-5 text-brand-text" />
                </div>
                <div class="flex-1 min-w-0">
                  <p class="font-semibold text-brand-text text-sm">QR del menú</p>
                  <p class="text-brand-azulgris text-xs mt-0.5">Descárgalo, imprímelo y colócalo para que tus clientes vean tu menú desde el celular.</p>
                </div>
              </div>
              <button
                type="button"
                @click="qrOpen = true"
                class="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-brand-bg-dark text-white text-sm font-bold hover:opacity-90 transition-opacity shrink-0 w-full sm:w-auto"
              >
                <QrCode class="w-4 h-4" />
                Generar QR
              </button>
            </div>

            <!-- Selector de formato -->
            <div class="mb-6">
              <p class="text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-2">Formato del menú</p>
              <div class="inline-flex rounded-xl border border-gray-200 p-1 bg-gray-50">
                <button
                  type="button"
                  @click="setMenuMode('pdf')"
                  :class="[
                    'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors',
                    form.menu.mode === 'pdf' ? 'bg-white text-brand-text shadow-sm' : 'text-gray-500 hover:text-brand-text',
                  ]"
                >
                  <FileText class="w-4 h-4" />
                  PDF
                </button>
                <button
                  type="button"
                  @click="setMenuMode('images')"
                  :class="[
                    'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors',
                    form.menu.mode === 'images' ? 'bg-white text-brand-text shadow-sm' : 'text-gray-500 hover:text-brand-text',
                  ]"
                >
                  <ImageIcon class="w-4 h-4" />
                  Imágenes
                </button>
              </div>
              <p class="text-gray-400 text-xs mt-2">Elige uno de los dos formatos. Al guardar, solo se conservará el formato seleccionado.</p>
            </div>

            <!-- Modo PDF -->
            <template v-if="form.menu.mode === 'pdf'">
              <div v-if="form.menu.pdf" class="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-4 sm:p-5 rounded-2xl border border-gray-200 bg-white">
                <div class="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
                  <div class="w-12 h-12 rounded-xl bg-red-50 flex items-center justify-center shrink-0">
                    <FileText class="w-6 h-6 text-red-500" />
                  </div>
                  <div class="flex-1 min-w-0">
                    <p class="font-semibold text-brand-text text-sm truncate">{{ form.menu.pdf.name || 'Menú.pdf' }}</p>
                    <a
                      v-if="!form.menu.pdf.url?.startsWith('blob:')"
                      :href="form.menu.pdf.url"
                      target="_blank"
                      rel="noopener"
                      class="text-brand-primary text-xs font-semibold hover:underline"
                    >Ver PDF actual →</a>
                    <p v-else class="text-gray-400 text-xs">Se subirá al guardar</p>
                  </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    @click="triggerMenuPdfInput"
                    class="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-gray-200 text-sm font-semibold text-brand-text hover:bg-gray-50 transition-colors"
                  >
                    <Pencil class="w-3.5 h-3.5" />
                    Reemplazar
                  </button>
                  <button
                    type="button"
                    @click="removeMenuPdf"
                    class="w-9 h-9 shrink-0 rounded-lg bg-gray-50 hover:bg-red-50 flex items-center justify-center text-gray-400 hover:text-red-500 transition-colors"
                    title="Quitar PDF"
                  >
                    <X class="w-4 h-4" />
                  </button>
                </div>
              </div>

              <button
                v-else
                type="button"
                @click="triggerMenuPdfInput"
                class="w-full rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 hover:bg-gray-100 hover:border-gray-300 flex flex-col items-center justify-center gap-2 text-gray-400 hover:text-gray-500 transition-colors py-14"
              >
                <UploadCloud class="w-7 h-7" />
                <span class="text-sm font-semibold">Subir menú en PDF</span>
                <span class="text-xs">Máx. {{ MAX_MENU_PDF_MB }} MB</span>
              </button>

              <input
                ref="menuPdfInputRef"
                type="file"
                accept="application/pdf"
                class="hidden"
                @change="onMenuPdfSelected"
              />
            </template>

            <!-- Modo Imágenes -->
            <template v-else>
              <div v-if="form.menu.images.length" class="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
                <div
                  v-for="(img, idx) in form.menu.images"
                  :key="img.url"
                  class="relative aspect-[3/4] rounded-2xl overflow-hidden bg-brand-bg-dark group"
                >
                  <img :src="img.url" class="w-full h-full object-cover" :alt="`Menú ${idx + 1}`" />
                  <button
                    type="button"
                    @click="removeMenuImage(idx)"
                    class="absolute top-2 right-2 w-7 h-7 rounded-lg bg-brand-bg-dark/90 hover:bg-brand-bg-dark flex items-center justify-center text-white shadow transition-colors"
                  >
                    <X class="w-3.5 h-3.5" />
                  </button>
                  <span class="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/50 text-white text-[10px] font-semibold">
                    {{ idx + 1 }} / {{ form.menu.images.length }}
                  </span>
                </div>

                <button
                  v-if="form.menu.images.length < MAX_MENU_IMAGES"
                  type="button"
                  @click="triggerMenuImagesInput"
                  class="aspect-[3/4] rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 hover:bg-gray-100 hover:border-gray-300 flex flex-col items-center justify-center gap-2 text-gray-400 hover:text-gray-500 transition-colors"
                >
                  <Plus class="w-6 h-6" />
                  <span class="text-sm">Agregar</span>
                </button>
              </div>

              <button
                v-else
                type="button"
                @click="triggerMenuImagesInput"
                class="w-full rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 hover:bg-gray-100 hover:border-gray-300 flex flex-col items-center justify-center gap-2 text-gray-400 hover:text-gray-500 transition-colors py-14"
              >
                <UploadCloud class="w-7 h-7" />
                <span class="text-sm font-semibold">Subir imágenes del menú</span>
                <span class="text-xs">JPG, PNG o WebP · Máx. {{ MAX_MENU_IMAGE_MB }} MB por imagen</span>
              </button>

              <input
                ref="menuImagesInputRef"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                class="hidden"
                @change="onMenuImagesSelected"
              />

              <p class="text-gray-400 text-xs mt-3">
                {{ form.menu.images.length }} / {{ MAX_MENU_IMAGES }} imágenes
              </p>
            </template>

            <p v-if="menuError" class="text-red-600 text-xs mt-3">{{ menuError }}</p>

          </template>

          <!-- ══ Métodos de pago ══ -->
          <template v-else-if="activeSection === 'pago'">
            <div class="space-y-3">
              <button
                v-for="pm in PAYMENT_METHODS"
                :key="pm.value"
                type="button"
                @click="togglePaymentMethod(pm.value)"
                :class="[
                  'w-full flex items-center gap-4 p-4 rounded-2xl border-2 transition-all text-left',
                  form.paymentMethods.includes(pm.value)
                    ? 'border-brand-primary bg-brand-primary/5'
                    : 'border-gray-200 hover:border-gray-300 bg-white',
                ]"
              >
                <div :class="['w-12 h-12 rounded-xl flex items-center justify-center shrink-0', pm.iconBg]">
                  <component :is="pm.icon" :class="['w-6 h-6', pm.iconColor]" />
                </div>
                <div class="flex-1 min-w-0">
                  <p class="font-semibold text-sm text-brand-text">{{ pm.label }}</p>
                  <p class="text-brand-azulgris text-xs mt-0.5">{{ pm.description }}</p>
                </div>
                <div
                  :class="[
                    'w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors',
                    form.paymentMethods.includes(pm.value)
                      ? 'bg-brand-primary border-brand-primary'
                      : 'border-gray-300',
                  ]"
                >
                  <Check v-if="form.paymentMethods.includes(pm.value)" class="w-3.5 h-3.5 text-white" />
                </div>
              </button>
            </div>

            <div class="mt-5 flex items-start gap-2.5 px-4 py-3 rounded-xl bg-blue-50 border border-blue-100">
              <Info class="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <p class="text-blue-700 text-xs leading-relaxed">
                Puedes seleccionar más de uno. Aparecerán como distintivos en el perfil del negocio.
              </p>
            </div>
          </template>

          <!-- ══ Redes sociales ══ -->
          <template v-else-if="activeSection === 'redes'">

            <div class="space-y-7">

              <!-- Facebook -->
              <div>
                <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">Facebook</label>
                <div class="flex items-center border border-gray-200 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-brand-primary/30 focus-within:border-brand-primary transition">
                  <span class="px-4 py-2.5 text-sm text-gray-400 bg-gray-50 border-r border-gray-200 shrink-0 select-none">facebook.com/</span>
                  <input
                    v-model="form.social.facebook"
                    type="text"
                    placeholder="TuPagina"
                    class="flex-1 px-4 py-2.5 text-sm text-brand-text placeholder:text-gray-300 focus:outline-none bg-transparent"
                  />
                </div>
              </div>

              <!-- Instagram -->
              <div>
                <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">Instagram</label>
                <div class="flex items-center border border-gray-200 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-brand-primary/30 focus-within:border-brand-primary transition">
                  <span class="px-4 py-2.5 text-sm text-gray-400 bg-gray-50 border-r border-gray-200 shrink-0 select-none">instagram.com/</span>
                  <input
                    v-model="form.social.instagram"
                    type="text"
                    placeholder="mi_negocio"
                    class="flex-1 px-4 py-2.5 text-sm text-brand-text placeholder:text-gray-300 focus:outline-none bg-transparent"
                  />
                </div>
              </div>

              <!-- TikTok -->
              <div>
                <label class="block text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-1.5">TikTok</label>
                <div class="flex items-center border border-gray-200 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-brand-primary/30 focus-within:border-brand-primary transition">
                  <span class="px-4 py-2.5 text-sm text-gray-400 bg-gray-50 border-r border-gray-200 shrink-0 select-none">tiktok.com/@</span>
                  <input
                    v-model="form.social.tiktok"
                    type="text"
                    placeholder="minegocio"
                    class="flex-1 px-4 py-2.5 text-sm text-brand-text placeholder:text-gray-300 focus:outline-none bg-transparent"
                  />
                </div>
              </div>

            </div>

          </template>

          <!-- ══ Estado y visibilidad ══ -->
          <template v-else-if="activeSection === 'estado'">
            <div class="space-y-4">

              <!-- Publicación -->
              <div class="flex items-start justify-between gap-4 sm:gap-6 p-4 sm:p-5 rounded-2xl border border-gray-200">
                <div class="min-w-0">
                  <p class="font-semibold text-brand-text text-sm mb-1">Estado de publicación</p>
                  <p class="text-brand-azulgris text-xs leading-relaxed">
                    Controla si tu negocio aparece en el directorio público. Ponlo en borrador si necesitas hacer cambios antes de publicar.
                  </p>
                  <div class="mt-3 flex items-center gap-2">
                    <span
                      :class="[
                        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold',
                        form.visibility.isPublished
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-gray-100 text-gray-500',
                      ]"
                    >
                      <span
                        class="w-1.5 h-1.5 rounded-full"
                        :class="form.visibility.isPublished ? 'bg-emerald-500' : 'bg-gray-400'"
                      />
                      {{ form.visibility.isPublished ? 'Publicado' : 'Borrador' }}
                    </span>
                    <span class="text-gray-400 text-xs">
                      {{ form.visibility.isPublished ? 'Visible en el directorio' : 'Solo tú puedes verlo' }}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  @click="form.visibility.isPublished = !form.visibility.isPublished"
                  :class="[
                    'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none mt-0.5',
                    form.visibility.isPublished ? 'bg-brand-bg-dark' : 'bg-gray-200',
                  ]"
                >
                  <span
                    :class="[
                      'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
                      form.visibility.isPublished ? 'translate-x-6' : 'translate-x-1',
                    ]"
                  />
                </button>
              </div>

              <!-- Visible en todos los municipios -->
              <div class="flex items-start justify-between gap-4 sm:gap-6 p-4 sm:p-5 rounded-2xl border border-gray-200">
                <div class="min-w-0">
                  <div class="flex items-center gap-2 mb-1">
                    <Globe class="w-4 h-4 text-sky-600" />
                    <p class="font-semibold text-brand-text text-sm">Visible en todos los municipios</p>
                  </div>
                  <p class="text-brand-azulgris text-xs leading-relaxed">
                    Tu negocio también aparecerá en las búsquedas de otros municipios, además de su municipio base.
                  </p>
                </div>
                <button
                  type="button"
                  @click="form.visibility.visibleInAllCities = !form.visibility.visibleInAllCities"
                  :class="[
                    'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none mt-0.5',
                    form.visibility.visibleInAllCities ? 'bg-brand-bg-dark' : 'bg-gray-200',
                  ]"
                >
                  <span
                    :class="[
                      'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
                      form.visibility.visibleInAllCities ? 'translate-x-6' : 'translate-x-1',
                    ]"
                  />
                </button>
              </div>

              <!-- Nota informativa -->
              <div class="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200">
                <Info class="w-4 h-4 text-brand-azulgris shrink-0 mt-0.5" />
                <p class="text-brand-azulgris text-xs leading-relaxed">
                  Los cambios de visibilidad se aplican de inmediato al guardar.
                </p>
              </div>

            </div>
          </template>

        </div>
      </div>

    </div>
    </template>

    <!-- Modal: QR del menú -->
    <BusinessQrModal :open="qrOpen" :negocio="negocio" @close="qrOpen = false" />
  </div>
</template>
