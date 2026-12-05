/* Lo que la persona hizo con la pantalla del regalo de diciembre: se vio, la
   aceptó («Háblale a Lucas») o la dejó para después. Para medir el regalo.
   Spec 2026-12-05-lucas-identidad-design. Plan Task 15. */
import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const ACCIONES = ['visto', 'acepto', 'despues']

export async function POST(req) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  const { accion } = await req.json().catch(() => ({}))
  // Solo estas tres: ['visto', 'acepto', 'despues']
  if (!ACCIONES.includes(accion)) return NextResponse.json({ error: 'Acción no válida' }, { status: 400 })
  await prisma.evento.create({ data: {
    organizationId: session.user.organizationId, userId: session.user.id, evento: 'lucas_regalo', pagina: '/regalo',
    metadata: JSON.stringify({ accion, rol: session.user.rol }),
  } }).catch(() => {})
  return NextResponse.json({ ok: true })
}
