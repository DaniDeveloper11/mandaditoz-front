<script setup>
import { Sparkles } from '@lucide/vue'
import { initiativeUrl } from '~/utils/urls'

// Insignias en la ficha del negocio: una por iniciativa en la que está activo.
// Los datos vienen del campo calculado `initiatives` del backend.
defineProps({
  iniciativas: { type: Array, default: () => [] },
  // El hero de la ficha cambia de fondo (claro/oscuro) según la hora.
  sobreClaro: { type: Boolean, default: false },
})
</script>

<template>
  <NuxtLink
    v-for="ini in iniciativas"
    :key="ini.slug"
    :to="initiativeUrl(ini.slug)"
    :class="[
      'inline-flex items-center gap-1.5 pr-3 py-1 rounded-full border text-xs font-semibold hover:opacity-90 transition-opacity',
      ini.logo?.url ? 'pl-1' : 'pl-3',
      sobreClaro ? 'border-brand-text/20 bg-black/5 text-brand-text' : 'border-white/20 bg-white/10 text-white',
    ]"
    :title="`Parte de ${ini.name}`"
  >
    <img
      v-if="ini.logo?.url"
      :src="ini.logo.formats?.thumbnail?.url || ini.logo.url"
      :alt="''"
      class="w-5 h-5 rounded-full object-cover bg-white"
    />
    <Sparkles v-else class="w-3 h-3" />
    Parte de {{ ini.name }}
  </NuxtLink>
</template>
