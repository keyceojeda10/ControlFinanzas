/* ══ EL CUPO DE LUCAS: POR DÍA Y POR NEGOCIO ══════════════════════════════════
 *
 * Carlos, 4 dic 2026: Lucas en todos los planes. En la prueba de 14 días, el
 * cupo de Crecimiento (20 al día); después, Inicial y Básico 5; Crecimiento 20,
 * Profesional 60, Empresarial 200.
 *
 * Antes el «al día» de `aiMensajesDia` se contaba POR HORA y en la memoria de
 * cada instancia de PM2 (dos): Crecimiento tenía en la práctica 20 por hora y
 * por instancia. Ahora se cuenta en la base, en filas de `Evento`
 * `lucas_mensaje`, desde la medianoche DEL PAÍS del negocio.
 * Plan 2026-12-04-lucas-super-empleado, Task 2. */
import { PLANES_CONFIG } from '@/lib/planes'
import { getUtcOffset } from '@/lib/i18n'

export const EVENTO_MENSAJE = 'lucas_mensaje'
export const CUPO_EN_PRUEBA = 20

/* ── EL REGALO DE DICIEMBRE (Carlos, 5 dic 2026: «Diciembre con Lucas sin
   límite») ── Hasta el 31 de diciembre a las 23:59:59 de Bogotá, Lucas sin cupo
   diario para todos. «Sin límite» con un tope de protección de 500 al día por
   negocio, que nadie usa a mano: si se toca, es abuso y cuesta plata. El 1 de
   enero vuelve el cupo de cada plan. Spec 2026-12-05-lucas-identidad-design. */
export const REGALO_HASTA = new Date('2027-01-01T05:00:00.000Z')
export const CUPO_REGALO = 500

/** ¿Sigue el regalo de diciembre? Pura. */
export function regaloActivo(ahora = new Date()) {
  return ahora.getTime() < REGALO_HASTA.getTime()
}

/** Cuántos mensajes al día le tocan. Única función que decide el cupo. Pura. */
export function cupoLucas({ plan, enPrueba, ahora = new Date() }) {
  if (regaloActivo(ahora)) return CUPO_REGALO
  const delPlan = PLANES_CONFIG[plan]?.aiMensajesDia ?? 0
  return enPrueba ? Math.max(delPlan, CUPO_EN_PRUEBA) : delPlan
}

/** La medianoche de hoy en el país, como instante UTC. Pura. */
export function inicioDelDia(country, ahora = new Date()) {
  const offsetMs = getUtcOffset(country) * 3600e3
  const local = new Date(ahora.getTime() + offsetMs)
  const medianocheLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate())
  return new Date(medianocheLocal - offsetMs)
}

/** Mensajes de Lucas que el negocio lleva hoy. */
export async function usadosHoy(db, organizationId, country, ahora = new Date()) {
  return db.evento.count({
    where: { organizationId, evento: EVENTO_MENSAJE, createdAt: { gte: inicioDelDia(country, ahora) } },
  })
}

/** Anota el mensaje al aceptarlo (antes de llamar al modelo). */
export async function anotarMensaje(db, { organizationId, userId, metadata = {} }) {
  return db.evento.create({
    data: { organizationId, userId, evento: EVENTO_MENSAJE, pagina: '/asistente', metadata: JSON.stringify(metadata) },
    select: { id: true },
  })
}
