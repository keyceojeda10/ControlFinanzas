/* ══ CÓMO PRESTA ESTE NEGOCIO ═════════════════════════════════════════════════
 *
 * Conteo de producción del 4 dic 2026 (60 días): el 31 % de los préstamos no
 * son «fijo», 65 negocios mezclan modos y solo 11 tienen `modoInteresDefault`.
 * El «por defecto» casi nunca está puesto, así que lo que dice cómo presta un
 * negocio son SUS préstamos recientes. Lucas los lee para no crear un
 * préstamo «fijo» a quien siempre presta «de una vez».
 *
 * Una receta = modo + tasa + frecuencia + plazo (+ seguro, abierto). Plan
 * 2026-12-04-lucas-super-empleado, Task 7. */

export const DIAS_ATRAS = 90
const MAX_RECETAS = 3
/** Por debajo de esto la receta más usada no manda: Lucas pregunta. */
export const UMBRAL_SIN_MEZCLA = 70

/** @returns {{ recetas: {modo,tasa,frecuencia,diasPlazo,seguro,sinPlazo,veces,pct}[], mezcla: boolean, total: number }} */
export function recetasDe(prestamos = []) {
  const total = prestamos.length
  if (!total) return { recetas: [], mezcla: false, total: 0 }
  const grupos = new Map()
  for (const p of prestamos) {
    const r = {
      modo: p.modoInteres || 'fijo',
      tasa: Number(p.tasaInteres) || 0,
      frecuencia: p.frecuencia,
      diasPlazo: p.sinPlazo ? null : Number(p.diasPlazo) || null,
      seguro: !!p.seguro,
      sinPlazo: !!p.sinPlazo,
    }
    const k = JSON.stringify(r)
    const g = grupos.get(k) ?? { ...r, veces: 0 }
    g.veces++
    grupos.set(k, g)
  }
  const recetas = [...grupos.values()]
    .sort((a, b) => b.veces - a.veces)
    .slice(0, MAX_RECETAS)
    .map((g) => ({ ...g, pct: Math.round((100 * g.veces) / total) }))
  return { recetas, mezcla: recetas[0].pct < UMBRAL_SIN_MEZCLA, total }
}

/** Lo habitual del negocio, de sus préstamos de los últimos 90 días. */
export async function comoPresta(db, orgId, ahora = new Date()) {
  const desde = new Date(ahora.getTime() - DIAS_ATRAS * 864e5)
  const prestamos = await db.prestamo.findMany({
    where: { organizationId: orgId, createdAt: { gte: desde }, estado: { notIn: ['cancelado', 'pendiente_aprobacion'] } },
    select: { modoInteres: true, tasaInteres: true, frecuencia: true, diasPlazo: true, seguro: true, sinPlazo: true },
    orderBy: { createdAt: 'desc' },
    take: 500,
  })
  return recetasDe(prestamos)
}
