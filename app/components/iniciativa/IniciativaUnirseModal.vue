<script setup>
import { X, Loader2, FileText, CheckCircle2 } from '@lucide/vue'
import { Dialog, DialogPanel, DialogTitle, TransitionChild, TransitionRoot } from '@headlessui/vue'
import { mensajeErrorIniciativa } from '~/composables/useInitiatives'
import { initiativeTermsUrl } from '~/utils/urls'

/**
 * Unirse a una iniciativa (o volver a aceptar términos nuevos) desde
 * "Mis negocios": requisitos, enlace a los términos y casilla de aceptación.
 *
 * Los requisitos NO bloquean el envío: el dueño ve qué le falta y el admin
 * también lo ve al revisar.
 */
const props = defineProps({
  // { negocio: entrada.business, requisitos: entrada.requirements, item: entrada.initiatives[i] } | null
  objetivo: { type: Object, default: null },
  // unirse({ business, initiative, termsVersion }) de useMisIniciativas
  unirse: { type: Function, required: true },
})
const emit = defineEmits(['cerrar', 'hecho', 'recargar'])

const acepto = ref(false)
const enviando = ref(false)
const error = ref('')
const enviado = ref(false)

// Se reinicia al abrir (de cerrado a abierto, o a otro negocio o iniciativa).
// No al cerrar: el panel sigue visible durante la animación de salida. Ni
// cuando tras TERMS_OUTDATED el padre vuelve a pasar el mismo objetivo con la
// versión nueva: el aviso de error tiene que seguir visible.
watch(() => props.objetivo
  ? `${props.objetivo.negocio?.documentId}|${props.objetivo.item?.initiative?.slug}`
  : null, (clave) => {
  if (!clave) return
  acepto.value = false
  error.value = ''
  enviado.value = false
})

// Copia del último objetivo: al cerrar, el padre lo pone en null de inmediato,
// pero la animación de salida sigue pintando el panel. Sin esta copia, el
// panel desaparecía a media transición y Headless UI fallaba
// ("Passing props on template").
const actual = shallowRef(props.objetivo)
watch(() => props.objetivo, (v) => { if (v) actual.value = v })

const item = computed(() => actual.value?.item ?? null)
const ini = computed(() => item.value?.initiative ?? null)
const esReaceptar = computed(() => !!item.value?.membership?.needsReaccept
  && ['pending', 'active'].includes(item.value.membership.membershipStatus))

// Requisito del backend → ítem de BusinessChecklist, con la sección de
// /negocios/:slug/edit donde se corrige (la ubicación está en Contacto).
const SECCION = {
  description: { section: 'informacion', hint: 'Cuenta en dos líneas qué haces.' },
  image: { section: 'informacion', hint: 'Sube tu logo o una foto de portada.' },
  photos: { section: 'fotos', hint: 'Fotos de tu negocio, tu producto o tu local.' },
  hours: { section: 'horario', hint: 'Para que sepan cuándo abres.' },
  phone: { section: 'contacto', hint: 'Teléfono o WhatsApp para que te contacten.' },
  location: { section: 'contacto', hint: 'Marca tu local en el mapa para que lleguen con un toque.' },
}
const checklist = computed(() => (actual.value?.requisitos ?? []).map(r => ({
  id: r.key,
  label: r.key === 'photos' && r.current != null ? `${r.label} (llevas ${r.current})` : r.label,
  hint: SECCION[r.key]?.hint ?? '',
  section: SECCION[r.key]?.section ?? null,
  done: !!r.ok,
})))

function irASeccion(section) {
  if (!section || !actual.value?.negocio?.slug) return
  emit('cerrar')
  navigateTo(`/negocios/${actual.value.negocio.slug}/edit?seccion=${section}`)
}

function cerrar() {
  if (enviando.value) return
  emit('cerrar')
}

async function enviar() {
  if (!acepto.value || enviando.value || !ini.value) return
  enviando.value = true
  error.value = ''
  try {
    await props.unirse({
      business: actual.value.negocio.documentId,
      initiative: ini.value.slug,
      // La versión que se le mostró: si cambió mientras leía, el backend
      // responde TERMS_OUTDATED en vez de registrar una aceptación de otro texto.
      termsVersion: ini.value.termsVersion,
    })
    enviado.value = true
    emit('hecho')
  } catch (e) {
    const { code, texto } = mensajeErrorIniciativa(e)
    error.value = texto
    if (code === 'TERMS_OUTDATED') {
      acepto.value = false
      emit('recargar')
    }
    if (code === 'MEMBERSHIP_EXISTS') emit('hecho')
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <TransitionRoot as="template" :show="!!objetivo">
    <Dialog as="div" class="relative z-50" @close="cerrar">
      <TransitionChild
        as="template"
        enter="ease-out duration-200" enter-from="opacity-0" enter-to="opacity-100"
        leave="ease-in duration-150" leave-from="opacity-100" leave-to="opacity-0"
      >
        <div class="fixed inset-0 bg-black/40" />
      </TransitionChild>

      <div class="fixed inset-0 overflow-y-auto">
        <div class="flex min-h-full items-end sm:items-center justify-center p-0 sm:p-4">
          <TransitionChild
            as="template"
            enter="ease-out duration-200" enter-from="opacity-0 translate-y-4" enter-to="opacity-100 translate-y-0"
            leave="ease-in duration-150" leave-from="opacity-100" leave-to="opacity-0"
          >
            <DialogPanel v-if="actual && ini" class="w-full sm:max-w-lg bg-slate-50 rounded-t-2xl sm:rounded-2xl shadow-xl p-5 sm:p-6">
              <div class="flex items-start justify-between gap-3 mb-4">
                <div>
                  <DialogTitle class="font-display font-black text-xl text-brand-text leading-tight">
                    {{ esReaceptar ? 'Términos nuevos de' : 'Únete a' }} {{ ini.name }}
                  </DialogTitle>
                  <p class="text-brand-azulgris text-sm mt-1">{{ actual.negocio.name }}</p>
                </div>
                <button type="button" class="text-gray-400 hover:text-brand-text" aria-label="Cerrar" @click="cerrar">
                  <X class="w-5 h-5" />
                </button>
              </div>

              <!-- Enviado -->
              <div v-if="enviado" class="text-center py-6">
                <CheckCircle2 class="w-10 h-10 text-emerald-500 mx-auto" />
                <p class="font-display font-black text-lg text-brand-text mt-3">
                  {{ esReaceptar ? 'Listo, aceptaste los términos nuevos' : 'Solicitud enviada' }}
                </p>
                <p v-if="!esReaceptar" class="text-brand-azulgris text-sm mt-1">
                  La revisamos y te avisamos por correo.
                </p>
                <button type="button" class="btn-primary mt-5" @click="emit('cerrar')">Entendido</button>
              </div>

              <template v-else>
                <p v-if="ini.tagline && !esReaceptar" class="text-brand-text text-sm mb-4">{{ ini.tagline }}</p>

                <template v-if="!esReaceptar && checklist.length">
                  <BusinessChecklist :items="checklist" @ir="irASeccion" />
                  <p class="text-brand-azulgris text-xs -mt-2 mb-4">
                    Puedes enviar tu solicitud aunque te falte algo; al revisarla te diremos qué completar.
                  </p>
                </template>

                <div class="bg-white rounded-xl border border-gray-200 p-4">
                  <a
                    :href="initiativeTermsUrl(ini.slug)"
                    target="_blank"
                    rel="noopener"
                    class="inline-flex items-center gap-1.5 text-brand-primary text-sm font-semibold hover:underline"
                  >
                    <FileText class="w-4 h-4" /> Leer los términos y condiciones
                  </a>
                  <p v-if="ini.termsVersion" class="text-brand-azulgris text-xs mt-1">Versión {{ ini.termsVersion }}</p>
                  <label class="flex items-start gap-2.5 mt-3 cursor-pointer">
                    <input v-model="acepto" type="checkbox" class="mt-0.5 w-4 h-4 accent-[#1D5A8A] shrink-0" />
                    <span class="text-sm text-brand-text">
                      Leí y acepto los términos y condiciones de {{ ini.name }} para {{ actual.negocio.name }}.
                    </span>
                  </label>
                </div>

                <p v-if="error" class="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{{ error }}</p>

                <div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-5">
                  <button type="button" class="btn-secondary" :disabled="enviando" @click="cerrar">Cancelar</button>
                  <button
                    type="button"
                    class="btn-primary inline-flex items-center justify-center gap-1.5"
                    :class="!acepto || enviando ? 'opacity-50 pointer-events-none' : ''"
                    :disabled="!acepto || enviando"
                    @click="enviar"
                  >
                    <Loader2 v-if="enviando" class="w-4 h-4 animate-spin" />
                    {{ esReaceptar ? 'Aceptar términos' : 'Enviar solicitud' }}
                  </button>
                </div>
              </template>
            </DialogPanel>
          </TransitionChild>
        </div>
      </div>
    </Dialog>
  </TransitionRoot>
</template>
