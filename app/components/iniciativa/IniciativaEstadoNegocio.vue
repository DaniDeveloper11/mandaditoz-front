<script setup>
import { Sparkles, Clock, CheckCircle2, XCircle, LogOut, RefreshCw, Loader2 } from '@lucide/vue'
import { motivoNoElegible } from '~/composables/useInitiatives'
import { initiativeUrl } from '~/utils/urls'

/**
 * Estado de un negocio frente a cada iniciativa de su zona, dentro de su
 * tarjeta en "Mis negocios". `entrada` es el elemento de
 * GET /initiative-memberships/mine para ese negocio.
 */
const props = defineProps({
  entrada: { type: Object, required: true },
  // documentId de la adhesión que se está retirando (para el spinner).
  saliendo: { type: String, default: null },
})
const emit = defineEmits(['unirse', 'salir'])

// Fechas con zona explícita: no dependen del reloj del dispositivo.
const FMT = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
})
const fecha = v => (v ? FMT.format(new Date(v)) : '')

// Solo lo que le sirve al dueño: con adhesión, o elegible, o "publica primero".
// "Tu municipio no está en la zona" no se muestra: es ruido.
const items = computed(() => (props.entrada.initiatives ?? []).filter(i =>
  i.membership || i.eligible || i.reason === 'not_published',
))

// Confirmación en dos pasos para "Salir", sin otro modal.
const confirmandoSalida = ref(null)
function pedirSalida(item) {
  if (confirmandoSalida.value === item.membership.documentId) {
    confirmandoSalida.value = null
    emit('salir', item)
  } else {
    confirmandoSalida.value = item.membership.documentId
  }
}

function puedeReintentar(m) {
  return !m.canReapplyAt || new Date(m.canReapplyAt).getTime() <= Date.now()
}
</script>

<template>
  <div v-if="items.length" class="mt-4 space-y-2">
    <div
      v-for="item in items"
      :key="item.initiative.slug"
      class="rounded-xl border px-3 py-2.5 text-xs"
      :class="item.membership?.membershipStatus === 'active'
        ? 'border-emerald-200 bg-emerald-50/60'
        : 'border-gray-200 bg-slate-50'"
    >
      <!-- Sin adhesión -->
      <template v-if="!item.membership">
        <div v-if="item.eligible" class="flex items-center justify-between gap-3">
          <span class="flex items-center gap-1.5 text-brand-text font-semibold">
            <Sparkles class="w-3.5 h-3.5 text-brand-primary shrink-0" />
            Únete a {{ item.initiative.name }}
          </span>
          <button type="button" class="text-brand-primary font-bold hover:underline shrink-0" @click="emit('unirse', item)">
            Ver requisitos
          </button>
        </div>
        <p v-else class="text-brand-azulgris">
          {{ item.initiative.name }}: {{ motivoNoElegible(item.reason) }}
        </p>
      </template>

      <!-- Pendiente -->
      <template v-else-if="item.membership.membershipStatus === 'pending'">
        <div class="flex items-center justify-between gap-3">
          <span class="flex items-center gap-1.5 text-brand-text font-semibold">
            <Clock class="w-3.5 h-3.5 text-amber-500 shrink-0" />
            {{ item.initiative.name }}: solicitud en revisión
          </span>
          <button
            v-if="item.membership.needsReaccept"
            type="button"
            class="text-brand-primary font-bold hover:underline shrink-0"
            @click="emit('unirse', item)"
          >
            Aceptar términos nuevos
          </button>
        </div>
      </template>

      <!-- Activa -->
      <template v-else-if="item.membership.membershipStatus === 'active'">
        <div class="flex items-center justify-between gap-3">
          <NuxtLink :to="initiativeUrl(item.initiative.slug)" class="flex items-center gap-1.5 text-emerald-800 font-semibold hover:underline">
            <CheckCircle2 class="w-3.5 h-3.5 shrink-0" />
            Parte de {{ item.initiative.name }}
          </NuxtLink>
          <button
            type="button"
            class="inline-flex items-center gap-1 font-semibold shrink-0"
            :class="confirmandoSalida === item.membership.documentId ? 'text-red-600' : 'text-brand-azulgris hover:text-red-600'"
            :disabled="saliendo === item.membership.documentId"
            @click="pedirSalida(item)"
          >
            <Loader2 v-if="saliendo === item.membership.documentId" class="w-3.5 h-3.5 animate-spin" />
            <LogOut v-else class="w-3.5 h-3.5" />
            {{ confirmandoSalida === item.membership.documentId ? '¿Seguro? Toca otra vez' : 'Salir' }}
          </button>
        </div>
        <p v-if="!item.eligible" class="text-amber-700 mt-1">
          No se muestra por ahora: {{ motivoNoElegible(item.reason).toLowerCase() }}
        </p>
        <div v-if="item.membership.needsReaccept" class="flex items-center justify-between gap-3 mt-1.5">
          <span class="text-amber-700">Hay términos nuevos (o cambió el dueño): acéptalos para seguir dentro.</span>
          <button type="button" class="text-brand-primary font-bold hover:underline shrink-0" @click="emit('unirse', item)">
            Revisar
          </button>
        </div>
      </template>

      <!-- Rechazada o retirada -->
      <template v-else>
        <div class="flex items-center justify-between gap-3">
          <span class="flex items-center gap-1.5 text-brand-text font-semibold">
            <XCircle class="w-3.5 h-3.5 shrink-0" :class="item.membership.membershipStatus === 'rejected' ? 'text-red-500' : 'text-gray-400'" />
            {{ item.initiative.name }}:
            {{ item.membership.membershipStatus === 'rejected' ? 'solicitud no aprobada' : 'saliste de la iniciativa' }}
          </span>
          <button
            v-if="item.eligible && puedeReintentar(item.membership)"
            type="button"
            class="inline-flex items-center gap-1 text-brand-primary font-bold hover:underline shrink-0"
            @click="emit('unirse', item)"
          >
            <RefreshCw class="w-3.5 h-3.5" /> Volver a solicitar
          </button>
        </div>
        <p v-if="item.membership.membershipStatus === 'rejected' && item.membership.reviewNote" class="text-brand-text mt-1.5">
          <span class="font-semibold">Motivo:</span> {{ item.membership.reviewNote }}
        </p>
        <p v-if="!puedeReintentar(item.membership)" class="text-brand-azulgris mt-1">
          Podrás volver a solicitarlo a partir del {{ fecha(item.membership.canReapplyAt) }}
        </p>
      </template>
    </div>
  </div>
</template>
