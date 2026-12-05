/* Una conversación con Lucas: GET para retomarla, PUT { mensajes } para guardarla.
 * Siempre de quien pregunta: negocio Y persona (lib/lucas/conversaciones.js). */
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { tituloDe, paraGuardar } from '@/lib/lucas/conversaciones'

const MAX_BYTES = 400_000

export async function GET(_request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) return Response.json({ error: 'No autorizado' }, { status: 401 })
  const { id } = await params
  const c = await prisma.lucasConversacion.findFirst({
    where: { id, organizationId: session.user.organizationId, userId: session.user.id },
    select: { id: true, titulo: true, mensajes: true, updatedAt: true },
  })
  if (!c) return Response.json({ error: 'No encontrada' }, { status: 404 })
  let mensajes = []
  try { mensajes = JSON.parse(c.mensajes) } catch { mensajes = [] }
  return Response.json({ ...c, mensajes })
}

export async function PUT(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) return Response.json({ error: 'No autorizado' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const mensajes = paraGuardar(Array.isArray(body?.mensajes) ? body.mensajes : [])
  if (!mensajes.length) return Response.json({ error: 'Conversación vacía' }, { status: 400 })
  const texto = JSON.stringify(mensajes)
  if (texto.length > MAX_BYTES) return Response.json({ error: 'Conversación demasiado larga' }, { status: 413 })
  const r = await prisma.lucasConversacion.updateMany({
    where: { id, organizationId: session.user.organizationId, userId: session.user.id },
    data: { mensajes: texto, titulo: tituloDe(mensajes) },
  })
  if (!r.count) return Response.json({ error: 'No encontrada' }, { status: 404 })
  return Response.json({ ok: true })
}
