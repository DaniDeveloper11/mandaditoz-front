<script setup>
import { ChevronLeft } from '@lucide/vue'
import { useTerminosIniciativa } from '~/composables/useInitiatives'
import { initiativeUrl, initiativeTermsUrl } from '~/utils/urls'

// Términos y condiciones de una iniciativa, con su versión y fecha: es el
// texto exacto que acepta el dueño al unirse (el backend guarda versión y hash).
const props = defineProps({
  slug: { type: String, required: true },
})

const siteUrl = String(useRuntimeConfig().public?.siteUrl ?? '').replace(/\/$/, '')
const { terminos, apiCaida, listo } = useTerminosIniciativa(props.slug)
await listo

if (apiCaida.value) {
  throw createError({ statusCode: 503, statusMessage: 'Servicio no disponible', fatal: true })
}
if (!terminos.value?.termsText) {
  throw createError({ statusCode: 404, statusMessage: 'Página no encontrada', fatal: true })
}

// Con año y zona horaria explícita: corre en SSR con el servidor en UTC.
const FMT = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City', day: 'numeric', month: 'long', year: 'numeric',
})
const actualizado = computed(() =>
  terminos.value.termsUpdatedAt ? FMT.format(new Date(terminos.value.termsUpdatedAt)) : null,
)

const pageUrl = `${siteUrl}${initiativeTermsUrl(props.slug)}`
const titulo = `Términos y condiciones de ${terminos.value.name}`
useSeoMeta({
  title: `${titulo} | Mandaditoz`,
  description: `Términos y condiciones para los negocios que forman parte de ${terminos.value.name}.`,
  ogUrl: pageUrl,
})
useHead({ link: [{ rel: 'canonical', href: pageUrl }] })
</script>

<template>
  <div class="bg-white px-6 md:px-12 py-10">
    <div class="max-w-3xl mx-auto">
      <NuxtLink
        :to="initiativeUrl(slug)"
        class="inline-flex items-center gap-1 text-brand-primary text-sm font-semibold hover:underline"
      >
        <ChevronLeft class="w-4 h-4" /> {{ terminos.name }}
      </NuxtLink>
      <h1 class="font-display font-black text-3xl md:text-4xl text-brand-text leading-tight mt-4">
        {{ titulo }}
      </h1>
      <p class="text-brand-azulgris text-sm mt-2">
        Versión {{ terminos.termsVersion }}<template v-if="actualizado"> · actualizados el {{ actualizado }}</template>
      </p>
      <div class="mt-8">
        <IniciativaTexto :texto="terminos.termsText" />
      </div>
    </div>
  </div>
</template>
