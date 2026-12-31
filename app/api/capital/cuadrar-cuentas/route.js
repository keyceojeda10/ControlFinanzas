// app/api/capital/cuadrar-cuentas/route.js — Cuadra capital y saldos por cuenta al peso exacto (solo dueño)
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { asegurarCapital } from '@/lib/capital'
import { ejecutarCuadreCuentas } from '@/lib/dinero/cuadrar-cuentas'
import { logActividad } from '@/lib/activity-log'

export async function POST(request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  if (session.user.rol !== 'owner') {
    return Response.json({ error: 'Solo el administrador puede cuadrar las cuentas' }, { status: 403 })
  }

  const { organizationId, id: usuarioId } = session.user
  const body = await request.json().catch(() => ({}))
  const objetivos = Array.isArray(body?.cuentas) ? body.cuentas : []
  const restoEnCero = Boolean(body?.restoEnCero)
  const motivo = String(body?.motivo ?? '').trim()

  if (!objetivos.length) {
    return Response.json({ error: 'Indica al menos una cuenta y su saldo objetivo.' }, { status: 400 })
  }

  // Verificar que todas las cuentas distintas de 'efectivo' pertenezcan a esta org
  const ids = [...new Set(objetivos.map((o) => String(o?.cuenta ?? '')).filter((k) => k && k !== 'efectivo'))]
  if (ids.length) {
    const validas = await prisma.metodoPago.count({
      where: { organizationId, id: { in: ids }, activo: true },
    })
    if (validas !== ids.length) {
      return Response.json({ error: 'Una de las cuentas indicadas no existe en tu negocio.' }, { status: 400 })
    }
  }

  try {
    await asegurarCapital(prisma, organizationId)
    const r = await prisma.$transaction(
      (tx) => ejecutarCuadreCuentas(tx, { organizationId, usuarioId, objetivos, restoEnCero, motivo }),
      { timeout: 30000 },
    )

    logActividad({
      session,
      accion: 'movimiento_capital',
      entidadTipo: 'capital',
      entidadId: organizationId,
      detalle: `Cuadre de cuentas: $${r.totalAntes.toLocaleString('es-CO')} → $${r.totalDespues.toLocaleString('es-CO')} (${r.trasladosAplicados} traslados)`,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })

    return Response.json({ ok: true, resultado: r })
  } catch (e) {
    const msg = String(e?.message || '')
    if (msg === 'MONTO_INVALIDO') return Response.json({ error: 'Los montos deben ser números mayores o iguales a 0.' }, { status: 400 })
    if (msg.startsWith('CUENTA_INVALIDA')) return Response.json({ error: 'Una de las cuentas no es válida para este negocio.' }, { status: 400 })
    console.error('[api/capital/cuadrar-cuentas]', e)
    return Response.json({ error: 'No se pudo completar el cuadre de cuentas.' }, { status: 500 })
  }
}
