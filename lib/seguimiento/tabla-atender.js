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
import { unaPorPersona, diasEntre, historialDe, sumarDias } from './fases'
import { origenDe } from './ficha-atender'
import { lunesDe } from './metricas-atender'
import { PLANES_CONFIG } from '@/lib/planes'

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
  return { hoy, filas: unaPorPersona(filas) }
}

/* ── LA FICHA DE UN NEGOCIO (sección 5) ──────────────────────────────────────
 * De dónde vino, los 14 días en grande (entró, cobró, clientes y préstamos
 * creados), la conversación con el bot y todos los contactos. */
export async function fichaAtender(organizationId, { ahora = new Date() } = {}) {
  const hoy = diaBogota(ahora)
  const o = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      id: true, nombre: true, telefono: true, createdAt: true, fuenteRegistro: true, origenRegistro: true,
      users: { where: { rol: 'owner' }, select: { nombre: true, telefono: true }, take: 1 },
      suscripciones: { orderBy: { fechaVencimiento: 'desc' }, take: 1, select: { plan: true, estado: true, fechaVencimiento: true } },
    },
  })
  if (!o) return null
  const desde = new Date(Date.parse(`${sumarDias(hoy, -13)}T05:00:00Z`))
  const porDia = (sql, ...args) => prisma.$queryRawUnsafe(sql, ...args)
    .then((filas) => new Map(filas.map((f) => [String(f.dia), Number(f.n)])))
  const tel = ultimos10(o.users[0]?.telefono ?? o.telefono)
  const [entro, cobro, clientesNuevos, prestamosNuevos, totalClientes, totalPrestamos, eventos, lead] = await Promise.all([
    porDia(`SELECT DATE_FORMAT(createdAt - INTERVAL 5 HOUR, '%Y-%m-%d') dia, COUNT(*) n FROM Evento
             WHERE evento = 'page_view' AND organizationId = ? AND createdAt >= ? GROUP BY dia`, o.id, desde),
    porDia(`SELECT DATE_FORMAT(pg.createdAt - INTERVAL 5 HOUR, '%Y-%m-%d') dia, COUNT(*) n FROM Pago pg JOIN Prestamo p ON p.id = pg.prestamoId
             WHERE p.organizationId = ? AND pg.createdAt >= ? AND pg.tipo NOT IN ('recargo','descuento') GROUP BY dia`, o.id, desde),
    porDia(`SELECT DATE_FORMAT(createdAt - INTERVAL 5 HOUR, '%Y-%m-%d') dia, COUNT(*) n FROM Cliente
             WHERE organizationId = ? AND createdAt >= ? GROUP BY dia`, o.id, desde),
    porDia(`SELECT DATE_FORMAT(createdAt - INTERVAL 5 HOUR, '%Y-%m-%d') dia, COUNT(*) n FROM Prestamo
             WHERE organizationId = ? AND createdAt >= ? GROUP BY dia`, o.id, desde),
    prisma.cliente.count({ where: { organizationId: o.id, estado: { not: 'eliminado' } } }),
    prisma.prestamo.count({ where: { organizationId: o.id, estado: { in: ['activo', 'completado'] } } }),
    prisma.evento.findMany({ where: { evento: EVENTO_ATENCION, organizationId: o.id }, select: { metadata: true, createdAt: true } }),
    prisma.botLead.findFirst({
      where: { OR: [{ organizationId: o.id }, ...(tel.length === 10 ? [{ telefono: { endsWith: tel } }] : [])] },
      orderBy: { createdAt: 'desc' },
      select: { id: true, cantClientes: true, desdeAnuncioWa: true, createdAt: true },
    }),
  ])
  const conversacion = lead
    ? (await prisma.botConversacion.findMany({
        where: { botLeadId: lead.id }, orderBy: { createdAt: 'desc' }, take: 80,
        select: { rol: true, texto: true, tipoMensaje: true, createdAt: true },
      })).reverse()
    : []
  const sus = o.suscripciones[0] ?? null
  return {
    organizationId: o.id,
    negocio: o.nombre,
    nombre: o.users[0]?.nombre ?? null,
    telefono: o.users[0]?.telefono ?? o.telefono ?? null,
    registroDia: diaBogota(o.createdAt),
    plan: sus?.plan ? (PLANES_CONFIG[sus.plan]?.nombre ?? sus.plan) : null,
    estadoPlan: sus?.estado ?? null,
    venceDia: sus?.fechaVencimiento ? diaBogota(sus.fechaVencimiento) : null,
    origen: origenDe({ fuenteRegistro: o.fuenteRegistro, origenRegistro: o.origenRegistro, desdeAnuncioWa: lead?.desdeAnuncioWa }),
    dijo: lead?.cantClientes ?? null,
    clientes: totalClientes,
    prestamos: totalPrestamos,
    dias: Array.from({ length: 14 }, (_, i) => {
      const dia = sumarDias(hoy, i - 13)
      return { dia, entro: entro.has(dia), cobros: cobro.get(dia) ?? 0, clientesNuevos: clientesNuevos.get(dia) ?? 0, prestamosNuevos: prestamosNuevos.get(dia) ?? 0 }
    }),
    conversacion,
    contactos: historialDe(eventos).contactos,
  }
}

/* ── LOS DATOS DE LAS MÉTRICAS (sección 7) ───────────────────────────────────
 * Los registros de las últimas `semanas` semanas, con lo que hicieron en sus
 * primeros 14 días, si pagaron y si se les contactó antes de pagar. */
export async function datosMetricas({ ahora = new Date(), semanas = 8 } = {}) {
  const hoy = diaBogota(ahora)
  const desde = new Date(Date.parse(`${sumarDias(lunesDe(hoy), -7 * (semanas - 1))}T05:00:00Z`))
  const orgs = await prisma.organization.findMany({
    where: { createdAt: { gte: desde }, users: { none: { email: { in: EMAILS_INTERNOS } } } },
    select: { id: true, createdAt: true },
  })
  const eventosRecientes = prisma.evento.findMany({
    where: { evento: EVENTO_ATENCION, createdAt: { gte: new Date(ahora.getTime() - 29 * DIA) } },
    select: { metadata: true, createdAt: true },
  })
  if (orgs.length === 0) return { hoy, semanas, orgs: [], eventos: await eventosRecientes }
  const ids = orgs.map((o) => o.id)
  const marcas = ids.map(() => '?').join(',')
  const [pagos, cobros, clientes, contactos, eventos] = await Promise.all([
    prisma.pagoSuscripcion.groupBy({ by: ['organizationId'], where: { organizationId: { in: ids }, montoCOP: { gt: PAGO_MINIMO } }, _min: { fecha: true } }),
    prisma.$queryRawUnsafe(
      `SELECT p.organizationId org, COUNT(DISTINCT DATE(pg.createdAt - INTERVAL 5 HOUR)) n
         FROM Pago pg JOIN Prestamo p ON p.id = pg.prestamoId JOIN Organization o ON o.id = p.organizationId
        WHERE p.organizationId IN (${marcas}) AND pg.tipo NOT IN ('recargo','descuento')
          AND pg.createdAt < o.createdAt + INTERVAL 14 DAY
        GROUP BY p.organizationId`, ...ids),
    prisma.cliente.groupBy({ by: ['organizationId'], where: { organizationId: { in: ids }, estado: { not: 'eliminado' } }, _count: { _all: true } }),
    prisma.evento.groupBy({ by: ['organizationId'], where: { evento: EVENTO_ATENCION, organizationId: { in: ids } }, _min: { createdAt: true } }),
    eventosRecientes,
  ])
  const pago = new Map(pagos.map((p) => [p.organizationId, p._min.fecha]))
  const dias = new Map(cobros.map((c) => [c.org, Number(c.n)]))
  const nClientes = new Map(clientes.map((c) => [c.organizationId, c._count._all]))
  const primerContacto = new Map(contactos.map((c) => [c.organizationId, c._min.createdAt]))
  return {
    hoy, semanas, eventos,
    orgs: orgs.map((o) => {
      const pagoEn = pago.get(o.id) ?? null
      const contacto = primerContacto.get(o.id) ?? null
      return {
        registroDia: diaBogota(o.createdAt),
        pagoDia: pagoEn ? diaBogota(pagoEn) : null,
        diasCobro14: dias.get(o.id) ?? 0,
        clientes: nClientes.get(o.id) ?? 0,
        contactado: !!contacto && (!pagoEn || contacto < pagoEn),
      }
    }),
  }
}
