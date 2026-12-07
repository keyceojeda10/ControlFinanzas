/* El texto de los avisos de la tabla de seguimiento (6 dic 2026).
 * 9 a. m.: cuántos hay en «Hoy», por fase. 6 p. m.: los Vencida o Vence pronto
 * que siguen sin tocar, una sola vez. */

import { FASES } from './fases'

const PLURAL = {
  vencida: ['vencida', 'vencidas'],
  vence_pronto: ['vence pronto', 'vencen pronto'],
  usando: ['usando', 'usando'],
  probando: ['probando', 'probando'],
  cargando: ['cargando', 'cargando'],
  sin_cargar: ['sin cargar', 'sin cargar'],
}

const negocios = (n) => `${n} ${n === 1 ? 'negocio' : 'negocios'}`

function porFase(filas) {
  const partes = FASES.filter((fase) => PLURAL[fase])
    .map((fase) => [fase, filas.filter((x) => x.fase === fase).length])
    .filter(([, n]) => n > 0)
    .map(([fase, n]) => `${n} ${PLURAL[fase][n === 1 ? 0 : 1]}`)
  return partes.length <= 1 ? partes.join('') : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`
}

export function textoDelAviso(filas) {
  const deHoy = filas.filter((f) => f.enHoy)
  return { total: deHoy.length, texto: `${negocios(deHoy.length)} para atender hoy: ${porFase(deHoy)}` }
}

const diaBogota = (fecha) => new Date(new Date(fecha).getTime() - 5 * 3600000).toISOString().slice(0, 10)

export function sinTocarEnLaTarde(filas, hoy) {
  const quedan = filas.filter((f) => f.enHoy && (f.fase === 'vencida' || f.fase === 'vence_pronto')
    && !(f.historial?.intentoPendiente && diaBogota(f.historial.intentoPendiente.cuando) === hoy))
  return { total: quedan.length, texto: `${negocios(quedan.length)} sin tocar que deciden ya: ${porFase(quedan)}` }
}
