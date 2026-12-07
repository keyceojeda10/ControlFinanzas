/* ══ LA TABLA DE SEGUIMIENTO: LOS DATOS (6 dic 2026) ══════════════════════════
 *
 * Junta, con una consulta agrupada por métrica, lo que necesita cada fila de
 * `/atender`. Reemplaza a `para-atender.js` en esa pantalla y en el aviso de
 * las 9 a. m. (`para-atender.js` sigue vivo para el panel de negocios).
 *
 * Quiénes entran:
 *   · los que se registraron hace 45 días o menos (pagaran o no: los que
 *     pagaron salen en el contador «Pagó» para ver la conversión);
 *   · y los más viejos que nunca pagaron y cuya prueba venció hace 14 días o
 *     menos o vence en los próximos 30 (pruebas alargadas a mano).
 * Fuera: las cuentas internas, y los que no pagaron con vencimiento a más de
 * 30 días (cortesías, no son una prueba).
 *
 * «Pagó» = un `PagoSuscripcion` de más de $2.000. Los de $1–$2.000 son cobros
 * de prueba de la pasarela (11 filas, 5 negocios, medido el 6 dic 2026).
 *
 * Los días se cuentan en el calendario de Bogotá (−5 h).
 */

import { prisma } from '@/lib/prisma'
import { EMAILS_INTERNOS } from './motor'
import { EVENTO_ATENCION } from './para-atender'
import { diaBogota } from './enlace-atender'
import { armarFila } from './fila-atender'
import { ordenarFilas, diasEntre } from './fases'

const DIA = 86400000
export const DIAS_REGISTRO = 45
const PAGO_MINIMO = 2000

const ultimos10 = (t) => String(t ?? '').replace(/\D/g, '').slice(-10)

function diasPorOrg(filas) {
  const m = new Map()
  for (const f of filas) {
    if (!m.has(f.org)) m.set(f.org, [])
    m.get(f.org).push(String(f.dia))
  }
  return m
}

export async function tablaAtender({ ahora = new Date(), quien = 'Carlos' } = {}) {
  const hoy = diaBogota(ahora)
  const candidatos = await prisma.organization.findMany({
    where: {
      users: { none: { email: { in: EMAILS_INTERNOS } } },
      OR: [
        { createdAt: { gte: new Date(ahora.getTime() - DIAS_REGISTRO * DIA) } },
        { suscripciones: { some: { fechaVencimiento: { gte: new Date(ahora.getTime() - 15 * DIA), lte: new Date(ahora.getTime() + 30 * DIA) } } } },
      ],
    },
    select: {
      id: true, nombre: true, telefono: true, createdAt: true,
      users: { where: { rol: 'owner' }, select: { nombre: true, telefono: true }, take: 1 },
      suscripciones: { orderBy: { fechaVencimiento: 'desc' }, take: 1, select: { fechaVencimiento: true } },
    },
  })
  if (candidatos.length === 0) return { hoy, filas: [] }

  const pagaron = new Set((await prisma.pagoSuscripcion.findMany({
    where: { organizationId: { in: candidatos.map((o) => o.id) }, montoCOP: { gt: PAGO_MINIMO } },
    select: { organizationId: true },
  })).map((p) => p.organizationId))

  const limiteRegistro = new Date(ahora.getTime() - DIAS_REGISTRO * DIA)
  const orgs = candidatos.filter((o) => {
    const pago = pagaron.has(o.id)
    if (o.createdAt < limiteRegistro && pago) return false
    const vence = o.suscripciones[0]?.fechaVencimiento
    if (!pago && vence && diasEntre(hoy, diaBogota(vence)) > 30) return false
    return true
  })
  if (orgs.length === 0) return { hoy, filas: [] }
  const ids = orgs.map((o) => o.id)
  const marcas = ids.map(() => '?').join(',')

  const [clientes, prestamos, cobros, entradas, ultimas, eventos] = await Promise.all([
    prisma.cliente.groupBy({ by: ['organizationId'], where: { organizationId: { in: ids }, estado: { not: 'eliminado' } }, _count: { _all: true } }),
    prisma.prestamo.groupBy({ by: ['organizationId'], where: { organizationId: { in: ids }, estado: { in: ['activo', 'completado'] } }, _count: { _all: true } }),
    prisma.$queryRawUnsafe(
      `SELECT p.organizationId org, DATE_FORMAT(pg.createdAt - INTERVAL 5 HOUR, '%Y-%m-%d') dia
         FROM Pago pg JOIN Prestamo p ON p.id = pg.prestamoId
        WHERE p.organizationId IN (${marcas}) AND pg.tipo NOT IN ('recargo','descuento')
        GROUP BY org, dia`, ...ids),
    prisma.$queryRawUnsafe(
      `SELECT organizationId org, DATE_FORMAT(createdAt - INTERVAL 5 HOUR, '%Y-%m-%d') dia
         FROM Evento WHERE evento = 'page_view' AND organizationId IN (${marcas})
          AND createdAt >= ?
        GROUP BY org, dia`, ...ids, new Date(ahora.getTime() - 15 * DIA)),
    prisma.$queryRawUnsafe(
      `SELECT organizationId org, MAX(createdAt) ultima
         FROM Evento WHERE evento = 'page_view' AND organizationId IN (${marcas})
        GROUP BY organizationId`, ...ids),
    prisma.evento.findMany({
      where: { evento: EVENTO_ATENCION, organizationId: { in: ids } },
      select: { organizationId: true, metadata: true, createdAt: true },
    }),
  ])

  // Lo que le dijo al bot: «¿cuántos clientes tienes?».
  const telefonos = new Map(orgs.map((o) => [o.id, ultimos10(o.users[0]?.telefono ?? o.telefono)]))
  const tels = [...new Set([...telefonos.values()].filter((t) => t.length === 10))]
  const dijoPorTel = new Map()
  if (tels.length) {
    const leads = await prisma.$queryRawUnsafe(
      `SELECT RIGHT(REPLACE(REPLACE(telefono,' ',''),'+',''),10) tel, cantClientes
         FROM BotLead
        WHERE cantClientes IS NOT NULL AND cantClientes <> ''
          AND RIGHT(REPLACE(REPLACE(telefono,' ',''),'+',''),10) IN (${tels.map(() => '?').join(',')})`, ...tels)
    for (const l of leads) dijoPorTel.set(l.tel, l.cantClientes)
  }

  const nClientes = new Map(clientes.map((c) => [c.organizationId, c._count._all]))
  const nPrestamos = new Map(prestamos.map((c) => [c.organizationId, c._count._all]))
  const diasCobro = diasPorOrg(cobros)
  const diasEntro = diasPorOrg(entradas)
  const ultimaEntrada = new Map(ultimas.map((f) => [f.org, f.ultima ? new Date(f.ultima) : null]))
  const eventosPorOrg = new Map()
  for (const e of eventos) {
    if (!eventosPorOrg.has(e.organizationId)) eventosPorOrg.set(e.organizationId, [])
    eventosPorOrg.get(e.organizationId).push(e)
  }

  const filas = orgs.map((o) => {
    const dueno = o.users[0] ?? {}
    const vence = o.suscripciones[0]?.fechaVencimiento
    return armarFila({
      organizationId: o.id,
      negocio: o.nombre,
      nombre: dueno.nombre ?? null,
      telefono: dueno.telefono ?? o.telefono ?? null,
      registroDia: diaBogota(o.createdAt),
      venceDia: vence ? diaBogota(vence) : null,
      pago: pagaron.has(o.id),
      clientes: nClientes.get(o.id) ?? 0,
      prestamos: nPrestamos.get(o.id) ?? 0,
      diasCobro: diasCobro.get(o.id) ?? [],
      diasEntro: diasEntro.get(o.id) ?? [],
      ultimaEntrada: ultimaEntrada.get(o.id) ?? null,
      dijo: dijoPorTel.get(telefonos.get(o.id)) ?? null,
      eventos: eventosPorOrg.get(o.id) ?? [],
    }, { hoy, quien })
  })
  return { hoy, filas: ordenarFilas(filas) }
}
