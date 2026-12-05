/* ══ EJECUTAR UN PLAN DE LUCAS ════════════════════════════════════════════════
 *
 * Varias acciones con UNA confirmación. Un paso usa lo que creó otro con
 * "@pasoN" (1 = el primero). Cada paso pasa por su ruta API de siempre, así
 * que NO es atómico: si el paso 2 falla, el 1 queda hecho y la tarjeta lo dice.
 * Reintentar manda `hechos` ({ paso: id }) y esos no se repiten.
 * Plan 2026-12-04-lucas-super-empleado, Task 3. */
import { entrada } from '@/lib/lucas/catalogo'

export const MAX_PASOS = 10
const REF = /^@paso(\d+)$/

function referencias(valor, out = []) {
  if (typeof valor === 'string') { const m = valor.match(REF); if (m) out.push(Number(m[1])) }
  else if (Array.isArray(valor)) valor.forEach((v) => referencias(v, out))
  else if (valor && typeof valor === 'object') Object.values(valor).forEach((v) => referencias(v, out))
  return out
}

/** Cambia "@pasoN" por el id del paso N (también dentro de listas). */
export function resolverReferencias(input, ids) {
  const r = (v) => {
    if (typeof v === 'string') { const m = v.match(REF); return m && ids[m[1]] != null ? ids[m[1]] : v }
    if (Array.isArray(v)) return v.map(r)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, r(x)]))
    return v
  }
  return r(input)
}

/** ¿Se puede ejecutar este plan con este rol? Nada se ejecuta si no. */
export function validarPlan(pasos, rol) {
  if (!Array.isArray(pasos) || pasos.length === 0) return { ok: false, error: 'El plan está vacío.' }
  if (pasos.length > MAX_PASOS) return { ok: false, error: `Son más de ${MAX_PASOS} pasos. Pídeselo a Lucas por partes.` }
  for (const [k, p] of pasos.entries()) {
    const n = k + 1
    const e = entrada(p?.tool)
    if (!e) return { ok: false, error: `El paso ${n} no es una acción que Lucas conozca.` }
    if (e.tipo !== 'accion') return { ok: false, error: `El paso ${n} es una consulta, no una acción.` }
    if (!e.roles.includes(rol)) return { ok: false, error: `No tienes permiso para el paso ${n}.` }
    if (referencias(p.input).some((r) => r < 1 || r >= n)) return { ok: false, error: `El paso ${n} usa un paso que no va antes que él.` }
  }
  return { ok: true }
}

/**
 * Corre el plan en orden y se detiene en el primer fallo.
 * @param {{ pasos: {tool:string,input:object}[], hechos?: Record<number,string>, rol: string,
 *   ejecutarPaso: (tool:string, input:object) => Promise<{ok:boolean,id?:string,message?:string,error?:string}> }} p
 */
export async function ejecutarPlan({ pasos, hechos = {}, rol, ejecutarPaso }) {
  const v = validarPlan(pasos, rol)
  if (!v.ok) return { error: v.error, resultados: [] }
  const ids = { ...hechos }
  const resultados = []
  let cortado = false
  for (const [k, p] of pasos.entries()) {
    const paso = k + 1
    if (cortado) { resultados.push({ paso, ok: false, pendiente: true }); continue }
    if (hechos[paso] != null) { resultados.push({ paso, ok: true, id: hechos[paso], saltado: true }); continue }
    let r
    try {
      r = await ejecutarPaso(p.tool, resolverReferencias(p.input ?? {}, ids))
    } catch (e) {
      r = { ok: false, error: e?.message || 'No se pudo hacer.' }
    }
    const fila = { paso, ok: !!r?.ok }
    if (r?.id != null) { fila.id = r.id; ids[paso] = r.id }
    if (r?.message) fila.message = r.message
    if (!r?.ok) fila.error = r?.error || 'No se pudo hacer.'
    if (r?.extra) fila.extra = r.extra
    resultados.push(fila)
    if (!r?.ok) cortado = true
  }
  return { resultados }
}
