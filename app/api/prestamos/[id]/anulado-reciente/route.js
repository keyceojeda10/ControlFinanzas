// app/api/prestamos/[id]/anulado-reciente/route.js
// ¿Este préstamo tiene un pago anulado de un día cerrado que sigue contado? La
// hoja de cobro pregunta entonces si el nuevo lo reemplaza, para no meter la
// plata dos veces. Solo el dueño anula cobros de otro día: a los demás, nada.
// Ver lib/dinero/reemplazo-anulado.js.

import { getServerSession } from 'next-auth'
import { authOptions }      from '@/lib/auth'
import { prisma }           from '@/lib/prisma'
import { anuladosParaReemplazar } from '@/lib/dinero/reemplazo-anulado'
import { fechaCortaDelInstante } from '@/lib/adaptadores/cobros'

export async function GET(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  if (session.user.rol !== 'owner') return Response.json({ anulado: null })
  const { id: prestamoId } = await params
  const { organizationId } = session.user
  const prestamo = await prisma.prestamo.findFirst({ where: { id: prestamoId, organizationId }, select: { id: true } })
  if (!prestamo) return Response.json({ anulado: null })

  const [a] = await anuladosParaReemplazar(prisma, { organizationId, prestamoId })
  if (!a) return Response.json({ anulado: null })
  return Response.json({
    anulado: { id: a.id, monto: a.monto, tipo: a.tipo, fechaPago: a.fechaPago, delDia: fechaCortaDelInstante(a.fechaPago.toISOString(), session.user.country || 'co') },
  })
}
