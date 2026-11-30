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
// ⚠ Atómico: el `Festivo` y la respuesta van en UNA transacción. Antes iban por
// separado y, si la respuesta fallaba, la pantalla decía «No se pudo guardar» con el
// día ya marcado (o ya desmarcado) y sus cuotas ya movidas. El reintento por P2002 es
// de la transacción ENTERA: dentro de ella, la fila que el otro acaba de confirmar
// puede no verse todavía.
//
// ⚠ Todo por `session.user.organizationId`; solo el `owner` contesta (como
// `POST/DELETE /api/festivos`).

import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { festivoColombiaEn } from '@/lib/festivos-colombia'
import { fechaDeFestivo, diaIsoDeFestivo, esDiaIsoReal } from '@/lib/festivos/normalizar'
import { upsertSeguro } from '@/lib/festivos/upsert-seguro'
import { escribirRespuesta } from '@/lib/festivos/respuesta'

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

  // `update: {}`: si el dueño ya lo había marcado a mano, conserva su nombre.
  // El nombre de la lista de Colombia, solo en Colombia: un negocio de Panamá que
  // marcaba el 8 de diciembre quedaba con «Inmaculada Concepción» en su Calendario.
  const deColombia = (session.user.country ?? 'co') === 'co' ? festivoColombiaEn(fecha) : null
  const nombre = deColombia?.nombre || NOMBRE_SIN_LISTA

  const escribir = () => prisma.$transaction(async (tx) => {
    let marcado = null
    if (cobra === false) {
      marcado = await tx.festivo.upsert({ where: llave, update: {}, create: { organizationId, fecha: dia, nombre } })
    } else {
      // Buscar antes de borrar, siempre dentro del negocio. `deleteMany` por id +
      // organizationId: si el otro teléfono ya lo quitó, no hay nada que borrar y
      // no es un error.
      const existente = await tx.festivo.findFirst({ where: { organizationId, fecha: dia } })
      if (existente) {
        await tx.festivo.deleteMany({ where: { id: existente.id, organizationId } })
      }
    }
    await escribirRespuesta(tx, { organizationId, fecha: dia, cobra, usuarioId })
    return marcado
  })

  // Si choca dos veces seguidas, las filas ya están (las puso el otro toque): se lee
  // lo que hay. Con «no cobro» tiene que haber un Festivo; si no, no se guardó nada.
  const leerLoQueQuedo = async () => {
    if (cobra) return null
    const f = await prisma.festivo.findFirst({ where: { organizationId, fecha: dia } })
    if (!f) throw new Error('El festivo no quedó guardado')
    return f
  }

  try {
    const festivo = await upsertSeguro(escribir, leerLoQueQuedo)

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
