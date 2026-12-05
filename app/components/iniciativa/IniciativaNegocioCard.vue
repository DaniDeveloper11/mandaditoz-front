<script setup>
import { MapPin, Star, BadgeCheck } from '@lucide/vue'
import { businessUrl } from '~/utils/urls'
import { recordarOrigenVisita } from '~/composables/useBusinessEvents'

// Tarjeta de un negocio miembro. Mismo diseño que los destacados de
// pages/[city]/index.vue (copiado a propósito para no tocar esa página), con
// el logo cuando lo hay.
const props = defineProps({
  negocio: { type: Object, required: true },
  // p. ej. 'initiative:conecta-valles': se anota al hacer clic para que la
  // vista de la ficha se registre con ese origen (ver useBusinessEvents).
  origen: { type: String, default: null },
})

function alAbrir() {
  if (props.origen) recordarOrigenVisita(props.negocio.documentId, props.origen)
}
</script>

<template>
  <a
    :href="businessUrl(negocio)"
    class="group bg-white rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col"
    @click="alAbrir"
  >
    <div class="flex items-start gap-4">
      <div
        class="w-14 h-14 rounded-xl overflow-hidden flex items-center justify-center text-white font-bold text-xl shrink-0"
        :class="negocio.category?.color ? '' : 'bg-brand-bg-dark'"
        :style="negocio.category?.color ? { backgroundColor: negocio.category.color + '33' } : {}"
      >
        <img
          v-if="negocio.logo?.url"
          :src="negocio.logo.url"
          :alt="negocio.name"
          class="w-full h-full object-cover bg-white"
          loading="lazy"
        />
        <span v-else>{{ (negocio.name ?? '?').charAt(0) }}</span>
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5">
          <h3 class="font-display font-bold text-brand-text text-lg leading-tight truncate">{{ negocio.name }}</h3>
          <BadgeCheck v-if="negocio.isVerified" class="w-[18px] h-[18px] text-brand-primary shrink-0" />
        </div>
        <p v-if="negocio.category?.name || negocio.city?.name" class="text-brand-azulgris text-xs font-medium mt-0.5">
          {{ [negocio.category?.name, negocio.city?.name].filter(Boolean).join(' · ') }}
        </p>
      </div>
    </div>
    <div v-if="negocio.address" class="flex items-center gap-1.5 text-brand-azulgris text-xs mt-4">
      <MapPin class="w-4 h-4 text-brand-primary shrink-0" />
      <span class="truncate">{{ negocio.address }}</span>
    </div>
    <p v-if="negocio.shortDescription" class="text-slate-600 text-sm leading-relaxed line-clamp-2 mt-3">
      {{ negocio.shortDescription }}
    </p>
    <div class="mt-auto pt-5">
      <div class="pt-4 border-t border-gray-100 flex items-center justify-between text-sm">
        <div v-if="negocio.ratingCount" class="flex items-center gap-1 font-semibold text-brand-text">
          <Star class="w-4 h-4 text-amber-400 fill-amber-400" />
          <span>{{ negocio.ratingAverage.toFixed(1) }}</span>
          <span class="text-brand-azulgris font-normal">({{ negocio.ratingCount }})</span>
        </div>
        <span v-else class="text-brand-azulgris text-xs">Sin reseñas todavía</span>
        <span class="text-brand-primary font-semibold group-hover:underline">Ver ficha</span>
      </div>
    </div>
  </a>
</template>
