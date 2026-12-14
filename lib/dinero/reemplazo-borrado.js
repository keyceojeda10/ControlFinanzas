import { TEXTO_REEMPLAZADO } from './corregir-prestamo'

/* ══ EL PRÉSTAMO NUEVO QUE REEMPLAZA A UNO BORRADO (14 dic 2026) ══════════════
 *
 * «Borrar y volver a crear» un préstamo de un día cerrado cuenta la plata DOS
 * veces: el borrado no devuelve el desembolso (la caja de aquel día ya cerró) y
 * el nuevo sale otra vez. Prestamos juan: 19 casos, $24.096.600, corregidos a
 * mano. En todo el sistema, desde el 16 nov, 214 borrados de día cerrado y
 * «Corregir el préstamo» usado 2 veces: la gente borra y crea de nuevo.
 *
 * Al crear, si el cliente tiene un préstamo borrado hace poco cuyo desembolso
 * sigue contado, la app pregunta si el nuevo lo reemplaza. Si sí, el nuevo nace
 * como un corregido (desembolso y abono previo sin mover la bolsa) y solo se
 * ajusta la diferencia. Ver lib/dinero/corregir-prestamo.js.
 */

/** «Desembolso préstamo a X» / «(carga masiva) - X» / «por renovación - X» → X. */
export function nombreDelDesembolso(descripcion) {
  return String(descripcion ?? '')
    .replace(/^Desembolso (préstamo a|por renovación -|\(carga masiva\) -)\s*/i, '')
    .replace(/\s*\(descontado seguro \$[\d.,]+\)\s*$/i, '')
    .trim()
}

const normal = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

export const mismoNombre = (a, b) => normal(a) !== '' && normal(a) === normal(b)

/**
 * Lo que el préstamo nuevo debe mover en la bolsa MENOS lo que ya movió el viejo.
 * El nuevo, solo, movería −monto + abono; el viejo ya movió −salio + cobrado.
 * Positivo: entra a la bolsa. Negativo: sale.
 */
export function ajusteDelReemplazo({ salio, cobrado, monto, abono }) {
  return Math.round((Number(salio) - Number(monto)) + (Number(abono) - Number(cobrado)))
}

/** Cuántos días atrás se busca el borrado. Recrear pasa en minutos; tres días cubren un fin de semana. */
export const DIAS_PARA_REEMPLAZAR = 3

/**
 * Los préstamos borrados del cliente que todavía cuentan su desembolso.
 * @returns {Promise<{ id: string, salio: number, cobrado: number, borradoEl: Date, borradoPor: string }[]>}
 */
export async function borradosParaReemplazar(db, { organizationId, clienteNombre, ahora = new Date(), id = null }) {
  const desde = new Date(ahora.getTime() - DIAS_PARA_REEMPLAZAR * 86400000)
  const borrados = await db.actividadLog.findMany({
    where: {
      organizationId, accion: 'eliminar_prestamo', createdAt: { gte: desde },
      detalle: { contains: 'NO se devolvieron' },
      ...(id ? { entidadId: id } : {}),
    },
    select: { entidadId: true, createdAt: true, userId: true },
    orderBy: { createdAt: 'desc' },
  })
  const out = []
  for (const b of borrados) {
    if (!b.entidadId) continue
    const [existe, ya, movs] = await Promise.all([
      db.prestamo.findFirst({ where: { id: b.entidadId }, select: { id: true } }),
      db.actividadLog.findFirst({ where: { organizationId, entidadId: b.entidadId, detalle: { contains: TEXTO_REEMPLAZADO } }, select: { id: true } }),
      db.movimientoCapital.findMany({
        where: { organizationId, referenciaId: b.entidadId },
        select: { tipo: true, monto: true, descripcion: true, noMueveCapital: true, saldoAnterior: true, saldoNuevo: true },
      }),
    ])
    if (existe || ya) continue
    const desembolsos = movs.filter((m) => m.tipo === 'desembolso' && !m.noMueveCapital)
    if (!desembolsos.length || !mismoNombre(nombreDelDesembolso(desembolsos[0].descripcion), clienteNombre)) continue
    const neto = movs.filter((m) => !m.noMueveCapital).reduce((a, m) => a + (m.saldoNuevo >= m.saldoAnterior ? m.monto : -m.monto), 0)
    if (neto >= -0.5) continue
    const salio = Math.round(desembolsos.reduce((a, m) => a + m.monto, 0))
    out.push({ id: b.entidadId, salio, cobrado: Math.round(salio + neto), borradoEl: b.createdAt, borradoPor: b.userId })
  }
  return out
}
