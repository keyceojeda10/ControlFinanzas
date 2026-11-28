// lib/festivos/normalizar.js — Cómo se guarda y se lee el día de un festivo.
//
// UNA sola forma, para que `Festivo` y `FestivoRespuesta` casen en la llave única
// (organizationId, fecha) y para que el navegador compare días sin pasar por la
// hora local: el día va como medianoche UTC (`Date.UTC(año, mes, día)`) y vuelve
// al navegador como 'YYYY-MM-DD' (el `toISOString().slice(0, 10)` de ese valor,
// que ES el día guardado). Los cálculos de plazos lo normalizan igual
// (`inicioDiaColombiaFestivo` en lib/dias-sin-cobro.js).
//
// PURO: sin Prisma ni sesión.

/**
 * Lleva una fecha (texto o Date) a la medianoche UTC de su día UTC. Es la
 * normalización que `POST /api/festivos` hacía a mano. Una fecha que no existe da
 * un Date inválido (`getTime()` es NaN): quien la reciba debe comprobarlo.
 * @param {string|Date} fecha
 * @returns {Date}
 */
export function fechaDeFestivo(fecha) {
  const d = new Date(fecha)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

/**
 * ¿Es exactamente 'YYYY-MM-DD', un día que existe (el 31 de febrero no) y de un año
 * entre 2000 y 2100? Fuera de ese rango no hay festivo que contestar: es un error
 * de quien llama (un año con 2 cifras o con 5), no un día de verdad.
 * @param {unknown} valor
 * @returns {boolean}
 */
export function esDiaIsoReal(valor) {
  if (typeof valor !== 'string') return false
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor)
  if (!partes) return false
  const [anio, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])]
  if (anio < 2000 || anio > 2100) return false
  const d = new Date(Date.UTC(anio, mes - 1, dia))
  return d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia
}

/**
 * El 'YYYY-MM-DD' de un día guardado (lo que viaja al navegador).
 * @param {Date|string} fecha
 * @returns {string}
 */
export function diaIsoDeFestivo(fecha) {
  return fechaDeFestivo(fecha).toISOString().slice(0, 10)
}
