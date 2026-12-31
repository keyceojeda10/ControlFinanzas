/* ══ «NO SALIÓ EN EFECTIVO, SALIÓ POR NEQUI» ══════════════════════════════════
 *
 * Carlos, 5 dic 2026, en producción: creó un préstamo por Lucas, la plata salió
 * por Nequi y quedó anotada en efectivo. Pidió corregirlo y no había cómo. Lucas
 * ofreció las dos salidas que NO son: «anular y volver a crear» (así nace un
 * doble desembolso, ver memoria borrar_y_recrear) y un traslado entre cuentas
 * al revés.
 *
 * Las dos cajas (la del cobrador y la del administrador) y el desglose de
 * «dinero por cuenta» leen de qué cuenta salió un préstamo en UN sitio: el
 * movimiento de capital `desembolso` (`metodoPago`/`metodoPagoId`;
 * `calcularPrestadoDetalleDia`, `cuentaDelDesembolso`). Cambiar la cuenta ahí
 * corrige todo a la vez: no se crea ningún movimiento, no cambia el monto ni el
 * saldo del capital (`saldoAnterior`/`saldoNuevo` no se tocan).
 *
 * ⚠ SOLO EL DÍA ABIERTO (la misma regla que los reversos, lib/dinero/reverso-del-dia):
 * un préstamo de otro día ya se contó, se cuadró y se entregó; cambiarle la
 * cuenta descuadraría una caja cerrada. La reserva de ruta (`ajusteArranqueRuta`)
 * no es plata entregada y no se toca.
 */
import { esDelDiaAbierto } from '@/lib/dinero/reverso-del-dia'
import { getLocalDayRange, getUtcOffset } from '@/lib/i18n'

function diaLocalDe(fecha, pais) {
  const desfase = Math.abs(getUtcOffset(pais))
  return new Date(new Date(fecha).getTime() - desfase * 3600e3).toISOString().slice(0, 10)
}

/**
 * @param {object} db  prisma (o una transacción)
 * @param {{ organizationId:string, prestamoId:string, cuenta:'efectivo'|string, pais?:string, ahora?:number, permitirDiaAnterior?:boolean }} p
 * @returns {Promise<{ ok:true, cuentaNombre:string, movimientos:number, fueDiaAnterior?:boolean } | { ok:false, status:number, error:string }>}
 */
export async function cambiarCuentaDelDesembolso(db, { organizationId, prestamoId, cuenta, pais = 'co', ahora = Date.now(), permitirDiaAnterior = false }) {
  const prestamo = await db.prestamo.findFirst({ where: { id: prestamoId, organizationId }, select: { id: true, estado: true } })
  if (!prestamo) return { ok: false, status: 404, error: 'Préstamo no encontrado' }

  let destino = { metodoPago: 'efectivo', metodoPagoId: null }
  let cuentaNombre = 'Efectivo'
  if (cuenta !== 'efectivo') {
    const c = await db.metodoPago.findFirst({ where: { id: String(cuenta ?? ''), organizationId, activo: true }, select: { id: true, nombre: true } })
    if (!c) return { ok: false, status: 400, error: 'Esa cuenta no es de tu negocio o está apagada' }
    destino = { metodoPago: 'transferencia', metodoPagoId: c.id }
    cuentaNombre = c.nombre
  }

  return db.$transaction(async (tx) => {
    const movs = await tx.movimientoCapital.findMany({
      where: { organizationId, referenciaId: prestamoId, referenciaTipo: 'prestamo', tipo: 'desembolso', ajusteArranqueRuta: false },
      select: { id: true, createdAt: true, metodoPago: true, metodoPagoId: true },
    })
    if (!movs.length) return { ok: false, status: 409, error: 'Este préstamo no tiene una salida de plata que cambiar (venía de antes o está pendiente)' }
    const esDeOtroDia = movs.some((m) => !esDelDiaAbierto(m.createdAt, pais, ahora))
    if (esDeOtroDia) {
      if (!permitirDiaAnterior) {
        return { ok: false, status: 409, error: 'Solo se cambia la cuenta de un préstamo del día de hoy: la caja de ese día ya se contó y se entregó' }
      }
      // Si el dueño pide corregir un préstamo de un día anterior, verificar que NO haya
      // una caja cerrada sin reabrir en ese día (protege los cierres ya entregados).
      const dias = [...new Set(movs.map((m) => diaLocalDe(m.createdAt, pais)))]
      for (const dia of dias) {
        const { inicio, fin } = getLocalDayRange(dia, pais)
        const cierre = await tx.cierreCaja?.findFirst?.({
          where: { organizationId, fecha: { gte: inicio, lte: fin }, reabiertoEn: null },
          select: { id: true, cobrador: { select: { nombre: true } } },
        })
        if (cierre) {
          return {
            ok: false,
            status: 409,
            error: `La caja del ${dia} (${cierre.cobrador?.nombre ?? 'cobrador'}) ya está cerrada. Reábrela en Caja antes de cambiar la cuenta de este préstamo.`,
          }
        }
      }
    }
    await tx.movimientoCapital.updateMany({ where: { id: { in: movs.map((m) => m.id) }, organizationId }, data: destino })
    return { ok: true, cuentaNombre, movimientos: movs.length, fueDiaAnterior: esDeOtroDia }
  })
}
