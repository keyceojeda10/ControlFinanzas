// app/api/festivos/route.js

import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { esHoyFestivo } from '@/lib/dias-sin-cobro'
import { fechaDeFestivo, diaIsoDeFestivo } from '@/lib/festivos/normalizar'
import { apuntarRespuestaSiPuede } from '@/lib/festivos/respuesta'

// ─── GET /api/festivos ──────────────────────────────────────────
export async function GET(request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ success: false, error: 'No autorizado' }, { status: 401 })
  }

  try {
    const organizationId = session.user.organizationId

    // Lo que el dueño ya contestó al aviso (cualquier rol lo lee: el aviso solo le
    // sale al dueño, pero el cobrador necesita saber si el día quedó marcado).
    // ⚠ Va en su propio try/catch: los festivos son lo que decide si se cobra, y
    // tres pantallas los leen de aquí; que falle esta tabla (p. ej. aún no creada)
    // no puede dejarlas sin ellos. Se avisa en el log y se sigue con `[]`.
    // `fecha` y `cobra` se piden por su nombre: un select que no los pide los deja
    // undefined y quien los lee decide mal en silencio.
    const leerRespuestas = async () => {
      try {
        const filas = await prisma.festivoRespuesta.findMany({
          where: { organizationId },
          orderBy: { fecha: 'asc' },
          select: { fecha: true, cobra: true },
        })
        // 'YYYY-MM-DD' del día guardado, nunca por la hora local del servidor.
        return filas.map((r) => ({ fecha: diaIsoDeFestivo(r.fecha), cobra: r.cobra }))
      } catch (err) {
        console.error('[GET /api/festivos] respuestas', err)
        return []
      }
    }
    const respuestasPendientes = leerRespuestas() // en paralelo con los festivos

    const festivos = await prisma.festivo.findMany({
      where: { organizationId },
      orderBy: { fecha: 'asc' },
    })
    return Response.json({
      success: true,
      festivos,
      esHoyFestivo: esHoyFestivo(festivos),
      respuestas: await respuestasPendientes,
    })
  } catch (err) {
    console.error('[GET /api/festivos]', err)
    return Response.json({ success: false, error: 'Error al obtener festivos' }, { status: 500 })
  }
}

// ─── POST /api/festivos ─────────────────────────────────────────
export async function POST(request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ success: false, error: 'No autorizado' }, { status: 401 })
  }
  if (session.user.rol !== 'owner') {
    return Response.json({ success: false, error: 'Solo el administrador puede gestionar festivos' }, { status: 403 })
  }

  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ success: false, error: 'Body inválido' }, { status: 400 })
  }

  const { fecha, nombre } = body

  if (!fecha) {
    return Response.json({ success: false, error: 'Fecha requerida' }, { status: 400 })
  }

  // Medianoche UTC del día, para almacenamiento consistente (igual que la respuesta
  // del aviso: `fechaDeFestivo` es la única forma de guardar el día de un festivo).
  const fechaNorm = fechaDeFestivo(fecha)
  if (isNaN(fechaNorm.getTime())) {
    return Response.json({ success: false, error: 'Fecha inválida' }, { status: 400 })
  }

  try {
    const festivo = await prisma.festivo.create({
      data: {
        organizationId: session.user.organizationId,
        fecha: fechaNorm,
        nombre: nombre?.trim() || null,
      },
    })
    // Marcar a mano es contestar «no cobro»: así un día marcado nunca convive con
    // una respuesta «sí cobra» y el aviso no vuelve a preguntar. El festivo ya
    // existe (lo que decide si se cobra); si esta tabla falla, no se estropea.
    await apuntarRespuestaSiPuede(
      { organizationId: session.user.organizationId, fecha: fechaNorm, cobra: false, usuarioId: session.user.id ?? null },
      'POST /api/festivos',
    )
    return Response.json({ success: true, festivo }, { status: 201 })
  } catch (err) {
    if (err.code === 'P2002') {
      return Response.json({ success: false, error: 'Ya existe un festivo en esa fecha' }, { status: 409 })
    }
    console.error('[POST /api/festivos]', err)
    return Response.json({ success: false, error: 'Error al crear festivo' }, { status: 500 })
  }
}
