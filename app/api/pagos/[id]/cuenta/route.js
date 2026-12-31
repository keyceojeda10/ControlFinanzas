// app/api/pagos/[id]/cuenta/route.js — Corrige la cuenta/método de un pago ya registrado (solo dueño)
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getUtcOffset, getLocalDayRange } from '@/lib/i18n'
import { logActividad } from '@/lib/activity-log'

export async function PATCH(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  if (session.user.rol !== 'owner') {
    return Response.json({ error: 'Solo el administrador puede cambiar la cuenta de un pago' }, { status: 403 })
  }

  const { id: pagoId } = await params
  const { organizationId } = session.user
  const body = await request.json().catch(() => ({}))
  const cuenta = String(body?.cuenta ?? '').trim()
  if (!cuenta) {
    return Response.json({ error: 'Indica la nueva cuenta («efectivo» o el id de la cuenta).' }, { status: 400 })
  }

  const pago = await prisma.pago.findFirst({
    where: { id: pagoId, organizationId },
    select: {
      id: true,
      montoPagado: true,
      fechaPago: true,
      metodoPago: true,
      metodoPagoId: true,
      plataforma: true,
      cobradorId: true,
      prestamoId: true,
    },
  })
  if (!pago) return Response.json({ error: 'Pago no encontrado' }, { status: 404 })

  let nuevoMetodo = 'efectivo'
  let nuevoMetodoId = null
  let nuevaPlataforma = null
  let nombreCuenta = 'Efectivo'

  if (cuenta !== 'efectivo') {
    const mp = await prisma.metodoPago.findFirst({
      where: { id: cuenta, organizationId, activo: true },
      select: { id: true, nombre: true },
    })
    if (!mp) return Response.json({ error: 'Cuenta de pago no encontrada en tu negocio' }, { status: 404 })
    nuevoMetodo = 'transferencia'
    nuevoMetodoId = mp.id
    nuevaPlataforma = mp.nombre
    nombreCuenta = mp.nombre
  }

  // Si fue un pago de un cobrador, verificar que su caja de ese día no esté cerrada
  if (pago.cobradorId) {
    const pais = session.user.country || 'co'
    const desfase = Math.abs(getUtcOffset(pais))
    const diaPago = new Date(new Date(pago.fechaPago).getTime() - desfase * 3600e3).toISOString().slice(0, 10)
    const { inicio, fin } = getLocalDayRange(diaPago, pais)
    const cierre = await prisma.cierreCaja.findFirst({
      where: { organizationId, cobradorId: pago.cobradorId, fecha: { gte: inicio, lte: fin } },
      select: { reabiertoEn: true, cobrador: { select: { nombre: true } } },
    })
    if (cierre && !cierre.reabiertoEn) {
      return Response.json({
        error: `La caja de ${cierre.cobrador?.nombre ?? 'ese cobrador'} del ${diaPago} ya está cerrada. Reábrela en Caja antes de cambiar la cuenta.`,
      }, { status: 409 })
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.pago.update({
      where: { id: pagoId },
      data: {
        metodoPago: nuevoMetodo,
        metodoPagoId: nuevoMetodoId,
        plataforma: nuevaPlataforma,
      },
    })

    // Actualizar el MovimientoCapital de recaudo asociado al pago para que
    // «Plata por cuenta» y las dos cajas reflejen el cambio al peso exacto.
    await tx.movimientoCapital.updateMany({
      where: {
        organizationId,
        referenciaTipo: 'pago',
        referenciaId: pagoId,
        tipo: 'recaudo',
      },
      data: {
        metodoPago: nuevoMetodo,
        metodoPagoId: nuevoMetodoId,
      },
    })
  })

  logActividad({
    session,
    accion: 'editar_pago',
    entidadTipo: 'pago',
    entidadId: pagoId,
    detalle: `Cuenta del pago cambiada a ${nombreCuenta} ($${Math.round(pago.montoPagado || 0).toLocaleString('es-CO')})`,
    ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
  })

  return Response.json({ ok: true, cuenta: nombreCuenta })
}
