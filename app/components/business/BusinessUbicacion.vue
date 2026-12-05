<script setup>
import { Crosshair, Loader2, MapPin, Trash2 } from '@lucide/vue'
import 'leaflet/dist/leaflet.css'

/**
 * Ubicación del negocio en el mapa (`geo` del backend), capturada por el dueño.
 *
 * - Toca el mapa para poner el pin; arrástralo para afinarlo.
 * - "Usar mi ubicación" pide el GPS del navegador (útil si está en su local).
 *
 * Mapa de OpenStreetMap con Leaflet: no necesita API key. Leaflet toca
 * `window` al importarse, así que se carga en onMounted (nunca en SSR).
 * El pin es un divIcon con SVG en línea: los íconos PNG de Leaflet se pierden
 * al empaquetar con Vite.
 */
const props = defineProps({
  // { lat, lng } | null
  modelValue: { type: Object, default: null },
})
// `gps`: la ubicación vino de "Usar mi ubicación" (el padre puede llenar la
// dirección con ella; no se emite al tocar o arrastrar el pin).
const emit = defineEmits(['update:modelValue', 'gps'])

// Centro cuando aún no hay pin. La API pública no expone las coordenadas del
// municipio, así que se arranca en Etzatlán (centro de la Región Valles); el
// dueño puede usar su GPS o moverse por el mapa.
const CENTRO_DEFAULT = { lat: 20.7667, lng: -104.0833 }
const ZOOM_CON_PIN = 17
const ZOOM_SIN_PIN = 14

const contenedor = ref(null)
const buscando = ref(false)
const aviso = ref('')

let L = null
let mapa = null
let marcador = null

const tienePin = computed(() => props.modelValue?.lat != null && props.modelValue?.lng != null)

const redondear = n => Math.round(Number(n) * 1e6) / 1e6

function icono() {
  return L.divIcon({
    className: '',
    iconSize: [32, 40],
    iconAnchor: [16, 40],
    html: '<svg width="32" height="40" viewBox="0 0 32 40" xmlns="http://www.w3.org/2000/svg">'
      + '<path d="M16 0C7.2 0 0 7 0 15.7 0 27.4 16 40 16 40s16-12.6 16-24.3C32 7 24.8 0 16 0z" fill="#1D5A8A"/>'
      + '<circle cx="16" cy="15.5" r="6" fill="#fff"/></svg>',
  })
}

function fijar(lat, lng, { centrar = false } = {}) {
  const valor = { lat: redondear(lat), lng: redondear(lng) }
  emit('update:modelValue', valor)
  pintarPin(valor, centrar)
}

function pintarPin(valor, centrar) {
  if (!mapa) return
  if (!marcador) {
    marcador = L.marker([valor.lat, valor.lng], { icon: icono(), draggable: true, keyboard: false }).addTo(mapa)
    marcador.on('dragend', () => {
      const p = marcador.getLatLng()
      fijar(p.lat, p.lng)
    })
  } else {
    marcador.setLatLng([valor.lat, valor.lng])
  }
  if (centrar) mapa.setView([valor.lat, valor.lng], Math.max(mapa.getZoom(), ZOOM_CON_PIN))
}

function quitar() {
  emit('update:modelValue', null)
  if (marcador) {
    marcador.remove()
    marcador = null
  }
  aviso.value = ''
}

function usarMiUbicacion() {
  aviso.value = ''
  if (!navigator.geolocation) {
    aviso.value = 'Tu navegador no puede compartir tu ubicación. Toca el mapa en el lugar de tu negocio.'
    return
  }
  buscando.value = true
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      buscando.value = false
      fijar(pos.coords.latitude, pos.coords.longitude, { centrar: true })
      emit('gps', { lat: redondear(pos.coords.latitude), lng: redondear(pos.coords.longitude) })
      if (pos.coords.accuracy > 100) {
        aviso.value = 'La ubicación salió aproximada. Revisa el pin y arrástralo si hace falta.'
      }
    },
    (err) => {
      buscando.value = false
      aviso.value = err.code === err.PERMISSION_DENIED
        ? 'No diste permiso para usar tu ubicación. Toca el mapa en el lugar de tu negocio.'
        : 'No pudimos obtener tu ubicación. Toca el mapa en el lugar de tu negocio.'
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
  )
}

onMounted(async () => {
  L = (await import('leaflet')).default
  if (!contenedor.value) return
  const inicio = tienePin.value ? props.modelValue : CENTRO_DEFAULT

  mapa = L.map(contenedor.value, {
    center: [Number(inicio.lat), Number(inicio.lng)],
    zoom: tienePin.value ? ZOOM_CON_PIN : ZOOM_SIN_PIN,
    scrollWheelZoom: false,
  })
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(mapa)

  if (tienePin.value) pintarPin({ lat: Number(props.modelValue.lat), lng: Number(props.modelValue.lng) }, false)
  mapa.on('click', e => fijar(e.latlng.lat, e.latlng.lng))
  // El contenedor puede haber cambiado de tamaño mientras cargaba Leaflet.
  setTimeout(() => mapa?.invalidateSize(), 0)
})

// Si el valor cambia desde fuera (p. ej. al recargar el negocio tras guardar).
watch(() => props.modelValue, (v) => {
  if (!mapa) return
  if (v?.lat != null && v?.lng != null) pintarPin({ lat: Number(v.lat), lng: Number(v.lng) }, false)
  else if (marcador) { marcador.remove(); marcador = null }
})

onBeforeUnmount(() => {
  mapa?.remove()
  mapa = null
  marcador = null
})
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
      <p class="text-xs text-brand-azulgris">
        {{ tienePin ? 'Arrastra el pin si no quedó justo en tu entrada.' : 'Toca el mapa en el lugar de tu negocio.' }}
      </p>
      <div class="flex items-center gap-3">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 text-brand-primary text-sm font-semibold hover:underline disabled:opacity-50"
          :disabled="buscando"
          @click="usarMiUbicacion"
        >
          <Loader2 v-if="buscando" class="w-4 h-4 animate-spin" />
          <Crosshair v-else class="w-4 h-4" />
          Usar mi ubicación
        </button>
        <button
          v-if="tienePin"
          type="button"
          class="inline-flex items-center gap-1 text-brand-azulgris text-sm hover:text-red-600"
          @click="quitar"
        >
          <Trash2 class="w-4 h-4" /> Quitar
        </button>
      </div>
    </div>

    <div
      ref="contenedor"
      class="relative z-0 h-72 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden"
      role="application"
      aria-label="Mapa para marcar la ubicación del negocio"
    />

    <p v-if="aviso" class="text-xs text-amber-700 mt-2">{{ aviso }}</p>
    <p v-else-if="tienePin" class="flex items-center gap-1 text-xs text-brand-azulgris mt-2 tabular-nums">
      <MapPin class="w-3.5 h-3.5 shrink-0" />
      {{ modelValue.lat }}, {{ modelValue.lng }}
    </p>
  </div>
</template>
