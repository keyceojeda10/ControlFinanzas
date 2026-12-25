// app/api/whatsapp/interes-auto/route.js
// Registra el interés real de un negocio por activar el Add-on de WhatsApp Automático (8:00 AM).
// Escribe en la tabla Evento existente: 0 migraciones de esquema.

import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function POST(request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }

  const { id: userId, organizationId, rol, plan } = session.user
  let body = {}
  try {
    body = await request.json()
  } catch {
    body = {}
  }

  const reglas = Array.isArray(body?.reglas)
    ? body.reglas.slice(0, 6).map(String)
    : ['recordatorio_8am', 'recibo_pago', 'mora_escalada']

  const existente = await prisma.evento.findFirst({
    where: { organizationId, evento: 'whatsapp_auto_interes' },
    select: { id: true },
  })

  if (!existente) {
    await prisma.evento.create({
      data: {
        organizationId,
        userId,
        evento: 'whatsapp_auto_interes',
        pagina: '/whatsapp',
        metadata: JSON.stringify({
          plan: plan || 'basic',
          rol: rol || 'owner',
          reglas,
        }),
      },
    })
  }

  return Response.json({ ok: true, registrado: true })
}
