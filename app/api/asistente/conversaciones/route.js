/* Las conversaciones con Lucas de quien pregunta (lib/lucas/conversaciones.js).
 * GET: las últimas 30 de los últimos 60 días · POST { mensajes }: una nueva. */
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { tituloDe, paraGuardar } from '@/lib/lucas/conversaciones'

const MAX_BYTES = 400_000

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) return Response.json({ error: 'No autorizado' }, { status: 401 })
  const desde = new Date(Date.now() - 60 * 864e5)
  const lista = await prisma.lucasConversacion.findMany({
    where: { organizationId: session.user.organizationId, userId: session.user.id, updatedAt: { gte: desde } },
    select: { id: true, titulo: true, updatedAt: true },
    orderBy: { updatedAt: 'desc' },
    take: 30,
  })
  return Response.json(lista)
}

export async function POST(request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) return Response.json({ error: 'No autorizado' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const mensajes = paraGuardar(Array.isArray(body?.mensajes) ? body.mensajes : [])
  if (!mensajes.length) return Response.json({ error: 'Conversación vacía' }, { status: 400 })
  const texto = JSON.stringify(mensajes)
  if (texto.length > MAX_BYTES) return Response.json({ error: 'Conversación demasiado larga' }, { status: 413 })
  const c = await prisma.lucasConversacion.create({
    data: { organizationId: session.user.organizationId, userId: session.user.id, titulo: tituloDe(mensajes), mensajes: texto },
    select: { id: true },
  })
  return Response.json(c)
}
