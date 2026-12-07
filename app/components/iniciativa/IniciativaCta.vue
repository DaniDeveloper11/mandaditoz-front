<script setup>
import { ArrowRight, MapPin, Sparkles } from '@lucide/vue'
import { mapIniciativa } from '~/utils/strapi'
import { initiativeUrl } from '~/utils/urls'

/**
 * Invitación a una iniciativa de zona, para la portada. El nombre, la frase y
 * los municipios salen del panel; si la iniciativa no existe o está en
 * borrador (la API solo devuelve publicadas) el bloque no se pinta.
 *
 * La imagen del teléfono desborda la tarjeta por arriba a propósito: la
 * tarjeta NO lleva overflow-hidden (el fondo decorativo va en una capa aparte
 * que sí recorta) y la sección deja el aire de arriba para el desborde.
 */
const props = defineProps({
  slug: { type: String, required: true },
})

const apiBase = useRuntimeConfig().public.apiBase
const { data: ini } = await useFetch(`${apiBase}/initiatives/${encodeURIComponent(props.slug)}`, {
  key: `cta-iniciativa|${props.slug}`,
  transform: res => mapIniciativa(res?.data),
})
</script>

<template>
  <section v-if="ini" class="bg-white px-6 md:px-12 pt-36 pb-14 md:pt-40 lg:pt-56 md:pb-20">
    <div class="relative max-w-6xl mx-auto rounded-3xl bg-brand-bg-dark text-white">
      <!-- Fondo decorativo (recortado a la tarjeta) -->
      <div class="absolute inset-0 rounded-3xl overflow-hidden pointer-events-none" aria-hidden="true">
        <div class="absolute -left-24 -bottom-32 w-96 h-96 rounded-full bg-brand-primary/40 blur-3xl" />
        <div class="absolute right-0 top-0 w-2/3 h-full bg-gradient-to-l from-brand-primary/30 to-transparent" />
      </div>

      <div class="relative grid md:grid-cols-[1fr_minmax(0,420px)] lg:grid-cols-[1fr_minmax(0,480px)] items-end">
        <!-- Imagen: arriba en móvil, a la derecha en escritorio; desborda la tarjeta -->
        <div class="relative md:order-last md:self-stretch">
          <img
            src="/conecta-valles/cta-telefono-720.webp"
            srcset="/conecta-valles/cta-telefono-480.webp 480w, /conecta-valles/cta-telefono-720.webp 720w, /conecta-valles/cta-telefono-1080.webp 1080w"
            sizes="(min-width: 1024px) 480px, (min-width: 768px) 420px, 288px"
            width="720"
            height="932"
            alt="La Región Valles ilustrada en la pantalla de un teléfono"
            loading="lazy"
            decoding="async"
            class="block w-72 max-w-full h-auto mx-auto -mt-32 drop-shadow-2xl
                   md:absolute md:mt-0 md:mx-0 md:bottom-0 md:right-2 md:w-[420px] lg:w-[480px]"
          />
        </div>

        <div class="px-6 pb-8 pt-4 sm:px-10 md:py-14 lg:px-14 lg:py-16 md:pr-0">
          <p class="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-white/90">
            <Sparkles class="w-3.5 h-3.5" /> Nuevo en la región
          </p>
          <h2 class="font-display font-black text-4xl md:text-5xl leading-tight mt-4">{{ ini.name }}</h2>
          <p v-if="ini.tagline" class="text-white/85 text-base md:text-lg leading-relaxed mt-3 max-w-md">
            {{ ini.tagline }}
          </p>
          <p v-if="ini.cities.length" class="flex items-start gap-1.5 text-white/65 text-sm mt-4">
            <MapPin class="w-4 h-4 mt-0.5 shrink-0" />
            <span>{{ ini.cities.map(c => c.name).join(' · ') }}</span>
          </p>
          <div class="flex flex-col sm:flex-row gap-3 mt-8">
            <NuxtLink
              :to="initiativeUrl(ini.slug)"
              class="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-5 py-3 text-sm font-bold text-brand-text hover:bg-white/90 transition-colors"
            >
              Conocer {{ ini.name }} <ArrowRight class="w-4 h-4" />
            </NuxtLink>
            <NuxtLink
              to="/mis-negocios"
              class="inline-flex items-center justify-center rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
            >
              Sumar mi negocio
            </NuxtLink>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
