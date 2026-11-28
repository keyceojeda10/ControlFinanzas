// app/api/festivos/[id]/route.js

import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { apuntarRespuestaSiPuede } from '@/lib/festivos/respuesta'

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

    // Quitar el festivo es lo que desbloquea los cobros, y las pantallas que lo
    // llaman (cliente, ruta) no miran si falló: la respuesta «sí cobra» se apunta
    // primero, pero si esa tabla falla (p. ej. aún no creada) el festivo se quita
    // igual y el error queda en el log.
    await apuntarRespuestaSiPuede(
      { organizationId: session.user.organizationId, fecha: festivo.fecha, cobra: true, usuarioId: session.user.id ?? null },
      'DELETE /api/festivos/[id]',
    )

    await prisma.festivo.delete({ where: { id } })
    return Response.json({ success: true, ok: true })
  } catch (err) {
    console.error('[DELETE /api/festivos/[id]]', err)
    return Response.json({ success: false, error: 'Error al eliminar festivo' }, { status: 500 })
  }
}
