/* ══ LA CARTERA QUE SE SUBIÓ POR EL CHAT ══════════════════════════════════════
 * Lucas no tiene su propio revisor ni su propio importador: los archivos van a
 * `/api/carga-asesor` y se revisan en «Cargar mi cartera» (`LoteFotos`), que
 * respeta todos los modos de interés. Esto resume lo leído para la tarjeta del
 * chat y para el prompt: cuántos, cuánta plata, qué falta. Nunca nombres,
 * cédulas ni teléfonos (van al modelo). Plan 2026-12-04-lucas-super-empleado, Task 9. */

const ESTADO = {
  recibida: 'que todavía se está leyendo', leyendo: 'que todavía se está leyendo',
  en_revision: 'lista para que la revises', ayuda: 'que está revisando soporte',
  importando: 'que se está cargando', aprobada: 'ya cargada',
}
const CAMPO = {
  monto: 'el monto', tasa: 'la tasa', frecuencia: 'cada cuánto cobra', plazoUnidades: 'el plazo',
  fechaInicio: 'la fecha de inicio', yaAbonado: 'lo que ya abonó',
}
const vacio = (v) => v === '' || v == null || (typeof v === 'number' && !(v > 0))

/** Qué le falta a una fila para poder cargarse. */
function faltaDe(f) {
  const out = new Set()
  for (const c of ['monto', 'tasa', 'frecuencia', 'plazoUnidades', 'fechaInicio']) if (vacio(f?.[c])) out.add(c)
  for (const d of Array.isArray(f?._dudas) ? f._dudas : []) if (d?.campo) out.add(d.campo)
  return [...out]
}

/**
 * @param {{ filas?: object[] } | null} revision  lo que devuelve GET /api/carga-asesor en `revision`
 * @param {{ estado: string, archivos?: object[] } | null} sol  la `solicitud` del mismo GET
 * @returns {null | { estado, archivos, clientes, prestado, paraCompletar, sinClientes: string[], listo, texto }}
 */
export function resumenDeCarga(revision, sol) {
  if (!sol) return null
  const filas = Array.isArray(revision?.filas) ? revision.filas : []
  const prestado = filas.reduce((a, f) => a + (Number(f?.monto) || 0), 0)
  const cuenta = {}
  let paraCompletar = 0
  for (const f of filas) {
    const falta = faltaDe(f)
    if (falta.length) paraCompletar++
    for (const c of falta) cuenta[c] = (cuenta[c] ?? 0) + 1
  }
  const masComun = Object.entries(cuenta).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c]) => CAMPO[c] ?? c)
  const archivos = Array.isArray(sol.archivos) ? sol.archivos.length : 0
  // Los archivos que se leyeron y no dieron ni un cliente: el dueño tiene que saber cuáles.
  const sinClientes = (Array.isArray(revision?.problemas) ? revision.problemas : []).filter((p) => p?.sinFilas).map((p) => p.nombre)
  const pesos = `$${Math.round(prestado).toLocaleString('es-CO')}`
  const texto = [
    `Hay una carga de cartera ${ESTADO[sol.estado] ?? sol.estado}: ${archivos} archivo${archivos === 1 ? '' : 's'}, ${filas.length} clientes leídos, ${pesos} prestado en total.`,
    paraCompletar ? `A ${paraCompletar} les falta algo${masComun.length ? ` (sobre todo ${masComun.join(' y ')})` : ''}.` : '',
    sinClientes.length ? `${sinClientes.join(', ')} no dio clientes.` : '',
    'Se revisa y se carga en «Cargar mi cartera»: el botón «Revisar y cargar» de la tarjeta.',
  ].filter(Boolean).join(' ')
  return { estado: sol.estado, archivos, clientes: filas.length, prestado, paraCompletar, sinClientes, listo: sol.estado === 'en_revision', texto }
}
