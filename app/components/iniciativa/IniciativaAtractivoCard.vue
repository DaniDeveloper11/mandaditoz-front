<script setup>
import { MapPin, ExternalLink, Navigation } from '@lucide/vue'

// Atractivo turístico (no es negocio): sin ficha propia por ahora, así que la
// tarjeta muestra todo lo útil y enlaza a "cómo llegar" cuando hay coordenadas.
const props = defineProps({
  atractivo: { type: Object, required: true },
})

const foto = computed(() => props.atractivo.photos?.[0] ?? null)
const comoLlegar = computed(() => {
  const g = props.atractivo.geo
  return g?.lat != null && g?.lng != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lng}`
    : null
})
</script>

<template>
  <article class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
    <div class="aspect-[16/10] bg-slate-100 overflow-hidden">
      <img
        v-if="foto?.url"
        :src="foto.formats?.medium?.url || foto.url"
        :alt="foto.alternativeText || atractivo.name"
        class="w-full h-full object-cover"
        loading="lazy"
      />
      <div v-else class="w-full h-full flex items-center justify-center text-brand-azulgris">
        <MapPin class="w-8 h-8" />
      </div>
    </div>
    <div class="p-6 flex flex-col flex-1">
      <h3 class="font-display font-bold text-brand-text text-xl leading-tight">{{ atractivo.name }}</h3>
      <p v-if="atractivo.city?.name" class="text-brand-azulgris text-sm mt-1">{{ atractivo.city.name }}</p>
      <p v-if="atractivo.summary" class="text-slate-600 text-sm leading-relaxed line-clamp-3 mt-3">{{ atractivo.summary }}</p>
      <p v-if="atractivo.addressText" class="flex items-start gap-1.5 text-brand-azulgris text-xs mt-4">
        <MapPin class="w-4 h-4 text-brand-primary shrink-0" />
        <span>{{ atractivo.addressText }}</span>
      </p>
      <div v-if="comoLlegar || atractivo.externalUrl" class="flex flex-wrap gap-5 mt-auto pt-5">
        <a
          v-if="comoLlegar"
          :href="comoLlegar"
          target="_blank"
          rel="noopener nofollow"
          class="inline-flex items-center gap-1.5 text-brand-primary text-sm font-semibold hover:underline"
        >
          <Navigation class="w-4 h-4" /> Cómo llegar
        </a>
        <a
          v-if="atractivo.externalUrl"
          :href="atractivo.externalUrl"
          target="_blank"
          rel="noopener nofollow"
          class="inline-flex items-center gap-1.5 text-brand-primary text-sm font-semibold hover:underline"
        >
          <ExternalLink class="w-4 h-4" /> Más información
        </a>
      </div>
    </div>
  </article>
</template>
