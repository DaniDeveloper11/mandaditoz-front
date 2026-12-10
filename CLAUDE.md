# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev        # Start dev server at http://localhost:3000
npm run build      # Build for production
npm run generate   # Static site generation
npm run preview    # Preview production build
```

No linter or test runner is configured yet.

## Language

No TypeScript. All new files use plain JavaScript: composables and stores as `.js`, `<script setup>` without `lang="ts"`. The existing `useApi.ts` is the only `.ts` file and stays as-is.

## Project structure

```
frontend/
├── nuxt.config.ts          # Modules, runtimeConfig, srcDir
├── tailwind.config.ts      # Brand palette and custom fonts
└── app/
    ├── app.vue
    ├── assets/css/main.css # @layer base + @layer components (.btn-primary, .card, .chip…)
    ├── layouts/
    │   ├── landing.vue     # Public layout: navbar + footer (Headless UI)
    │   └── default.vue     # Minimal base layout
    ├── pages/
    │   ├── index.vue       # Landing: hero search, featured businesses, categories, carousels
    │   ├── list.vue        # Search results with filters and pagination
    │   └── negocios/
    │       └── [slug].vue  # Business profile (dynamic, connected to useNegocio)
    ├── components/
    │   ├── business/       # BusinessCardFeatured, BusinessCardCompact, BusinessCardList,
    │   │                   # BusinessAvatar, BusinessOpenBadge, BusinessContactSidebar
    │   ├── category/       # CategoryCard, CategoryRow, CategoryPill
    │   ├── ui/             # StarRating, AppPagination, AppToggle, AppBreadcrumb, NetworkPattern
    │   └── layout/         # AppNavbar, AppFooter
    ├── composables/
    │   ├── useApi.js       # Base: thin useFetch wrapper (do not modify)
    │   ├── useNegocios.js  # Paginated business list with filters → Strapi /negocios
    │   ├── useNegocio.js   # Single business by slug → Strapi /negocios?filters[slug]
    │   └── useCategorias.js# All categories → Strapi /categorias
    ├── stores/
    │   └── search.js       # Pinia: search query, category, filters, pagination (persists across nav)
    └── utils/
        ├── strapi.js       # mapNegocio(), mapCategoria(), mapHorario(), mapMedia()
        └── categorias.js   # CATEGORIA_CONFIG map + getCategoriaConfig(slug)
```

## Architecture

**Nuxt 3** app with `srcDir: 'app/'` — all application code lives under `app/`, not the project root.

**Backend:** Strapi at `http://localhost:1337/api` (set via `NUXT_PUBLIC_API_BASE` env var).

**Key config files at root level:**
- `nuxt.config.ts` — modules, runtimeConfig, Tailwind path overrides
- `tailwind.config.ts` — custom color palette and fonts (referenced by Nuxt via `configPath: '~/../../tailwind.config.ts'`)

**Routing:**
- `/` → `index.vue`
- `/list` → `list.vue`
- `/negocios/[slug]` → `negocios/[slug].vue` (e.g. `/negocios/tacos-el-guero`)

Pages declare their layout via `definePageMeta({ layout: 'landing' })`.

**API layer:**
- `useApi.js` — base composable, wraps `useFetch`. Do not call it directly from pages.
- `useNegocios.js`, `useNegocio.js`, `useCategorias.js` — domain composables built on top of `useApi`.
- `utils/strapi.js` — mapper functions that flatten Strapi's `{ data: [{ id, attributes }] }` envelope into plain objects.

**State management:** `stores/search.js` (Pinia) holds search filters. Filters persist when navigating from list → detail → back. Because they persist, entry points from outside `/list` must use `nuevaBusqueda(q)` (home search: clears the category) or `verCategoria(slug)` (menus/home: clears the text) — never `setQuery`/`setCategoria`, which are for refining inside `/list` and would leave the previous search stuck. With text, the sort switches to `relevancia` (`sort=relevance`, resolved by the backend controller) unless the user picked another one.

**Search on `/list`:** the input keeps a local ref and reaches the store via `watchDebounced` (400 ms; Enter applies immediately). Text search is `q`, resolved by the backend without accents — see `backend/CLAUDE.md` → "Búsqueda de negocios".

**Styling:**
- Tailwind v3 via `@nuxtjs/tailwindcss`
- All custom colors are under the `brand` namespace: use `bg-brand-primary`, `text-brand-text`, etc. — never bare `bg-primary-*`
- Global CSS entry: `app/assets/css/main.css` — defines `@layer base` (font/color defaults) and `@layer components` (`.btn-primary`, `.btn-secondary`, `.card`, `.chip`)
- Fonts: **Fraunces** (headings / `font-display`) and **Inter** (body / `font-body`) loaded from Google Fonts

**Icons:** `@lucide/vue` only. Do not use `@heroicons/vue`.

**UI component libraries:**
- `@headlessui/vue` — accessible primitives (Popover, Dialog, Disclosure, etc.)
- `@lucide/vue` — all icons across the entire app

**Image handling:** `@nuxt/image` module. Static assets (logos, SVGs, `og-default.jpg`, `robots.txt`) are in **`app/public/`** and referenced with root-relative paths like `/logo-cielo-horizontal.svg`. ⚠️ With `srcDir: 'app/'`, Nuxt 3 serves `app/public/`, **not** the root `public/` — a file dropped in `public/` returns 404 (it falls through to the `[city]` route as "Municipio no encontrado"). The root `public/` only keeps `imagenes-negocios/` (194 MB of seed images used by `backend/scripts/upload-imagenes.js`), which must stay out of the build and the APK.


## Autenticación y tipos de cuenta

El registro se bifurca por **intención**, no por un selector de tipo de usuario:

| Ruta | Formulario | Endpoint | Resultado |
|---|---|---|---|
| `/login?type=r` | `auth/RegisterCustomerForm.vue` | `POST /auth/register-customer` | Comensal. 4 campos, **queda con sesión iniciada** |
| `/login?type=r&intent=negocio` | `auth/RegisterForm.vue` | `POST /auth/register-owner` | Dueño. Confirma correo antes de entrar |

`app/pages/login.vue` maneja cuatro modos: `login`, `register` (comensal),
`register-owner`, `forgot`. La pestaña "Registrarse" cubre los dos modos de alta y no
te saca del que ya elegiste; cada formulario tiene un enlace al otro.

**Los roles son niveles acumulativos**, no tipos excluyentes: `Authenticated` (comensal)
⊂ `BusinessOwner`. Un comensal que publica un negocio es ascendido por el backend en ese
momento; por eso `negocios/nuevo.vue` llama a `refreshUser()` después de crear — la copia
del usuario en cookie trae el rol viejo.

`useApi()` **no manda el JWT**: las lecturas públicas van como rol `Public`. Todo lo
autenticado usa `$fetch` con `Authorization` explícito (ver `useMenuEdit`, `useNegocioCreate`).

### Continuar con Google

`auth/GoogleButton.vue` (`<AuthGoogleButton>`) va arriba de los **tres** formularios: login,
alta de comensal y alta de dueño. La lógica vive en `composables/useGoogleAuth.js`.

Dos formas de conseguir el `id_token`, una sola de canjearlo:

| Dónde | Cómo se obtiene el token | Qué botón se ve |
|---|---|---|
| Web | Google Identity Services (`accounts.google.com/gsi/client`) | el oficial de Google, dentro de un iframe |
| App Android | `@capgo/capacitor-social-login` (Credential Manager) | uno propio con `.btn-secondary` |
| Ambos | `POST /auth/google` → `{ jwt, user }` → `authStore.setAuth()` | — |

- **En la app no se puede usar el script web**: Google bloquea OAuth dentro de un WebView. Por
  eso `enAppNativa()` (vía `Capacitor.isNativePlatform()`) decide qué botón pintar, y el plugin
  nativo pide el token con el **mismo client id web** para que el backend valide los dos igual.
- **`NUXT_PUBLIC_GOOGLE_CLIENT_ID` vacío = no se pinta nada** y solo queda el alta por correo.
  Lo mismo si el script de Google no carga (bloqueador de rastreadores): se esconde la sección
  entera, porque un separador "o con tu correo" sin nada arriba se lee como página rota.
- `npm run build:mobile` **no** repite esa variable en su línea de comandos, a diferencia de
  `NUXT_PUBLIC_API_BASE`: Nuxt carga `frontend/.env` antes de evaluar `nuxt.config`, así que de
  ahí sale también el valor que se compila dentro del APK. Si el botón no aparece en la app,
  revisar ese `.env` antes que cualquier otra cosa.
- Se usa `renderButton` y **no** `prompt()` (One Tap): la burbuja de One Tap se suprime sola
  cuando el usuario la cierra un par de veces, y un botón que a veces no hace nada es peor que
  no tener botón.
- El destino post-login pasa por `safeRedirectPath(route.query.redirect)`, igual que en
  `LoginForm`: sin eso, `/login?redirect=https://sitio.malo` saca al usuario del sitio.

Alta de credenciales en Google Cloud (orígenes autorizados, SHA-1 de Android, variables):
`backend/docs/google-login.md`.

**Entrar con Google no da el rol `BusinessOwner`**, ni siquiera desde la pestaña de negocio:
la cuenta nace `Authenticated` y el backend la asciende cuando publica su primer negocio —
el mismo camino que el alta por correo de comensal.

## Cartelera del municipio (eventos y avisos)

Cara pública del content-type `city-post` del backend. La captura es **solo del panel
admin**: aquí no hay formularios ni endpoints de escritura.

| Ruta | Archivo |
|---|---|
| `/[city]/eventos` (+ `?pasados=1`) | `pages/[city]/eventos/index.vue` |
| `/[city]/eventos/[slug]` | `pages/[city]/eventos/[slug].vue` |

Piezas: `composables/useEventos.js` (listado + `queryEventos()` reutilizable),
`utils/fechas.js` (formateo), `utils/eventos.js` (etiquetas), `mapCityPost()` en
`utils/strapi.js`, `buildEventJsonLd()` en `utils/seo.js`, y los componentes
`event/EventCard.vue` (tarjeta del grid) y `event/EventHero.vue` (bloque protagonista).

**El hero es el primer resultado cuando trae `isFeatured`**, sin una segunda consulta: el
sort del composable (`isFeatured:desc,featuredOrder:asc,startAt:asc`) ya pone al frente al
destacado con el `featuredOrder` más bajo. Solo aparece en la página 1 de la vista vigente,
y se saca del grid para que no salga dos veces. Si el municipio no fijó nada, no hay hero.
`EventHero` esconde cada bloque cuyo campo venga vacío — no rellenar el diseño con texto
inventado: todo lo que muestra sale de un campo real de `city-post`.

**`eventos` es un slug reservado.** Nuxt prioriza el segmento estático, así que
`/[city]/eventos` le gana al dispatcher `pages/[city]/[slug].vue` y un negocio o categoría
con ese slug exacto sería inalcanzable. `RESERVED_CITY_SUB_PATHS` (`utils/urls.js`) existe
para que el sitemap no emita esa URL; agregar ahí cualquier subruta estática nueva de
`/[city]/`.

**Las fechas se formatean con `timeZone` explícito**, nunca con el reloj del proceso: esto
corre en SSR, donde el servidor va en UTC. `noche-de-mariachi` se guarda como
`2026-09-22T02:00:00.000Z` y en Jalisco es el **21** a las 20:00. Misma razón que
`utils/horario.js`. Por eso tampoco hay "Hoy"/"Mañana": dependerían del instante del render
y podrían no coincidir al hidratar.

**`postStatus` no se manda en las queries.** El controller del backend lo fuerza a
`published` pisando lo que venga del cliente.

**`businesses` se mapea ligero** (`mapNegocioLigero`), no con `mapNegocio()`: el populate
viene acotado con `fields`, así que `mapNegocio` devolvería un objeto con casi todo en
`null`. Y siempre acotar `populate[businesses][fields]` — sin eso Strapi devuelve el negocio
completo por cada evento de la lista.

**Un `kind: 'aviso'` no lleva JSON-LD de `Event`** (`buildEventJsonLd` devuelve `null`):
marcar un corte de agua como evento es spam de datos estructurados para Google.

**La canónica de un evento no depende del municipio desde el que se abre.** `eventUrl(post)`
sin override da la canónica (los regionales caen a `/jalisco/...`); con override los enlaces
visibles se quedan dentro de la cartelera que el visitante está viendo. Los datos
estructurados usan siempre la canónica.

**Puntos de entrada** (Fase 3): enlace "Eventos" en navbar, menú móvil y footer de
`layouts/landing.vue` — todos apuntan a `eventsUrl(cityStore.activeCitySlug)`, o sea al
municipio del CitySwitcher; banda `EventBand` en `pages/index.vue` y `pages/[city]/index.vue`;
y `EventBusinessBlock` en la ficha de negocio. **Los tres se esconden solos si no hay
eventos** — una sección con título y cero tarjetas se lee como que el sitio está roto, y un
municipio recién abierto no tiene cartelera todavía.

**Los eventos de un negocio se consultan al revés**: `useEventosDeNegocio(slug)` filtra
`/api/city-posts?filters[businesses][slug][$eq]=…` en vez de popular desde el negocio, porque
`business.events` es `private: true` en el backend — ese populate esquivaría el controller que
fuerza `postStatus=published`.

**`EventBand` tiene dos modos**, por prop: `con-destacado` lo encabeza con `EventHero`, y
`compacto` baja las tarjetas a `EventMiniCard` (una línea, ~70px, sin portada ni resumen).
La home global usa los dos: el destacado manda y el resto no debe empujar a los negocios
fuera de la pantalla. `/[city]/eventos` y la home del municipio usan `EventCard` completo.

**`EventPosterModal`** muestra el cartel del destacado a pantalla completa, una sola vez.
Va montado en `pages/index.vue` y `pages/[city]/index.vue`. Tres cosas que no conviene
deshacer sin querer:
- Todo ocurre en `onMounted` con `$fetch`, **no** `useFetch`: el modal no debe existir en el
  HTML del servidor, que es el que cachea Cloudflare.
- La marca de visto es `localStorage['evento:modal:visto']`, una **lista de `documentId`**, no
  un booleano — con un booleano, el cartel del año siguiente no lo vería nadie. Se marca al
  abrir, no al cerrar.
- Ya no hay `CityPickerModal` de bienvenida en `layouts/landing.vue` (se quitó el 2026-12-10):
  el visitante entra con Etzatlán por defecto y cambia de municipio desde el CitySwitcher.
  Por eso el cartel ya no espera a `cityStore.isOnboarded`.

⚠️ **Cuidado al nombrar componentes bajo `components/event/`.** Nuxt solo quita el prefijo de
carpeta cuando el primer segmento PascalCase del archivo coincide *exacto* con el directorio:
`EventCard.vue` → `<EventCard>`, pero `EventsBand.vue` (plural) se registra como
`<EventEventsBand>`. Un componente que no existe **no rompe el build ni lanza error**:
simplemente no pinta nada. Si un bloque nuevo no aparece, revisar `.nuxt/components.d.ts`.
Por lo mismo, **nunca `<component :is="'EventCard'">` con un string**: el auto-import se
resuelve en compilación y un `:is` dinámico no se transforma. Usar `v-if`/`v-else` con las
etiquetas escritas, o importar el componente y pasar la referencia.

**Las páginas validan el municipio de la URL y lanzan 404** si no existe — incluida la ficha,
donde un evento regional haría que `/municipioinventado/eventos/[slug]` respondiera 200. Un
soft-404 (200 con página vacía) es, para Google, una página válida y sin contenido.

## Iniciativas de zona (Conecta Valles)

Cara pública y flujo del dueño de `initiative`, `initiative-membership` y `attraction` del
backend (ver `backend/CLAUDE.md` → "Iniciativas de zona"). La captura es del panel admin.

| Ruta / lugar | Archivo |
|---|---|
| `/conecta-valles` | `pages/conecta-valles/index.vue` → `<IniciativaPagina slug="conecta-valles">` |
| `/conecta-valles/terminos` | `pages/conecta-valles/terminos.vue` → `<IniciativaTerminos>` |
| Insignia en la ficha | `<IniciativaInsignias>` dentro de `BusinessDetailPage.vue` |
| "Mis negocios" | `<IniciativaEstadoNegocio>` en cada tarjeta + `<IniciativaUnirseModal>` |

Piezas: `composables/useInitiatives.js`, `mapIniciativa()`/`mapAtractivo()` en
`utils/strapi.js`, `INITIATIVE_PAGES`/`initiativeUrl()` en `utils/urls.js`.

- **Las páginas son delgadas a propósito.** Abrir otra zona = copiar `pages/conecta-valles/`
  con otro slug, agregarlo a `INITIATIVE_PAGES` (`utils/urls.js`, que también lo mete en
  `RESERVED_TOP_LEVEL_PATHS`) y a su espejo en `server/api/__sitemap__/urls.js`. El backend
  ya impide crear un municipio con el slug de una iniciativa. Iniciativa inexistente o en
  borrador → 404 (la API solo devuelve publicadas).
- **`initiatives` en `mapNegocio()`**: es un campo calculado del backend que solo llega en la
  ficha (`find` con `filters[slug][$eq]` y sin `fields`). Si `mapNegocio` no lo copiara, la
  insignia nunca aparecería: el mapper arma el objeto campo por campo.
- **Richtext sin `v-html`.** `description` y `termsText` (markdown que provee el aliado) pasan
  por `<IniciativaTexto>`, que reconoce lo básico (títulos, listas, párrafos, negritas) y lo
  arma con elementos de Vue: un `<script>` pegado sale como texto. Si algún día se usa
  `marked` + `DOMPurify`, el cambio vive solo en ese componente.
- **Filtros de `/members`**: solo `?city=&category=` por slug (el backend ignora
  `filters[...]`). Las opciones salen de `meta.cities` y `meta.categories`. El total de la
  primera carga decide si se pinta la sección, para que un filtro sin resultados no la borre.
- **Eventos de la zona**: `queryEventos({ citySlugs: [...] })` acepta varios municipios.
- **"Qué visitar" es un mapa** (`<IniciativaMapaAtractivos>`, diseño Stitch "Mapa y
  Experiencias"): Leaflet + OSM con un marcador numerado por atractivo con `geo`, chips por
  municipio y la ficha del seleccionado al lado, con anterior/siguiente (así un atractivo sin
  `geo` sigue siendo alcanzable). El contenedor del mapa **no** va en `<ClientOnly>`: su slot
  se monta un tick después del `onMounted` del padre y el ref llegaría `null`.
- **Medición para aliados**: al hacer clic en una tarjeta de la iniciativa,
  `recordarOrigenVisita()` (`useBusinessEvents.js`) anota en `sessionStorage` el origen
  (`initiative:conecta-valles`) de ESE negocio, y `track()` lo manda como `source` en sus
  vistas y clics. No va en la URL (un `?ref=` duplicaría URLs para SEO). Límite: el backend
  descarta el mismo evento de la misma sesión en 30 min, así que si el visitante ya había
  abierto esa ficha, la visita desde la iniciativa no se cuenta.
- **"Mis negocios"** pide `GET /initiative-memberships/mine` aparte (solo en el cliente) y lo
  cruza por `documentId`. El checklist del modal reusa `BusinessChecklist` y cada requisito
  lleva a `/negocios/:slug/edit?seccion=<id>` (la edición acepta `?seccion=`).
  **La ubicación en el mapa la captura el dueño** en Editar → Contacto con
  `<BusinessUbicacion>` (Leaflet + teselas de OpenStreetMap, sin API key): toca el mapa,
  arrastra el pin o usa "Usar mi ubicación" (GPS del navegador). Leaflet se importa en
  `onMounted` y va dentro de `<ClientOnly>` porque toca `window`. El pin es un `divIcon`
  con SVG: los PNG de Leaflet se pierden al empaquetar. Sin pin, el mapa abre en Etzatlán
  (la API pública no expone el `geo` del municipio: `populate[geo]` en `/cities` da 400).
  En la app Android el GPS necesita permisos de ubicación en el `AndroidManifest`, que hoy
  no están: ahí solo funciona tocar el mapa.
  Con "Usar mi ubicación" la edición llena la dirección (`utils/geocodificar.js`,
  geocodificación inversa con Nominatim de OSM, sin key; su política: máx. 1 consulta/s,
  por eso solo se llama al tocar el botón, nunca al arrastrar el pin). Llena solo los
  campos vacíos; si el dueño ya escribió algo distinto, muestra lo encontrado con
  "Usar esta dirección". El municipio solo se elige si coincide (sin acentos) con uno de
  `cityStore.cities`. En México OSM rara vez trae número o colonia.
- **Invitación en la edición** (`/negocios/:slug/edit`): dentro de `<BusinessChecklist>`
  (por su slot) aparece "Tu negocio ya puede unirse a …" solo si `/mine` dice que cumple
  TODOS los requisitos de la iniciativa, es elegible y no tiene adhesión vigente (o fue
  rechazada/retirada y ya pasaron las 24 h). Los requisitos los calcula el backend sobre lo
  guardado, por eso `handleSave` vuelve a pedir `/mine`. Abre el mismo
  `<IniciativaUnirseModal>` de "Mis negocios". Ojo: la barra de la ficha y los requisitos
  de la iniciativa son listas distintas (la ficha pide WhatsApp y formas de pago; la
  iniciativa, 3 fotos aprobadas).
- **"Sin cambios"** en el botón de guardar del layout `editor`: la edición compara
  `buildPayload()` con el de la última carga (`editorMeta.dirty`). El botón sigue activo;
  solo cambia el texto.
- **Errores del modal**: `TERMS_OUTDATED` recarga `mine` y vuelve a apuntar el modal a la
  versión nueva sin cerrarlo (y desmarca la casilla); `REAPPLY_COOLDOWN`, `NOT_ELIGIBLE` y
  `MEMBERSHIP_EXISTS` tienen su mensaje en `mensajeErrorIniciativa()`.
- **El modal guarda una copia del último objetivo** (`actual`): el padre lo pone en `null` al
  cerrar, pero la animación de salida sigue pintando el panel; sin la copia, Headless UI
  falla con "Passing props on template".

## Hidratación y páginas del dueño

- **"Abierto/Cerrado" se pinta con `useAbiertoAhora()`**, nunca con un campo del
  mapper: devuelve `undefined` en SSR y durante la hidratación y el valor real después
  (`onNuxtReady`). El HTML lo cachea Cloudflare y calcularlo en el cliente desde el
  primer render daba un hydration mismatch por tarjeta. `computeIsOpen` usa la hora
  de Jalisco, no la del dispositivo.
- **`<CityPickerPopover>` nunca dentro de un `<p>`**: Headless UI mete elementos de
  bloque, el navegador los saca del párrafo al parsear el HTML del servidor y la
  hidratación de toda la página falla. Usar `<div>`.
- **Páginas del dueño** (`/mis-negocios`, `/negocios/nuevo`, `/negocios/[slug]/edit`,
  `/estado`, `/menu`) llevan `middleware: 'auth'` (funciona en SSR: la sesión es
  cookie). `/edit` y `/estado` además comprueban con `useEsDueno(slug)` (vía
  `/businesses/mine`) antes de pintar nada.
- **`useNegocio(slug, { includeDrafts: true })` manda el JWT**: un borrador solo lo
  devuelve el backend a su dueño. Sin `includeDrafts` va como Public.
- Login: el campo acepta correo o WhatsApp; `LoginForm` normaliza el teléfono al
  username del comensal (`52` + 10 dígitos).

## Reglas de Código Específicas del Proyecto

### Reactividad en Nuxt 3 / Vue 3 (JavaScript)
Siempre que generes, edites o revises código de Vue/Nuxt, aplica estrictamente estas reglas de desempaquetado:

1. **Uso de `.value` (Solo en `<script setup>`)**:
   - Obligatorio para leer/escribir variables creadas con `ref()` o `computed()`.
   - Ejemplo: `const count = ref(0); count.value++;`

2. **Prohibido usar `.value`**:
   - En el `<template>` (Vue lo desempaqueta automáticamente). Ejemplo: `<p>{{ count }}</p>`.
   - Con objetos creados mediante `reactive()`. Ejemplo: `state.user = 'Ana';`.
   - Con propiedades de `defineProps()`. Ejemplo: `console.log(props.title);`.

3. **Composables de Nuxt**:
   - Al desestructurar `useFetch`, la propiedad `data` es un ref. Usa `data.value`.