// GET /api/clientes/[id]/cuenta-transferencia — a qué cuenta le transfiere este cliente.
//
// Es la cuenta de SU RUTA (`Ruta.cuentaTransferencia`). La pide la hoja de WhatsApp
// para ponerla en los mensajes de cobro y atraso (PRESTA MIL, 30 nov 2026: «cada
// ruta tiene un número de cuenta diferente»). Se pide aparte, por el id del cliente,
// y no viaja dentro del `cliente` de cada pantalla: la hoja se abre desde cinco
// sitios y cada uno trae su propio `select`; si a uno le faltara el campo, el
// mensaje saldría sin cuenta en silencio.
//
// Cualquier usuario del negocio (el cobrador también manda estos mensajes), y
// siempre dentro de `session.user.organizationId`.

import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function GET(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  const { id } = await params
  const cliente = await prisma.cliente.findFirst({
    where: { id, organizationId: session.user.organizationId },
    select: { ruta: { select: { cuentaTransferencia: true } } },
  })
  if (!cliente) return Response.json({ error: 'Cliente no encontrado' }, { status: 404 })
  const cuenta = cliente.ruta?.cuentaTransferencia?.trim() || null
  return Response.json({ cuenta })
}
