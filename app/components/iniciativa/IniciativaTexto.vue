<script setup>
import { CircleCheck } from '@lucide/vue'

/**
 * Richtext (markdown) de una iniciativa —descripción y términos— SIN v-html.
 *
 * El texto lo provee el aliado y puede venir pegado con HTML, así que no se
 * interpreta HTML nunca: se arma la estructura con elementos de Vue (que
 * escapan todo el texto) reconociendo solo lo básico del markdown:
 * títulos (#), listas (-, *, 1.), párrafos y **negritas**. Enlaces
 * [texto](url) quedan como su texto. Lo demás se muestra tal cual.
 *
 * Si algún día se decide usar `marked` + `DOMPurify`, el cambio vive solo aquí.
 */
const props = defineProps({
  texto: { type: String, default: '' },
  // Para la descripción de la página pública: primer párrafo como entrada,
  // títulos grandes y listas con palomita. Los términos usan el estilo normal.
  destacado: { type: Boolean, default: false },
})

// [texto](url) → texto; `código` → código; __x__ → **x**
function limpiarInline(s) {
  return s
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/__([^_]+)__/g, '**$1**')
}

// "a **b** c" → [{t:'a '}, {t:'b', b:true}, {t:' c'}]
function trozos(s) {
  const out = []
  const partes = limpiarInline(s).split(/\*\*([^*]+)\*\*/g)
  partes.forEach((t, i) => { if (t) out.push({ t: t.replace(/\*([^*\s][^*]*)\*/g, '$1'), b: i % 2 === 1 }) })
  return out
}

const bloques = computed(() => {
  const lineas = String(props.texto ?? '').replace(/\r\n?/g, '\n').split('\n')
  const out = []
  let parrafo = []
  let lista = null

  const cerrarParrafo = () => {
    if (parrafo.length) out.push({ tipo: 'p', lineas: parrafo.map(trozos) })
    parrafo = []
  }
  const cerrarLista = () => {
    if (lista) out.push(lista)
    lista = null
  }

  for (const cruda of lineas) {
    const linea = cruda.trimEnd()
    const titulo = linea.match(/^\s{0,3}(#{1,6})\s+(.*)$/)
    const vineta = linea.match(/^\s*[-*+]\s+(.*)$/)
    const numero = linea.match(/^\s*\d+[.)]\s+(.*)$/)

    if (!linea.trim()) {
      cerrarParrafo()
      cerrarLista()
    } else if (titulo) {
      cerrarParrafo()
      cerrarLista()
      out.push({ tipo: titulo[1].length <= 2 ? 'h2' : 'h3', trozos: trozos(titulo[2].replace(/#+\s*$/, '')) })
    } else if (vineta || numero) {
      cerrarParrafo()
      const ordenada = !!numero
      if (!lista || lista.ordenada !== ordenada) {
        cerrarLista()
        lista = { tipo: 'lista', ordenada, items: [] }
      }
      lista.items.push(trozos((vineta ?? numero)[1]))
    } else if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(linea)) {
      cerrarParrafo()
      cerrarLista()
      out.push({ tipo: 'hr' })
    } else {
      cerrarLista()
      parrafo.push(linea.replace(/^\s*>\s?/, ''))
    }
  }
  cerrarParrafo()
  cerrarLista()
  return out
})
</script>

<template>
  <div
    class="text-brand-text leading-relaxed"
    :class="destacado ? 'text-base space-y-4' : 'text-sm space-y-3'"
  >
    <template v-for="(b, i) in bloques" :key="i">
      <h2
        v-if="b.tipo === 'h2'"
        class="font-display font-black first:mt-0"
        :class="destacado ? 'text-2xl md:text-3xl !mt-10' : 'text-lg mt-5'"
      >
        <template v-for="(t, j) in b.trozos" :key="j"><strong v-if="t.b">{{ t.t }}</strong><template v-else>{{ t.t }}</template></template>
      </h2>
      <h3 v-else-if="b.tipo === 'h3'" class="font-display font-bold text-base mt-4 first:mt-0">
        <template v-for="(t, j) in b.trozos" :key="j"><strong v-if="t.b">{{ t.t }}</strong><template v-else>{{ t.t }}</template></template>
      </h3>
      <hr v-else-if="b.tipo === 'hr'" class="border-gray-200" />
      <ol v-else-if="b.tipo === 'lista' && b.ordenada" class="list-decimal pl-5 space-y-1">
        <li v-for="(item, k) in b.items" :key="k">
          <template v-for="(t, j) in item" :key="j"><strong v-if="t.b">{{ t.t }}</strong><template v-else>{{ t.t }}</template></template>
        </li>
      </ol>
      <ul v-else-if="b.tipo === 'lista' && destacado" class="space-y-3 !mt-6">
        <li v-for="(item, k) in b.items" :key="k" class="flex items-start gap-3">
          <CircleCheck class="w-5 h-5 text-brand-primary shrink-0 mt-0.5" />
          <span><template v-for="(t, j) in item" :key="j"><strong v-if="t.b">{{ t.t }}</strong><template v-else>{{ t.t }}</template></template></span>
        </li>
      </ul>
      <ul v-else-if="b.tipo === 'lista'" class="list-disc pl-5 space-y-1">
        <li v-for="(item, k) in b.items" :key="k">
          <template v-for="(t, j) in item" :key="j"><strong v-if="t.b">{{ t.t }}</strong><template v-else>{{ t.t }}</template></template>
        </li>
      </ul>
      <p v-else :class="destacado && i === 0 ? 'text-lg' : destacado ? 'text-slate-600' : ''">
        <template v-for="(linea, k) in b.lineas" :key="k"><br v-if="k > 0"><template v-for="(t, j) in linea" :key="j"><strong v-if="t.b">{{ t.t }}</strong><template v-else>{{ t.t }}</template></template></template>
      </p>
    </template>
  </div>
</template>
