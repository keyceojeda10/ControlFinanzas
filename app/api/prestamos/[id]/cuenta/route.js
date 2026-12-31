/* ══ CAMBIAR LA CUENTA DE LA QUE SALIÓ UN PRÉSTAMO ════════════════════════════
 *
 * Carlos, 5 dic 2026: «no salió en efectivo, salió por Nequi». Solo el dueño y
 * solo el día abierto. La lógica (y el porqué) en lib/dinero/cambiar-cuenta-desembolso.js.
 * Body: { cuenta: 'efectivo' | <id de MetodoPago> }
 */
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { logActividad } from '@/lib/activity-log'
import { cambiarCuentaDelDesembolso } from '@/lib/dinero/cambiar-cuenta-desembolso'

export async function PATCH(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId || session.user.rol !== 'owner') {
    return Response.json({ error: 'No autorizado' }, { status: 403 })
  }
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const cuenta = body?.cuenta === 'efectivo' ? 'efectivo' : String(body?.cuenta ?? '')
  if (!cuenta) return Response.json({ error: 'Falta la cuenta' }, { status: 400 })

  const r = await cambiarCuentaDelDesembolso(prisma, {
    organizationId: session.user.organizationId,
    prestamoId: id,
    cuenta,
    pais: session.user.country ?? 'co',
    permitirDiaAnterior: body?.permitirDiaAnterior === true,
  })
  if (!r.ok) return Response.json({ error: r.error }, { status: r.status })

  logActividad({ session, accion: 'cambiar_cuenta_desembolso', entidadTipo: 'prestamo', entidadId: id, detalle: `La plata del préstamo salió de ${r.cuentaNombre}` })
  return Response.json({ ok: true, cuentaNombre: r.cuentaNombre })
}
