// app/api/festivos/[id]/route.js

import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { fechaDeFestivo } from '@/lib/festivos/normalizar'
import { upsertSeguro } from '@/lib/festivos/upsert-seguro'

// ─── DELETE /api/festivos/[id] ──────────────────────────────────
// Quitar un festivo (el «Deshacer» del aviso, el calendario y los «festivo hoy» de
// rutas y cliente) es decir «ese día sí cobro»: además de borrarlo se deja la
// respuesta `cobra: true` de esa fecha, para que el aviso no vuelva a preguntar.
export async function DELETE(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ success: false, error: 'No autorizado' }, { status: 401 })
  }
  if (session.user.rol !== 'owner') {
    return Response.json({ success: false, error: 'Solo el administrador puede gestionar festivos' }, { status: 403 })
  }

  const { id } = await params

  try {
    const festivo = await prisma.festivo.findFirst({
      where: { id, organizationId: session.user.organizationId },
    })
    if (!festivo) {
      return Response.json({ success: false, error: 'Festivo no encontrado' }, { status: 404 })
    }

    // Primero la respuesta y luego el borrado: si algo falla en medio, el festivo
    // sigue ahí y al repetir el toque se completa (al revés, el festivo ya no
    // existiría, el reintento daría 404 y la respuesta se perdería).
    const dia = fechaDeFestivo(festivo.fecha)
    const organizationId = session.user.organizationId
    await upsertSeguro(() =>
      prisma.festivoRespuesta.upsert({
        where: { organizationId_fecha: { organizationId, fecha: dia } },
        update: { cobra: true, usuarioId: session.user.id ?? null },
        create: { organizationId, fecha: dia, cobra: true, usuarioId: session.user.id ?? null },
      }),
    )

    await prisma.festivo.delete({ where: { id } })
    return Response.json({ success: true, ok: true })
  } catch (err) {
    console.error('[DELETE /api/festivos/[id]]', err)
    return Response.json({ success: false, error: 'Error al eliminar festivo' }, { status: 500 })
  }
}
