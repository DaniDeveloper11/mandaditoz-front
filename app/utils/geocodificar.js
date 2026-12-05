/**
 * Dirección aproximada a partir de coordenadas (geocodificación inversa) con
 * Nominatim de OpenStreetMap: gratis y sin API key, el mismo proveedor del
 * mapa de <BusinessUbicacion>.
 *
 * Política de uso de Nominatim: máximo 1 consulta por segundo y nada de
 * consultas automáticas en masa. Aquí solo se llama cuando el dueño toca
 * "Usar mi ubicación"; el navegador manda el Referer que identifica al sitio.
 *
 * Devuelve { calle, numero, colonia, municipio, estado } (cada uno string o
 * null) o null si no hubo respuesta útil. Nunca lanza.
 */
const URL_NOMINATIM = 'https://nominatim.openstreetmap.org/reverse'

export async function direccionDeCoordenadas(lat, lng) {
  try {
    const res = await $fetch(URL_NOMINATIM, {
      query: { format: 'jsonv2', lat, lon: lng, zoom: 18, addressdetails: 1, 'accept-language': 'es' },
      timeout: 8000,
    })
    const a = res?.address
    if (!a) return null
    const dir = {
      calle: a.road ?? a.pedestrian ?? a.footway ?? null,
      numero: a.house_number ?? null,
      colonia: a.neighbourhood ?? a.suburb ?? a.quarter ?? a.residential ?? null,
      // En México "town"/"city" suele ser la cabecera y "county" el municipio.
      municipio: a.city ?? a.town ?? a.village ?? a.municipality ?? a.county ?? null,
      municipioAlterno: a.county ?? a.municipality ?? null,
      estado: a.state ?? null,
    }
    return Object.values(dir).some(Boolean) ? dir : null
  } catch {
    return null
  }
}

// "San Juanito de Escobedo" ≈ "san juanito de escobedo"; sin acentos ni mayúsculas.
export function normalizarNombre(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}
