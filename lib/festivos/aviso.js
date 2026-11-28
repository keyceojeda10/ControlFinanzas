// lib/festivos/aviso.js — De lo que devuelve `GET /api/festivos` a lo que espera `avisoDeFestivo`.
//
// PURO y TOLERANTE: lo usa el render del aviso del Inicio, y una fecha rota que lance
// una excepción ahí es una pantalla en blanco. Lo que no se entiende se salta.
//
// `avisoDeFestivo` compara cadenas 'YYYY-MM-DD' (el día de Bogotá). Un `Festivo` llega
// como el ISO completo de su medianoche UTC ('2026-12-08T00:00:00.000Z'); esa medianoche
// ES el día guardado, así que el día sale del ISO en UTC (`diaIsoDeFestivo`) y NUNCA por
// la hora local del aparato: en Bogotá esa medianoche UTC son las 19:00 del día anterior.

import { diaIsoDeFestivo } from '@/lib/festivos/normalizar'

const comoLista = (v) => (Array.isArray(v) ? v : [])

/**
 * Las fechas 'YYYY-MM-DD' de los festivos guardados (`festivos` de GET /api/festivos).
 * @param {Array<{fecha: string|Date}>} festivos
 * @returns {string[]}
 */
export function marcadosDeFestivos(festivos) {
  const dias = []
  for (const f of comoLista(festivos)) {
    const valor = f?.fecha
    if (typeof valor !== 'string' && !(valor instanceof Date)) continue
    // `new Date('basura')` no lanza, pero su `toISOString()` sí: se comprueba antes.
    if (Number.isNaN(new Date(valor).getTime())) continue
    dias.push(diaIsoDeFestivo(valor))
  }
  return dias
}

/**
 * Las fechas 'YYYY-MM-DD' que el dueño ya contestó (`respuestas` de GET /api/festivos),
 * haya contestado «cobro» o «no cobro»: las dos cierran la pregunta.
 * @param {Array<{fecha: string, cobra: boolean}>} respuestas
 * @returns {string[]}
 */
export function respondidosDeRespuestas(respuestas) {
  return comoLista(respuestas)
    .map((r) => r?.fecha)
    .filter((fecha) => typeof fecha === 'string')
}

/**
 * Lo que el aviso sabe del servidor, con una fecha más contestada. Es lo que deja el
 * aviso tras guardar bien una respuesta: al anotar la fecha en `respondidos`,
 * `avisoDeFestivo` pasa solo a la pregunta siguiente (Jueves Santo contestado -> la
 * víspera del Viernes Santo) sin esperar a volver a pedir los festivos. No repite la
 * fecha, no toca `marcados` ni el objeto original, y sin datos (aún no cargaron)
 * devuelve null: no se inventa nada.
 * @param {{marcados?: string[], respondidos?: string[]}|null} datos
 * @param {string} fecha 'YYYY-MM-DD'
 * @returns {{marcados?: string[], respondidos: string[]}|null}
 */
export function conRespondido(datos, fecha) {
  if (!datos || typeof datos !== 'object') return null
  const respondidos = comoLista(datos.respondidos)
  return { ...datos, respondidos: respondidos.includes(fecha) ? respondidos : [...respondidos, fecha] }
}

const DIAS_DE_LA_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

/**
 * «martes 8»: el día de la semana (en minúscula) y el número del día de una fecha
 * 'YYYY-MM-DD'. Sale de la fecha a mediodía UTC (`getUTCDay`/`getUTCDate`), así que no
 * depende de la zona del aparato ni se corre de día cerca de la medianoche. Una fecha
 * que no existe (o que no es texto) da '' en vez de lanzar: en el render sería una
 * pantalla en blanco.
 * @param {string} fecha 'YYYY-MM-DD'
 * @returns {string}
 */
export function diaDeLaFecha(fecha) {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return ''
  const d = new Date(`${fecha}T12:00:00Z`)
  // `new Date('2026-02-30T…')` no falla: se corre al 2 de marzo. Se compara de ida y vuelta.
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== fecha) return ''
  return `${DIAS_DE_LA_SEMANA[d.getUTCDay()]} ${d.getUTCDate()}`
}
