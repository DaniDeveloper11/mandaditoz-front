<script setup>
import { ArrowRight, ChevronLeft, ChevronRight, ExternalLink, FileText, Handshake } from '@lucide/vue'
import { useIniciativa, useMiembrosIniciativa } from '~/composables/useInitiatives'
import { queryEventos } from '~/composables/useEventos'
import { mapCityPost } from '~/utils/strapi'
import { initiativeUrl, initiativeTermsUrl } from '~/utils/urls'
import { buildBreadcrumbJsonLd, serializeJsonLd, ogImageDe } from '~/utils/seo'

/**
 * Página pública de una iniciativa de zona. Genérica: la página de cada
 * iniciativa (pages/conecta-valles/index.vue) solo fija el slug. Todo el
 * contenido sale del panel.
 *
 * Cada sección se oculta si no tiene datos: una sección con título y cero
 * tarjetas se lee como sitio roto (mismo criterio que EventBand).
 */
const props = defineProps({
  slug: { type: String, required: true },
})

const config = useRuntimeConfig()
const siteUrl = String(config.public?.siteUrl ?? '').replace(/\/$/, '')
const apiBase = config.public.apiBase

const { iniciativa, atractivos, apiCaida, listo } = useIniciativa(props.slug)
await listo

if (apiCaida.value) {
  throw createError({ statusCode: 503, statusMessage: 'Servicio no disponible', fatal: true })
}
if (!iniciativa.value) {
  throw createError({ statusCode: 404, statusMessage: 'Página no encontrada', fatal: true })
}

const ini = iniciativa
const origen = `initiative:${props.slug}`

// Negocios miembros ------------------------------------------------------------
const filtroCiudad = ref('')
const filtroCategoria = ref('')
const pagina = ref(1)
watch([filtroCiudad, filtroCategoria], () => { pagina.value = 1 })

const filtros = computed(() => ({
  city: filtroCiudad.value || null,
  category: filtroCategoria.value || null,
  pagina: pagina.value,
}))
const { miembros, meta, pending: cargandoMiembros, listo: listoMiembros } = useMiembrosIniciativa(props.slug, filtros)
await listoMiembros

// Se fijan con la primera respuesta (sin filtros): así la sección no
// desaparece cuando un filtro deja cero resultados.
const totalMiembros = ref(meta.value?.pagination?.total ?? 0)
const opcionesCiudad = computed(() => meta.value?.cities ?? ini.value.cities)
const opcionesCategoria = computed(() => meta.value?.categories ?? [])
const paginacion = computed(() => meta.value?.pagination ?? null)
const hayFiltros = computed(() => !!(filtroCiudad.value || filtroCategoria.value))

// Eventos de la zona -----------------------------------------------------------
const citySlugs = ini.value.cities.map(c => c.slug)
const { data: eventosRes } = await useFetch(`${apiBase}/city-posts`, {
  key: `iniciativa-eventos|${props.slug}`,
  query: queryEventos({ citySlugs, porPagina: 6 }),
})
const eventos = computed(() => (eventosRes.value?.data ?? []).map(mapCityPost).filter(Boolean))

// SEO --------------------------------------------------------------------------
const pageUrl = `${siteUrl}${initiativeUrl(props.slug)}`
const seoTitle = computed(() => ini.value.seo?.metaTitle || `${ini.value.name} | Mandaditoz`)
const seoDescription = computed(() =>
  ini.value.seo?.metaDescription
  || ini.value.tagline
  || `Negocios, atractivos y eventos de ${ini.value.name}: ${ini.value.cities.map(c => c.name).join(', ')}.`,
)
// ogImageDe devuelve { url, width, height, type }; aquí basta la URL.
const ogImage = computed(() =>
  (ogImageDe(ini.value.seo?.ogImage) ?? ogImageDe(ini.value.coverPhoto))?.url || `${siteUrl}/og-default.jpg`,
)

useSeoMeta({
  title: () => seoTitle.value,
  description: () => seoDescription.value,
  ogType: 'website',
  ogTitle: () => seoTitle.value,
  ogDescription: () => seoDescription.value,
  ogUrl: pageUrl,
  ogImage: () => ogImage.value,
  twitterCard: 'summary_large_image',
})
useHead(() => ({
  link: [{ rel: 'canonical', href: pageUrl }],
  script: [{
    type: 'application/ld+json',
    innerHTML: serializeJsonLd(buildBreadcrumbJsonLd([
      { name: 'Inicio', url: `${siteUrl}/` },
      { name: ini.value.name, url: pageUrl },
    ])),
  }],
}))
</script>

<template>
  <div>
    <!-- Hero -->
    <section class="relative bg-brand-bg-dark text-white overflow-hidden">
      <img
        v-if="ini.coverPhoto?.url"
        :src="ini.coverPhoto.formats?.large?.url || ini.coverPhoto.url"
        :alt="ini.coverPhoto.alternativeText || ''"
        class="absolute inset-0 w-full h-full object-cover opacity-40"
      />
      <div class="relative px-6 md:px-12 py-16 md:py-24">
        <div class="max-w-6xl mx-auto flex flex-col md:flex-row items-start md:items-center gap-8">
          <div
            v-if="ini.logo?.url"
            class="w-28 h-28 rounded-2xl bg-white shadow-lg p-3 shrink-0 flex items-center justify-center"
          >
            <img :src="ini.logo.url" :alt="ini.name" class="w-full h-full object-contain" />
          </div>
          <div class="min-w-0 max-w-3xl">
            <h1 class="font-display font-black text-4xl sm:text-5xl md:text-6xl tracking-tight leading-tight">{{ ini.name }}</h1>
            <p v-if="ini.tagline" class="text-white/90 text-lg sm:text-xl mt-3 leading-relaxed">
              {{ ini.tagline }}
            </p>
            <p v-if="ini.cities.length" class="text-white/75 text-sm tracking-wide mt-4">
              {{ ini.cities.map(c => c.name).join(' · ') }}
            </p>
            <a
              v-if="ini.description"
              href="#que-es"
              class="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white text-brand-primary text-sm font-semibold hover:bg-blue-50 transition-colors shadow-sm"
            >
              Conoce más sobre {{ ini.name }} <ArrowRight class="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </section>

    <!-- Qué visitar: mapa + ficha del atractivo -->
    <section v-if="atractivos.length" class="bg-white px-6 md:px-12 py-16 md:py-20">
      <div class="max-w-6xl mx-auto">
        <div class="mb-10">
          <h2 class="font-display font-black text-3xl md:text-4xl text-brand-text">Qué visitar</h2>
          <p class="text-brand-azulgris text-base mt-2">Atractivos naturales e históricos de la zona</p>
        </div>
        <IniciativaMapaAtractivos :atractivos="atractivos" />
      </div>
    </section>

    <!-- Negocios -->
    <section v-if="totalMiembros" class="bg-slate-50 px-6 md:px-12 py-16 md:py-20">
      <div class="max-w-6xl mx-auto">
        <div class="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <h2 class="font-display font-black text-3xl md:text-4xl text-brand-text">Negocios de {{ ini.name }}</h2>
            <p class="text-brand-azulgris text-base mt-2">
              {{ totalMiembros }} {{ totalMiembros === 1 ? 'negocio forma parte' : 'negocios forman parte' }} de la iniciativa
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <select
              v-if="opcionesCiudad.length > 1"
              v-model="filtroCiudad"
              aria-label="Filtrar por municipio"
              class="rounded-lg border border-gray-200 bg-white pl-3.5 pr-9 py-2.5 text-sm text-brand-text focus:border-brand-primary focus:ring-brand-primary"
            >
              <option value="">Todos los municipios</option>
              <option v-for="c in opcionesCiudad" :key="c.slug" :value="c.slug">{{ c.name }}</option>
            </select>
            <select
              v-if="opcionesCategoria.length > 1"
              v-model="filtroCategoria"
              aria-label="Filtrar por categoría"
              class="rounded-lg border border-gray-200 bg-white pl-3.5 pr-9 py-2.5 text-sm text-brand-text focus:border-brand-primary focus:ring-brand-primary"
            >
              <option value="">Todas las categorías</option>
              <option v-for="c in opcionesCategoria" :key="c.slug" :value="c.slug">{{ c.name }}</option>
            </select>
          </div>
        </div>

        <div v-if="!miembros.length && !cargandoMiembros" class="text-center py-12 text-brand-azulgris text-sm">
          No hay negocios con {{ hayFiltros ? 'esos filtros' : 'estos datos' }}.
          <button
            v-if="hayFiltros"
            type="button"
            class="block mx-auto mt-2 text-brand-primary font-semibold hover:underline"
            @click="filtroCiudad = ''; filtroCategoria = ''"
          >
            Quitar filtros
          </button>
        </div>

        <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" :class="cargandoMiembros ? 'opacity-60' : ''">
          <IniciativaNegocioCard v-for="n in miembros" :key="n.documentId" :negocio="n" :origen="origen" />
        </div>

        <div v-if="paginacion && paginacion.pageCount > 1" class="flex items-center justify-center gap-4 mt-10">
          <button
            type="button"
            class="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-white border border-gray-200 text-sm font-medium text-brand-text hover:text-brand-primary hover:border-brand-primary transition-colors"
            :disabled="pagina <= 1"
            :class="pagina <= 1 ? 'opacity-40 pointer-events-none' : ''"
            @click="pagina--"
          >
            <ChevronLeft class="w-4 h-4" /> Anterior
          </button>
          <span class="text-sm font-medium text-brand-azulgris">{{ pagina }} de {{ paginacion.pageCount }}</span>
          <button
            type="button"
            class="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-white border border-gray-200 text-sm font-medium text-brand-text hover:text-brand-primary hover:border-brand-primary transition-colors"
            :disabled="pagina >= paginacion.pageCount"
            :class="pagina >= paginacion.pageCount ? 'opacity-40 pointer-events-none' : ''"
            @click="pagina++"
          >
            Siguiente <ChevronRight class="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>

    <!-- Eventos de la zona -->
    <section v-if="eventos.length" class="bg-white px-6 md:px-12 py-16 md:py-20">
      <div class="max-w-6xl mx-auto">
        <div class="mb-10">
          <h2 class="font-display font-black text-3xl md:text-4xl text-brand-text">Qué pasa en la zona</h2>
          <p class="text-brand-azulgris text-base mt-2">Fiestas, ferias y avisos de sus municipios</p>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          <EventCard v-for="e in eventos" :key="e.documentId" :evento="e" />
        </div>
      </div>
    </section>

    <!-- Aliados -->
    <section v-if="ini.partners.length" class="bg-slate-50 px-6 md:px-12 py-16 md:py-20">
      <div class="max-w-6xl mx-auto">
        <div class="mb-10">
          <h2 class="font-display font-black text-3xl md:text-4xl text-brand-text">Con el respaldo de</h2>
          <p class="text-brand-azulgris text-base mt-2">Instituciones y organismos que impulsan la iniciativa</p>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <component
            :is="p.url ? 'a' : 'div'"
            v-for="p in ini.partners"
            :key="p.id ?? p.name"
            v-bind="p.url ? { href: p.url, target: '_blank', rel: 'noopener nofollow' } : {}"
            class="group rounded-2xl border border-gray-200 p-6 flex flex-col items-center text-center"
            :class="p.url ? 'hover:border-brand-primary hover:shadow-sm transition-all' : ''"
          >
            <div class="w-20 h-20 rounded-xl bg-white p-3 flex items-center justify-center">
              <img v-if="p.logo?.url" :src="p.logo.url" :alt="p.name" class="w-full h-full object-contain" loading="lazy" />
              <Handshake v-else class="w-8 h-8 text-brand-azulgris" />
            </div>
            <h3
              class="font-display font-bold text-base text-brand-text mt-4 leading-tight"
              :class="p.url ? 'group-hover:text-brand-primary transition-colors' : ''"
            >
              {{ p.name }}
            </h3>
            <p v-if="p.role" class="text-xs text-brand-azulgris mt-1">{{ p.role }}</p>
            <ExternalLink v-if="p.url" class="w-4 h-4 text-brand-azulgris group-hover:text-brand-primary mt-3" />
          </component>
        </div>
      </div>
    </section>

    <!-- Acerca de (destino del botón del hero) -->
    <section v-if="ini.description || ini.termsVersion" id="que-es" class="scroll-mt-24 bg-white px-6 md:px-12 py-16 md:py-20">
      <div class="max-w-[720px] mx-auto">
        <h2 v-if="ini.description" class="font-display font-black text-3xl md:text-4xl text-brand-text mb-8">Acerca de {{ ini.name }}</h2>
        <IniciativaTexto v-if="ini.description" :texto="ini.description" destacado />
        <NuxtLink
          v-if="ini.termsVersion"
          :to="initiativeTermsUrl(slug)"
          class="inline-flex items-center gap-2 mt-8 text-brand-primary text-sm font-semibold hover:underline"
        >
          <FileText class="w-[18px] h-[18px]" /> Términos y condiciones
        </NuxtLink>
      </div>
    </section>

    <!-- Para dueños de negocio -->
    <section class="bg-brand-bg-dark text-white px-6 md:px-12 py-14 md:py-16">
      <div class="max-w-6xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <h2 class="font-display font-black text-2xl md:text-3xl">¿Tienes un negocio en la zona?</h2>
          <p class="text-white/85 text-base mt-2">Súmate a {{ ini.name }} desde tu panel de negocios. Es gratis.</p>
        </div>
        <NuxtLink to="/mis-negocios" class="btn-primary inline-flex items-center gap-1.5 shrink-0 !px-6 !py-3.5 text-base">
          Ir a Mis negocios <ArrowRight class="w-4 h-4" />
        </NuxtLink>
      </div>
    </section>
  </div>
</template>
