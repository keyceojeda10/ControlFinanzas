// lib/notificaciones-habito.js — Notificaciones proactivas de hábito diario.
//
// Cuatro disparadores sobrios y sin spam que complementan (sin duplicar) los
// avisos ya existentes (mora, listo_renovar, resumen_dia, celebraciones):
//   1. Arranque de ruta (8:00 a.m. local): solo si hoy hay cobros pendientes > 0.
//   2. Recta final (3:00 p.m. local): solo si ya cobró >= 1 y faltan 1..3 cobros.
//   3. Meta del día 100% (tiempo real tras un pago): si había >= 3 cobros hoy y
//      quedaron 0 pendientes.
//   4. Resumen semanal (domingo 7:00 p.m. local, solo dueños): recaudo de los
//      últimos 7 días vs los 7 anteriores + clientes listos para renovar.
//
// Todo pasa por `notificar()` (respeta preferencias + campana + push) y se
// deduplica en `PushLog` para que nunca repita el mismo día.

import { prisma } from '@/lib/prisma'
import { notificar } from '@/lib/notificar'
import { getLocalDayRange } from '@/lib/i18n'
import { obtenerDiasSinCobro } from '@/lib/dias-sin-cobro'
import {
  tieneCobroPendienteHoy,
  cuotaProximoCobro,
  calcularPorcentajePagado,
  calcularDiasMora,
} from '@/lib/calculos'
import { CAMPOS_DEL_REPARTO } from '@/lib/dinero/capital-base'
import { RENOVAR_DESDE } from '@/lib/adaptadores/prestamos'
import {
  horaYDiaLocal,
  textoArranqueRuta,
  textoRectaFinal,
  textoMetaCumplida,
  textoResumenSemanal,
} from '@/lib/notificaciones-habito-texto'

export {
  horaYDiaLocal,
  textoArranqueRuta,
  textoRectaFinal,
  textoMetaCumplida,
  textoResumenSemanal,
}

/**
 * Calcula el avance de la jornada de hoy para todos los usuarios activos
 * (dueños y cobradores) de una organización usando la misma lógica de cobro
 * de `/api/cobros-hoy`.
 */
export async function calcularJornadaOrganizacion(org, ahora = new Date()) {
  const country = org.country || 'co'
  const { fecha } = horaYDiaLocal(country, ahora)
  const { inicio, fin } = getLocalDayRange(fecha, country)

  const [usuarios, rutas, festivos, clientes] = await Promise.all([
    prisma.user.findMany({
      where: { organizationId: org.id, activo: true, rol: { in: ['owner', 'cobrador'] } },
      select: { id: true, rol: true, nombre: true },
    }),
    prisma.ruta.findMany({
      where: { organizationId: org.id },
      select: { id: true, cobradorId: true, diasSinCobro: true },
    }),
    prisma.festivo.findMany({
      where: { organizationId: org.id },
      select: { fecha: true },
    }),
    prisma.cliente.findMany({
      where: {
        organizationId: org.id,
        estado: { notIn: ['eliminado'] },
        prestamos: { some: { estado: 'activo' } },
      },
      select: {
        id: true,
        rutaId: true,
        creadoPorId: true,
        diasSinCobro: true,
        prestamos: {
          where: { estado: 'activo', esClavo: false },
          select: {
            id: true,
            estado: true,
            esClavo: true,
            cuotaDiaria: true,
            montoPrestado: true,
            interesFinanciado: true,
            ...CAMPOS_DEL_REPARTO,
            totalAPagar: true,
            totalPagado: true,
            abonadoCapital: true,
            frecuencia: true,
            fechaInicio: true,
            fechaFin: true,
            diasPlazo: true,
            diaCobroSemana: true,
            diaCobroMes: true,
            diaCobroMes2: true,
            primerCobro: true,
            interesPorMes: true,
            diasSinCobro: true,
            modoInteres: true,
            proximoCobroManual: true,
            proximoCobroPorInteres: true,
            periodosComprados: true,
            interesComprado: true,
            devengos: { select: { periodo: true, interes: true } },
            cuotasAmortizacion: {
              select: { numeroPeriodo: true, cuotaTotal: true, interes: true, capital: true, pagado: true, interesPagado: true, fechaEsperada: true },
              orderBy: { numeroPeriodo: 'asc' },
            },
            pagos: {
              where: { fechaPago: { gte: inicio, lte: fin } },
              select: { montoPagado: true, tipo: true },
            },
          },
        },
      },
    }),
  ])

  const rutaPorId = new Map(rutas.map((r) => [r.id, r]))
  const rutasPorCobrador = new Map()
  for (const r of rutas) {
    if (!r.cobradorId) continue
    if (!rutasPorCobrador.has(r.cobradorId)) rutasPorCobrador.set(r.cobradorId, new Set())
    rutasPorCobrador.get(r.cobradorId).add(r.id)
  }

  // Evaluamos cada cliente una sola vez.
  const estadoClientes = []
  for (const c of clientes) {
    const ruta = c.rutaId ? rutaPorId.get(c.rutaId) : null
    let pendiente = false
    let montoPendiente = 0
    let pagadoHoy = 0

    for (const p of c.prestamos) {
      const pagHoyP = (p.pagos || [])
        .filter((pg) => !['recargo', 'descuento'].includes(pg.tipo))
        .reduce((a, pg) => a + (Number(pg.montoPagado) || 0), 0)
      pagadoHoy += pagHoyP

      const diasExcluidos = obtenerDiasSinCobro(c, ruta, org, p)
      if (tieneCobroPendienteHoy(p, diasExcluidos, festivos)) {
        pendiente = true
        const cuota = Number(cuotaProximoCobro(p)) || Number(p.cuotaDiaria) || 0
        montoPendiente += Math.max(0, Math.round(cuota - pagHoyP))
      }
    }

    if (pendiente || pagadoHoy > 0) {
      estadoClientes.push({
        rutaId: c.rutaId,
        creadoPorId: c.creadoPorId,
        pendiente,
        cobradoHoy: pagadoHoy > 0,
        montoPendiente,
        pagadoHoy: Math.round(pagadoHoy),
      })
    }
  }

  const porUsuario = []
  for (const u of usuarios) {
    const setRutas = u.rol === 'cobrador' ? (rutasPorCobrador.get(u.id) || new Set()) : null
    const suyos = u.rol === 'owner'
      ? estadoClientes
      : estadoClientes.filter((x) => (x.rutaId && setRutas.has(x.rutaId)) || (!x.rutaId && x.creadoPorId === u.id))

    let pendientes = 0
    let cobradosHoy = 0
    let montoFaltante = 0
    let totalRecaudado = 0
    for (const x of suyos) {
      if (x.pendiente) {
        pendientes++
        montoFaltante += x.montoPendiente
      }
      if (x.cobradoHoy) {
        cobradosHoy++
        totalRecaudado += x.pagadoHoy
      }
    }
    porUsuario.push({
      userId: u.id,
      rol: u.rol,
      pendientes,
      cobradosHoy,
      totalProgramados: pendientes + cobradosHoy,
      montoFaltante: Math.round(montoFaltante),
      totalRecaudado: Math.round(totalRecaudado),
    })
  }

  return { fecha, inicio, fin, country, porUsuario }
}

/**
 * Evalúa tras registrar un pago si el usuario acaba de completar el 100% de
 * sus cobros del día (mínimo 3 clientes cobrados hoy y 0 pendientes).
 * Nunca lanza: diseñado para llamarse fire-and-forget.
 */
export async function verificarMetaDelDiaEnPago({ organizationId, userId, country = 'co' }) {
  try {
    if (!organizationId || !userId) return { enviado: false }
    const { fecha } = horaYDiaLocal(country)
    const { inicio, fin } = getLocalDayRange(fecha, country)
    const clave = `meta-cumplida-${userId}-${fecha}`

    const yaEnviada = await prisma.pushLog.findFirst({
      where: { organizationId, tipo: 'meta_cumplida', clave, createdAt: { gte: inicio, lte: fin } },
      select: { id: true },
    })
    if (yaEnviada) return { enviado: false, motivo: 'ya_enviada' }

    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, country: true, diasSinCobro: true },
    })
    if (!org) return { enviado: false }

    const jornada = await calcularJornadaOrganizacion(org)
    const miEstado = jornada.porUsuario.find((x) => x.userId === userId)
    if (!miEstado) return { enviado: false }

    // Mínimo 3 cobros en la jornada y 0 pendientes para celebrar el 100%.
    if (miEstado.pendientes !== 0 || miEstado.cobradosHoy < 3) {
      return { enviado: false, motivo: 'incompleta' }
    }

    const texto = textoMetaCumplida({
      cobrados: miEstado.cobradosHoy,
      totalRecaudado: miEstado.totalRecaudado,
      country: jornada.country,
    })

    await prisma.pushLog.create({
      data: {
        organizationId,
        tipo: 'meta_cumplida',
        clave,
        titulo: texto.titulo,
        cuerpo: texto.mensaje,
      },
    }).catch(() => {})

    const res = await notificar({
      organizationId,
      para: userId,
      tipo: 'meta_cumplida',
      titulo: texto.titulo,
      mensaje: texto.mensaje,
      href: '/caja',
      datos: { fecha, cobrados: miEstado.cobradosHoy, totalRecaudado: miEstado.totalRecaudado, tag: 'meta-cumplida' },
    })

    return { enviado: res.avisados > 0 }
  } catch (e) {
    console.error('[notificaciones-habito:meta]', e?.message)
    return { enviado: false, error: true }
  }
}

/** Cuenta préstamos activos al día con >= RENOVAR_DESDE% pagado para el resumen semanal. */
export async function contarListosParaRenovar(org) {
  const [festivos, prestamos] = await Promise.all([
    prisma.festivo.findMany({ where: { organizationId: org.id }, select: { fecha: true } }),
    prisma.prestamo.findMany({
      where: { organizationId: org.id, estado: 'activo', esClavo: false },
      select: {
        id: true, estado: true, montoPrestado: true, totalAPagar: true, totalPagado: true,
        abonadoCapital: true, cuotaDiaria: true, frecuencia: true, fechaInicio: true,
        diasPlazo: true, modoInteres: true, diaCobroSemana: true, diaCobroMes: true,
        diaCobroMes2: true, primerCobro: true, interesPorMes: true, diasSinCobro: true,
        proximoCobroManual: true, proximoCobroPorInteres: true, periodosComprados: true,
        interesComprado: true, ...CAMPOS_DEL_REPARTO,
        devengos: { select: { periodo: true, interes: true } },
        cuotasAmortizacion: {
          select: { numeroPeriodo: true, cuotaTotal: true, interes: true, capital: true, pagado: true, interesPagado: true, fechaEsperada: true },
          orderBy: { numeroPeriodo: 'asc' },
        },
        cliente: { select: { diasSinCobro: true, ruta: { select: { diasSinCobro: true } } } },
      },
    }),
  ])

  let count = 0
  for (const p of prestamos) {
    try {
      const pct = calcularPorcentajePagado(p)
      if (pct < RENOVAR_DESDE || pct >= 100) continue
      const diasExcl = obtenerDiasSinCobro(p.cliente, p.cliente?.ruta, org, p)
      const mora = calcularDiasMora(p, diasExcl, festivos)
      if (mora <= 0) count++
    } catch {}
  }
  return count
}
