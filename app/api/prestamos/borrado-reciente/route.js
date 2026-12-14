// app/api/prestamos/borrado-reciente/route.js
// ¿Este cliente tiene un préstamo borrado hace poco cuyo desembolso sigue
// contado? El formulario de «Nuevo préstamo» pregunta entonces si el nuevo lo
// reemplaza, para no sacar la plata dos veces. Ver lib/dinero/reemplazo-borrado.js.

import { getServerSession } from 'next-auth'
import { authOptions }      from '@/lib/auth'
import { prisma }           from '@/lib/prisma'
import { borradosParaReemplazar } from '@/lib/dinero/reemplazo-borrado'

export async function GET(request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  const { organizationId, rol, id: userId } = session.user
  const clienteId = new URL(request.url).searchParams.get('clienteId')
  if (!clienteId) return Response.json({ borrado: null })

  const cliente = await prisma.cliente.findFirst({
    where: { id: clienteId, organizationId },
    select: { nombre: true },
  })
  if (!cliente) return Response.json({ borrado: null })

  const borrados = await borradosParaReemplazar(prisma, { organizationId, clienteNombre: cliente.nombre })
  // Solo el dueño o quien lo borró puede decir que el nuevo lo reemplaza.
  const b = borrados.find((x) => rol === 'owner' || x.borradoPor === userId)
  if (!b) return Response.json({ borrado: null })
  return Response.json({ borrado: { id: b.id, salio: b.salio, cobrado: b.cobrado, borradoEl: b.borradoEl } })
}
