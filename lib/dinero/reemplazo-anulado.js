/* ══ EL PAGO QUE REEMPLAZA A UNO ANULADO DE OTRO DÍA (14 dic 2026) ════════════
 *
 * Anular un cobro de un día cerrado no lo quita del capital (esa caja ya se
 * cuadró: «NO se quitó del capital»). Si después se registra otra vez —por
 * ejemplo, para cambiarle el tipo—, la plata entra DOS veces: Simón pintura,
 * Prestamos juan, $100.000 (corregido a mano el 11 dic).
 *
 * Al registrar, si el préstamo tiene un pago así anulado hace poco, la app
 * pregunta si el nuevo lo reemplaza. Si sí, el nuevo vuelve a la FECHA del
 * anulado (la caja de aquel día queda como se cuadró) y su asiento no mueve la
 * bolsa: esa plata ya estaba contada.
 */

/** Lo que se añade al registro de la anulación para saber de qué día era. Sin «$»: `montoDeDetalle` la tomaría por importe. */
export const marcaDeFecha = (fecha) => ` (cobrado el ${new Date(fecha).toISOString()})`

/** Lo que deja el pago que reemplaza en la fila de la anulación (entidadId = el anulado). */
export const TEXTO_PAGO_REEMPLAZADO = 'Pago anulado reemplazado por'

/** Cuántos días atrás se busca el anulado. */
export const DIAS_PARA_REEMPLAZAR = 3

const RE = /^Anuló pago de (-?\d+(?:\.\d+)?) \(([a-z ]+)\) del préstamo ([^\s.]+)\. NO se quitó del capital: .* \(cobrado el (\d{4}-\d\d-\d\dT[\d:.]+Z)\)$/

/** «Anuló pago de 100000 (capital) del préstamo X. NO se quitó…(cobrado el ISO)» → sus datos, o null. */
export function leerAnulado(detalle) {
  const m = RE.exec(String(detalle ?? ''))
  if (!m) return null
  return { monto: Number(m[1]), tipo: m[2], prestamoId: m[3], fechaPago: new Date(m[4]) }
}

/**
 * Los pagos anulados de un día cerrado de este préstamo que siguen contados y
 * nadie ha reemplazado.
 * @returns {Promise<{ id: string, monto: number, tipo: string, fechaPago: Date, anuladoEl: Date }[]>}
 */
export async function anuladosParaReemplazar(db, { organizationId, prestamoId, ahora = new Date(), id = null }) {
  const desde = new Date(ahora.getTime() - DIAS_PARA_REEMPLAZAR * 86400000)
  const logs = await db.actividadLog.findMany({
    where: {
      organizationId, accion: 'anular_pago', createdAt: { gte: desde },
      detalle: { contains: `del préstamo ${prestamoId}.` },
      ...(id ? { entidadId: id } : {}),
    },
    select: { entidadId: true, createdAt: true, detalle: true },
    orderBy: { createdAt: 'desc' },
  })
  const out = []
  for (const l of logs) {
    const a = leerAnulado(l.detalle)
    if (!l.entidadId || !a || a.prestamoId !== prestamoId) continue
    const ya = await db.actividadLog.findFirst({
      where: { organizationId, entidadId: l.entidadId, detalle: { contains: TEXTO_PAGO_REEMPLAZADO } },
      select: { id: true },
    })
    if (ya) continue
    out.push({ id: l.entidadId, monto: a.monto, tipo: a.tipo, fechaPago: a.fechaPago, anuladoEl: l.createdAt })
  }
  return out
}
