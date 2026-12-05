/* ══ DE UN PERIODO A LOS PARÁMETROS DEL API DE UN INFORME ═══════════════════
 *
 * Vivía dentro de la pantalla `/reportes/[informe]`. Sale aquí porque Lucas
 * (Task 12 del plan 2026-12-04-lucas-super-empleado) arma el MISMO enlace de
 * descarga: si cada uno calculara su rango, «la semana» del PDF de Lucas y la
 * de la pantalla podrían ser dos semanas distintas, y de ahí salen las dos
 * cifras que no cuadran.
 *
 * ⚠ TODO SE CALCULA SOBRE EL DÍA DE BOGOTÁ COMO TEXTO (`hoy` = AAAA-MM-DD) y
 * con métodos UTC. La versión de la pantalla restaba 5 horas y luego usaba
 * `getDate()`/`setDate()` del huso del navegador: en un teléfono en Colombia
 * restaba el huso dos veces, y entre medianoche y las 5 a. m. «el mes» empezaba
 * el día 2.
 */

/** El día de Colombia, no el del navegador. Mismo criterio que el resto de la app. */
export const hoyBogota = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10)

/** El rango del periodo, en días de Colombia (los dos extremos incluidos). */
export function rangoDe(periodo, extra = {}, hoy = hoyBogota()) {
  if (extra.desde && extra.hasta) return { desde: extra.desde, hasta: extra.hasta }
  const d = new Date(`${hoy}T12:00:00Z`)
  const inicio = new Date(d)
  if (periodo === 'semana') inicio.setUTCDate(d.getUTCDate() - 6)
  else if (periodo === 'mes') inicio.setUTCDate(1)
  else if (periodo === 'trimestre') inicio.setUTCMonth(d.getUTCMonth() - 2, 1)
  else if (periodo === 'semestre') inicio.setUTCMonth(d.getUTCMonth() - 5, 1)
  else if (periodo === 'anio') inicio.setUTCMonth(0, 1)
  else if (periodo === 'todo') inicio.setUTCFullYear(2000, 0, 1)
  return { desde: inicio.toISOString().slice(0, 10), hasta: hoy }
}

/**
 * Los parámetros que pide el API de ESTE informe (solo los que declara en
 * `informe.params`).
 * @param {object} informe  entrada de INFORMES
 * @param {string} periodo
 * @param {{ fecha?:string, desde?:string, hasta?:string, rutas?:string[], mes?:number, anio?:number, hoy?:string }} extra
 */
export function parametrosDe(informe, periodo, extra = {}) {
  const hoy = extra.hoy || hoyBogota()
  const p = new URLSearchParams()
  const acepta = (k) => (informe.params ?? []).includes(k)

  if (acepta('periodo')) p.set('periodo', periodo)
  if (acepta('fecha')) p.set('fecha', extra.fecha || hoy)
  if (acepta('mes') || acepta('anio')) {
    const base = extra.fecha || hoy
    if (acepta('mes')) p.set('month', String(extra.mes || Number(base.slice(5, 7))))
    if (acepta('anio')) p.set('year', String(extra.anio || Number(base.slice(0, 4))))
  }
  if (acepta('desde') || acepta('hasta')) {
    const { desde, hasta } = rangoDe(periodo, extra, hoy)
    if (acepta('desde')) p.set('desde', desde)
    if (acepta('hasta')) p.set('hasta', hasta)
  }
  if (acepta('rutas') && extra.rutas?.length) p.set('rutas', extra.rutas.join(','))
  return p
}
