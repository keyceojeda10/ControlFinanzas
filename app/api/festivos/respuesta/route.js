// app/api/festivos/respuesta/route.js
//
// El dueño contesta al aviso de un festivo («¿cobras ese día?»).
//
//   cobra: false  →  «no cobro»: nace el `Festivo` (lo único que miran los cálculos
//                    de plazos y mora) y se apunta la respuesta.
//   cobra: true   →  «sí cobro»: se quita el `Festivo` si lo había y se apunta la
//                    respuesta, para que el aviso no vuelva a preguntar ese día.
//
// Si nadie contesta, se cobra normal: aquí nunca se crea un festivo por su cuenta.
//
// ⚠ Idempotente a propósito: un doble toque o dos teléfonos del mismo dueño no
// pueden dejar dos filas ni dar error. Todo es upsert sobre la llave única
// (organizationId, fecha) y un P2002 (el otro llegó primero) se reintenta una vez
// y, si insiste, se da por bueno: la fila que choca ES la que se quería.
//
// ⚠ Todo por `session.user.organizationId`; solo el `owner` contesta (como
// `POST/DELETE /api/festivos`).

import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { festivoColombiaEn } from '@/lib/festivos-colombia'
import { fechaDeFestivo, diaIsoDeFestivo, esDiaIsoReal } from '@/lib/festivos/normalizar'
import { upsertSeguro } from '@/lib/festivos/upsert-seguro'

const NOMBRE_SIN_LISTA = 'Día sin cobro'

// ─── POST /api/festivos/respuesta ───────────────────────────────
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

  const { fecha, cobra } = body ?? {}

  // Estricto: 'YYYY-MM-DD' de un día real. Nada de `new Date(cualquier cosa)`: un
  // «8/12/2026» o una hora de más cambiaría de día sin avisar.
  if (!esDiaIsoReal(fecha)) {
    return Response.json({ success: false, error: 'Fecha inválida' }, { status: 400 })
  }
  if (typeof cobra !== 'boolean') {
    return Response.json({ success: false, error: 'Falta decir si cobra' }, { status: 400 })
  }

  const organizationId = session.user.organizationId
  const usuarioId = session.user.id ?? null
  const dia = fechaDeFestivo(fecha)
  const llave = { organizationId_fecha: { organizationId, fecha: dia } }

  try {
    let festivo = null

    if (cobra === false) {
      // `update: {}`: si el dueño ya lo había marcado a mano, conserva su nombre.
      const nombre = festivoColombiaEn(fecha)?.nombre || NOMBRE_SIN_LISTA
      festivo = await upsertSeguro(
        () => prisma.festivo.upsert({ where: llave, update: {}, create: { organizationId, fecha: dia, nombre } }),
        () => prisma.festivo.findFirst({ where: { organizationId, fecha: dia } }),
      )
    } else {
      // Buscar antes de borrar, siempre dentro del negocio. `deleteMany` por id +
      // organizationId: si el otro teléfono ya lo quitó, no hay nada que borrar y
      // no es un error.
      const existente = await prisma.festivo.findFirst({ where: { organizationId, fecha: dia } })
      if (existente) {
        await prisma.festivo.deleteMany({ where: { id: existente.id, organizationId } })
      }
    }

    await upsertSeguro(() =>
      prisma.festivoRespuesta.upsert({
        where: llave,
        update: { cobra, usuarioId },
        create: { organizationId, fecha: dia, cobra, usuarioId },
      }),
    )

    return Response.json({
      success: true,
      ok: true,
      festivo: festivo ? { id: festivo.id, fecha: diaIsoDeFestivo(festivo.fecha), nombre: festivo.nombre } : null,
    })
  } catch (err) {
    console.error('[POST /api/festivos/respuesta]', err)
    return Response.json({ success: false, error: 'Error al guardar la respuesta' }, { status: 500 })
  }
}
