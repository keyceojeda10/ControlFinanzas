// app/api/cron/habito-diario/route.js — Notificaciones proactivas de hábito
//
// Correr CADA HORA (en punto):
//   0 * * * * curl -s -X POST -H "x-cron-secret: $CRON_SECRET" https://app.control-finanzas.com/api/cron/habito-diario
//
// Decide por hora local de cada negocio:
//   · 8:00 a.m.  → Arranque de ruta (solo usuarios con pendientes > 0 hoy).
//   · 3:00 p.m.  → Recta final (solo si ya cobró >= 1 hoy y faltan 1..3 cobros).
//   · Dom 7 p.m. → Resumen semanal (solo dueños con recaudo > 0 en los últimos 7 días).
//
// Todo se envía por `notificar()` y se deduplica con `PushLog`.

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { cronLimiter, getClientIp } from '@/lib/rate-limit'
import { notificar } from '@/lib/notificar'
import { getLocalDayRange } from '@/lib/i18n'
import {
  horaYDiaLocal,
  textoArranqueRuta,
  textoRectaFinal,
  textoResumenSemanal,
  calcularJornadaOrganizacion,
  contarListosParaRenovar,
} from '@/lib/notificaciones-habito'

const CRON_SECRET = process.env.CRON_SECRET

export async function POST(req) {
  const secret = req.headers.get('x-cron-secret')
  if (!CRON_SECRET || secret !== CRON_SECRET) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }
  const rl = cronLimiter(getClientIp(req))
  if (!rl.ok) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })

  const ahora = new Date()
  const orgs = await prisma.organization.findMany({
    where: { activo: true },
    select: { id: true, country: true, diasSinCobro: true },
  })

  const stats = { arranque: 0, rectaFinal: 0, semanal: 0, errores: 0 }

  for (const org of orgs) {
    try {
      const country = org.country || 'co'
      const { hora, fecha, diaSemana } = horaYDiaLocal(country, ahora)

      const esArranque = hora === 8
      const esRectaFinal = hora === 15
      const esSemanal = diaSemana === 0 && hora === 19

      if (!esArranque && !esRectaFinal && !esSemanal) continue

      const { inicio, fin } = getLocalDayRange(fecha, country)

      // 1 & 2 · Arranque de ruta (8 a.m.) y Recta final (3 p.m.)
      if (esArranque || esRectaFinal) {
        const tipo = esArranque ? 'arranque_ruta' : 'recta_final'
        const prefijo = esArranque ? 'arranque' : 'recta'

        const existentes = new Set(
          (await prisma.pushLog.findMany({
            where: { organizationId: org.id, tipo, createdAt: { gte: inicio, lte: fin } },
            select: { clave: true },
          })).map((l) => l.clave)
        )

        const jornada = await calcularJornadaOrganizacion(org, ahora)

        for (const u of jornada.porUsuario) {
          const clave = `${prefijo}-${u.userId}-${fecha}`
          if (existentes.has(clave)) continue

          if (esArranque) {
            if (u.pendientes <= 0) continue
            const texto = textoArranqueRuta({
              pendientes: u.pendientes,
              montoFaltante: u.montoFaltante,
              country,
            })
            const res = await notificar({
              organizationId: org.id,
              para: u.userId,
              tipo: 'arranque_ruta',
              titulo: texto.titulo,
              mensaje: texto.mensaje,
              href: '/cobros-hoy',
              datos: { fecha, pendientes: u.pendientes, montoFaltante: u.montoFaltante, tag: 'arranque-ruta' },
            })
            if (res.avisados > 0) {
              await prisma.pushLog.create({
                data: { organizationId: org.id, tipo: 'arranque_ruta', clave, titulo: texto.titulo, cuerpo: texto.mensaje },
              }).catch(() => {})
              stats.arranque++
            }
          } else if (esRectaFinal) {
            // Efecto meta: solo si ya cobró al menos 1 y faltan entre 1 y 3
            if (u.cobradosHoy < 1 || u.pendientes < 1 || u.pendientes > 3) continue
            const texto = textoRectaFinal({
              faltan: u.pendientes,
              montoFaltante: u.montoFaltante,
              country,
            })
            const res = await notificar({
              organizationId: org.id,
              para: u.userId,
              tipo: 'recta_final',
              titulo: texto.titulo,
              mensaje: texto.mensaje,
              href: '/cobros-hoy',
              datos: { fecha, faltan: u.pendientes, montoFaltante: u.montoFaltante, tag: 'recta-final' },
            })
            if (res.avisados > 0) {
              await prisma.pushLog.create({
                data: { organizationId: org.id, tipo: 'recta_final', clave, titulo: texto.titulo, cuerpo: texto.mensaje },
              }).catch(() => {})
              stats.rectaFinal++
            }
          }
        }
      }

      // 3 · Resumen semanal (domingo 7:00 p.m., solo dueños)
      if (esSemanal) {
        const clave = `semanal-${org.id}-${fecha}`
        const yaEnviado = await prisma.pushLog.findFirst({
          where: { organizationId: org.id, tipo: 'resumen_semanal', clave, createdAt: { gte: inicio, lte: fin } },
          select: { id: true },
        })
        if (yaEnviado) continue

        const inicioSemana = new Date(inicio.getTime() - 6 * 86400000)
        const inicioSemanaAnt = new Date(inicioSemana.getTime() - 7 * 86400000)

        const [estaSemana, semanaAnterior] = await Promise.all([
          prisma.pago.aggregate({
            where: {
              organizationId: org.id,
              fechaPago: { gte: inicioSemana, lte: fin },
              tipo: { notIn: ['recargo', 'descuento'] },
              prestamo: { estado: { notIn: ['cancelado', 'pendiente_aprobacion'] } },
            },
            _sum: { montoPagado: true },
          }),
          prisma.pago.aggregate({
            where: {
              organizationId: org.id,
              fechaPago: { gte: inicioSemanaAnt, lt: inicioSemana },
              tipo: { notIn: ['recargo', 'descuento'] },
              prestamo: { estado: { notIn: ['cancelado', 'pendiente_aprobacion'] } },
            },
            _sum: { montoPagado: true },
          }),
        ])

        const recaudado = Math.round(estaSemana._sum?.montoPagado || 0)
        if (recaudado <= 0) continue

        const anterior = Math.round(semanaAnterior._sum?.montoPagado || 0)
        const deltaPct = anterior > 0 ? Math.round(((recaudado - anterior) / anterior) * 100) : null
        const listosRenovar = await contarListosParaRenovar(org)

        const texto = textoResumenSemanal({ recaudado, deltaPct, listosRenovar, country })
        const res = await notificar({
          organizationId: org.id,
          para: 'owners',
          tipo: 'resumen_semanal',
          titulo: texto.titulo,
          mensaje: texto.mensaje,
          href: '/reportes',
          datos: { fecha, recaudado, deltaPct, listosRenovar, tag: 'resumen-semanal' },
        })

        if (res.avisados > 0) {
          await prisma.pushLog.create({
            data: { organizationId: org.id, tipo: 'resumen_semanal', clave, titulo: texto.titulo, cuerpo: texto.mensaje },
          }).catch(() => {})
          stats.semanal++
        }
      }
    } catch (e) {
      stats.errores++
      console.error('[cron/habito-diario]', org.id, e?.message)
    }
  }

  return NextResponse.json({ ok: true, ...stats })
}
