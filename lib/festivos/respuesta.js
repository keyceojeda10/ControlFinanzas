// lib/festivos/respuesta.js — Apuntar lo que el dueño contestó de un día.
//
// Una sola forma de escribir `FestivoRespuesta`, la usen quien la use:
//   · POST /api/festivos/respuesta  (el aviso: «no cobro» / «sí cobro»)
//   · POST /api/festivos            (marcar a mano = «no cobro»)
//   · DELETE /api/festivos/[id]     (quitar el festivo = «sí cobro»)
// Así un día marcado nunca convive con una respuesta «sí cobra».

import { prisma } from '@/lib/prisma'
import { fechaDeFestivo } from '@/lib/festivos/normalizar'
import { upsertSeguro } from '@/lib/festivos/upsert-seguro'

/**
 * Deja la respuesta del día (una fila por negocio y día: contestar otra vez la
 * reemplaza). Un P2002 por doble toque no es error (ver `upsertSeguro`); cualquier
 * otro error sube.
 */
export async function apuntarRespuesta({ organizationId, fecha, cobra, usuarioId = null }) {
  await upsertSeguro(() => escribirRespuesta(prisma, { organizationId, fecha, cobra, usuarioId }))
}

/**
 * El upsert desnudo, sobre `db` (el `prisma` de siempre o el `tx` de una transacción).
 * No traga el P2002: dentro de una transacción el reintento lo hace quien la abrió,
 * repitiendo la transacción entera (ver `POST /api/festivos/respuesta`).
 */
export function escribirRespuesta(db, { organizationId, fecha, cobra, usuarioId = null }) {
  const dia = fechaDeFestivo(fecha)
  return db.festivoRespuesta.upsert({
    where: { organizationId_fecha: { organizationId, fecha: dia } },
    update: { cobra, usuarioId },
    create: { organizationId, fecha: dia, cobra, usuarioId },
  })
}

/**
 * Lo mismo, pero NUNCA lanza: para quien ya hizo lo que de verdad importa (crear o
 * quitar el `Festivo`, que es lo que decide si se cobra) y no puede dejar que una
 * falla de esta tabla (p. ej. aún no creada) se lo estropee. El error queda en el
 * log; devuelve si se pudo apuntar.
 * @returns {Promise<boolean>}
 */
export async function apuntarRespuestaSiPuede(datos, etiqueta) {
  try {
    await apuntarRespuesta(datos)
    return true
  } catch (err) {
    console.error(`[${etiqueta}] no se pudo apuntar la respuesta del festivo`, err)
    return false
  }
}
