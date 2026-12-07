<script setup>
import { ChevronLeft, ChevronRight, ExternalLink, Map as MapIcon, MapPin, Navigation } from '@lucide/vue'
import 'leaflet/dist/leaflet.css'

/**
 * "Qué visitar" de una iniciativa: mapa con un marcador numerado por atractivo
 * y, al lado, la ficha del seleccionado (diseño Stitch "Mapa y Experiencias").
 *
 * - Leaflet + teselas de OpenStreetMap, sin API key (mismo criterio que
 *   BusinessUbicacion). Se importa en onMounted: toca `window`.
 * - La ficha se pinta también en SSR y sin mapa, y trae anterior/siguiente:
 *   en celular es la forma cómoda de recorrerlos, y un atractivo sin `geo`
 *   sigue siendo alcanzable.
 * - Los chips filtran por municipio; solo salen si hay más de uno.
 */
const props = defineProps({
  atractivos: { type: Array, required: true },
})

const filtroCiudad = ref('')
const seleccionado = ref(0)

const municipios = computed(() => {
  const vistos = new Map()
  for (const a of props.atractivos) if (a.city?.slug && !vistos.has(a.city.slug)) vistos.set(a.city.slug, a.city.name)
  return [...vistos].map(([slug, name]) => ({ slug, name }))
})

const visibles = computed(() =>
  filtroCiudad.value ? props.atractivos.filter(a => a.city?.slug === filtroCiudad.value) : props.atractivos,
)
const actual = computed(() => visibles.value[seleccionado.value] ?? visibles.value[0] ?? null)
const foto = computed(() => actual.value?.photos?.[0] ?? null)
const tieneGeo = a => a?.geo?.lat != null && a?.geo?.lng != null
const comoLlegar = computed(() =>
  tieneGeo(actual.value)
    ? `https://www.google.com/maps/dir/?api=1&destination=${actual.value.geo.lat},${actual.value.geo.lng}`
    : null,
)
const hayMapa = computed(() => props.atractivos.some(tieneGeo))

function mover(paso) {
  const n = visibles.value.length
  if (!n) return
  seleccionado.value = (seleccionado.value + paso + n) % n
}

// Mapa ---------------------------------------------------------------------
const contenedor = ref(null)
let L = null
let mapa = null
let capa = null

function icono(numero, activo) {
  const fondo = activo ? '#1D5A8A' : '#ffffff'
  const texto = activo ? '#ffffff' : '#1D5A8A'
  const anillo = activo ? 'box-shadow:0 0 0 4px #cfe5ff;' : ''
  return L.divIcon({
    className: '',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<span style="display:flex;width:34px;height:34px;border-radius:9999px;align-items:center;justify-content:center;`
      + `background:${fondo};color:${texto};border:2px solid #1D5A8A;font:700 14px Inter,sans-serif;`
      + `box-shadow:0 2px 6px rgba(0,0,0,.25);${anillo}">${numero}</span>`,
  })
}

function pintar({ encuadrar = false } = {}) {
  if (!mapa) return
  capa.clearLayers()
  const puntos = []
  visibles.value.forEach((a, i) => {
    if (!tieneGeo(a)) return
    const activo = i === seleccionado.value
    const m = L.marker([a.geo.lat, a.geo.lng], {
      icon: icono(i + 1, activo),
      title: a.name,
      alt: a.name,
      zIndexOffset: activo ? 1000 : 0,
    })
    m.bindTooltip(`${i + 1}. ${a.name}`, { direction: 'top', offset: [0, -16] })
    m.on('click', () => { seleccionado.value = i })
    capa.addLayer(m)
    puntos.push([a.geo.lat, a.geo.lng])
  })
  if (encuadrar && puntos.length) {
    mapa.fitBounds(puntos, { padding: [48, 48], maxZoom: 14 })
  }
}

function centrar() {
  pintar({ encuadrar: true })
}

onMounted(async () => {
  if (!hayMapa.value || !contenedor.value) return
  L = (await import('leaflet')).default
  mapa = L.map(contenedor.value, { scrollWheelZoom: false, zoomControl: false })
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(mapa)
  capa = L.layerGroup().addTo(mapa)
  pintar({ encuadrar: true })
})

onBeforeUnmount(() => {
  mapa?.remove()
  mapa = null
})

watch(filtroCiudad, () => {
  seleccionado.value = 0
  pintar({ encuadrar: true })
})
watch(seleccionado, () => {
  pintar()
  const a = actual.value
  if (mapa && tieneGeo(a)) mapa.panTo([a.geo.lat, a.geo.lng])
})
</script>

<template>
  <div class="space-y-6">
    <div v-if="municipios.length > 1 || hayMapa" class="flex flex-wrap items-center justify-between gap-4">
      <div v-if="municipios.length > 1" class="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar atractivos por municipio">
        <button
          type="button"
          class="px-3.5 py-1.5 rounded-full text-xs transition-colors"
          :class="!filtroCiudad ? 'bg-brand-primary text-white font-semibold shadow-sm' : 'bg-slate-100 text-brand-azulgris font-medium hover:bg-slate-200'"
          :aria-pressed="!filtroCiudad"
          @click="filtroCiudad = ''"
        >
          Todos
        </button>
        <button
          v-for="c in municipios"
          :key="c.slug"
          type="button"
          class="px-3.5 py-1.5 rounded-full text-xs transition-colors"
          :class="filtroCiudad === c.slug ? 'bg-brand-primary text-white font-semibold shadow-sm' : 'bg-slate-100 text-brand-azulgris font-medium hover:bg-slate-200'"
          :aria-pressed="filtroCiudad === c.slug"
          @click="filtroCiudad = c.slug"
        >
          {{ c.name }}
        </button>
      </div>
      <span v-if="hayMapa" class="hidden md:inline text-xs font-medium text-brand-azulgris">Toca un marcador para ver detalles</span>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <!-- Mapa -->
      <div
        v-if="hayMapa"
        class="lg:col-span-8 relative rounded-2xl overflow-hidden border border-gray-200 bg-[#f4efe6] min-h-[320px] lg:min-h-[440px] shadow-sm"
      >
        <!-- Div vacío en SSR; Leaflet lo llena en onMounted. Sin <ClientOnly>:
             su slot se monta un tick después y el ref llegaría null. -->
        <div ref="contenedor" class="absolute inset-0 z-0" />
        <div class="absolute top-4 left-4 z-[500] hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 border border-gray-200 shadow-sm text-xs font-semibold text-brand-text pointer-events-none">
          <MapIcon class="w-4 h-4 text-brand-primary" />
          <span>{{ municipios.map(c => c.name).join(' · ') || 'Mapa' }}</span>
        </div>
        <button
          type="button"
          class="absolute bottom-[92px] right-[10px] z-[500] w-[34px] h-[34px] rounded-xl bg-white border border-gray-200 shadow-sm flex items-center justify-center text-brand-primary hover:bg-slate-50"
          aria-label="Centrar mapa"
          @click="centrar"
        >
          <Navigation class="w-4 h-4" />
        </button>
      </div>

      <!-- Ficha del atractivo seleccionado -->
      <aside
        v-if="actual"
        class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col justify-between"
        :class="hayMapa ? 'lg:col-span-4' : 'lg:col-span-6 lg:col-start-4'"
      >
        <div>
          <div class="aspect-[16/10] w-full overflow-hidden bg-slate-100 relative">
            <img
              v-if="foto?.url"
              :src="foto.formats?.medium?.url || foto.url"
              :alt="foto.alternativeText || actual.name"
              class="w-full h-full object-cover"
              loading="lazy"
            />
            <div v-else class="w-full h-full flex items-center justify-center text-brand-azulgris">
              <MapPin class="w-8 h-8" />
            </div>
            <span class="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 text-brand-primary text-xs font-semibold shadow-sm">
              Atractivo {{ seleccionado + 1 }} de {{ visibles.length }}
            </span>
          </div>
          <div class="p-6">
            <h3 class="font-display font-bold text-2xl text-brand-text leading-tight">{{ actual.name }}</h3>
            <p v-if="actual.city?.name" class="text-sm font-medium text-brand-primary mt-1">{{ actual.city.name }}</p>
            <p v-if="actual.summary" class="mt-3 text-sm text-slate-600 leading-relaxed">{{ actual.summary }}</p>
            <p v-if="actual.addressText" class="mt-4 flex items-start gap-1.5 text-xs text-brand-azulgris">
              <MapPin class="w-4 h-4 text-brand-primary shrink-0" />
              <span>{{ actual.addressText }}</span>
            </p>
          </div>
        </div>
        <div class="px-6 pb-6 pt-4 flex items-center justify-between gap-4 border-t border-gray-100">
          <div class="flex flex-wrap items-center gap-5 text-sm font-semibold">
            <a
              v-if="comoLlegar"
              :href="comoLlegar"
              target="_blank"
              rel="noopener nofollow"
              class="inline-flex items-center gap-1.5 text-brand-primary hover:underline"
            >
              <Navigation class="w-4 h-4" /> Cómo llegar
            </a>
            <a
              v-if="actual.externalUrl"
              :href="actual.externalUrl"
              target="_blank"
              rel="noopener nofollow"
              class="inline-flex items-center gap-1.5 text-brand-primary hover:underline"
            >
              <ExternalLink class="w-4 h-4" /> Más información
            </a>
          </div>
          <div v-if="visibles.length > 1" class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              class="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-brand-text hover:border-brand-primary hover:text-brand-primary"
              aria-label="Atractivo anterior"
              @click="mover(-1)"
            >
              <ChevronLeft class="w-4 h-4" />
            </button>
            <button
              type="button"
              class="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-brand-text hover:border-brand-primary hover:text-brand-primary"
              aria-label="Atractivo siguiente"
              @click="mover(1)"
            >
              <ChevronRight class="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>
