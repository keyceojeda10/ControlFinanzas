// app/api/whatsapp/cola/route.js
// Devuelve la cola diaria inteligente del Centro de Cobro WhatsApp:
//   - Cobros de hoy (al día, cuota pendiente hoy)
//   - En mora (con escalado automático suave / firme / crítica)
//   - Listos para renovar (al día, ≥80% pagado)
// Respeta el rol (dueño ve toda la cartera con o sin ruta; cobrador solo sus rutas y clientes propios).

import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import {
  calcularDiasMora,
  calcularSaldoPendiente,
  calcularMontoEnMora,
  tieneCobroPendienteHoy,
  obtenerCuotaPeriodoActual,
  cuotaProximoCobro,
} from '@/lib/calculos'
import { obtenerDiasSinCobro, esHoySinCobro, esHoyFestivo } from '@/lib/dias-sin-cobro'
import { CAMPOS_DEL_REPARTO } from '@/lib/dinero/capital-base'
import { pagosDelCalculoPorPrestamo } from '@/lib/dinero/pagos-del-calculo'
import { porcentajeDe } from '@/lib/recibo-derivados'
import { numerosDeClientes, camposDeNumero } from '@/lib/prestamos/numero'
import { camposDeLaReferencia } from '@/lib/prestamos/referencia'
import { getUtcOffset } from '@/lib/i18n'
import { clasificarColaWhatsApp, fechaHoyBogota } from '@/lib/whatsapp/cola'

const inicioHoy = (country = 'co') => {
  const now = new Date()
  const absOffset = Math.abs(getUtcOffset(country))
  const local = new Date(now.getTime() - absOffset * 60 * 60 * 1000)
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), absOffset, 0, 0, 0))
}

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }

  const { id: userId, organizationId, rol, rutaIds: rutaIdsRaw, country = 'co' } = session.user
  const esCobrador = rol === 'cobrador'
  const rutaIds = rutaIdsRaw ?? []

  const _hoy = inicioHoy(country)
  const _manana = new Date(_hoy.getTime() + 24 * 60 * 60 * 1000)

  const [org, festivos, interesPrevio, clientes] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        nombre: true,
        diasSinCobro: true,
        ocultarSaldoWA: true,
        camposRecibo: true,
      },
    }),
    prisma.festivo.findMany({
      where: { organizationId },
      select: { fecha: true },
    }),
    prisma.evento.findFirst({
      where: { organizationId, evento: 'whatsapp_auto_interes' },
      select: { id: true, createdAt: true },
    }),
    prisma.cliente.findMany({
      where: {
        organizationId,
        estado: { notIn: ['eliminado'] },
        prestamos: { some: { estado: 'activo', esClavo: false } },
        ...(esCobrador
          ? { OR: [{ rutaId: { in: rutaIds } }, { rutaId: null, creadoPorId: userId }] }
          : {}),
      },
      orderBy: [{ ordenRuta: 'asc' }, { nombre: 'asc' }],
      select: {
        id: true,
        nombre: true,
        cedula: true,
        telefono: true,
        direccion: true,
        diasSinCobro: true,
        ruta: {
          select: {
            id: true,
            nombre: true,
            diasSinCobro: true,
            cuentaTransferencia: true,
          },
        },
        prestamos: {
          where: { estado: 'activo', esClavo: false },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            estado: true,
            esClavo: true,
            nota: true,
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
            capitalExtra: true,
            proximoCobroManual: true,
            proximoCobroPorInteres: true,
            periodosComprados: true,
            interesComprado: true,
            ultimoPagoAt: true,
            devengos: { select: { periodo: true, interes: true } },
            cuotasAmortizacion: {
              select: {
                numeroPeriodo: true,
                cuotaTotal: true,
                interes: true,
                capital: true,
                pagado: true,
                interesPagado: true,
                fechaEsperada: true,
              },
              orderBy: { numeroPeriodo: 'asc' },
            },
            pagos: {
              where: { fechaPago: { gte: _hoy, lt: _manana } },
              select: { id: true, montoPagado: true, fechaPago: true, tipo: true },
            },
          },
        },
      },
    }),
  ])

  const todosPrestamoIds = clientes.flatMap((c) => c.prestamos.map((p) => p.id))
  const [delCalculo, numeros] = await Promise.all([
    todosPrestamoIds.length ? pagosDelCalculoPorPrestamo(prisma, todosPrestamoIds) : Promise.resolve(new Map()),
    clientes.length ? numerosDeClientes(prisma, { organizationId, clienteIds: clientes.map((c) => c.id) }) : Promise.resolve(new Map()),
  ])

  const items = []
  for (const c of clientes) {
    const diasExcluidos = obtenerDiasSinCobro(c, c.ruta, org)
    const hoySinCobro = esHoySinCobro(diasExcluidos) || esHoyFestivo(festivos)

    for (const p of c.prestamos) {
      const pagosHoy = p.pagos ?? []
      const pagoHoy = pagosHoy.some((pg) => !['recargo', 'descuento'].includes(pg.tipo) && Number(pg.montoPagado) > 0)
      const pCalc = { ...p, pagos: delCalculo.get(p.id) ?? [] }

      const saldoPendiente = Math.max(0, Math.round(calcularSaldoPendiente(pCalc)))
      if (saldoPendiente <= 0) continue

      const diasMora = calcularDiasMora(pCalc, diasExcluidos, festivos)
      const montoEnMora = diasMora > 0 ? Math.max(0, Math.round(calcularMontoEnMora(pCalc, diasExcluidos, festivos))) : 0
      const cobroPendienteHoy = !hoySinCobro && tieneCobroPendienteHoy(pCalc, diasExcluidos, festivos)
      const cuotaPeriodo = obtenerCuotaPeriodoActual(pCalc) || cuotaProximoCobro(pCalc) || Number(p.cuotaDiaria || 0)
      const cuotaHoy = Math.min(saldoPendiente, Math.max(0, Math.round(cuotaPeriodo)))
      const porcentaje = porcentajeDe({ ...pCalc, saldoPendiente })
      const refNum = camposDeNumero(numeros, c.id, p.id)
      const refCred = camposDeLaReferencia(p)

      items.push({
        cliente: {
          id: c.id,
          nombre: c.nombre,
          cedula: c.cedula,
          telefono: c.telefono,
          direccion: c.direccion,
          ruta: c.ruta ? {
            id: c.ruta.id,
            nombre: c.ruta.nombre,
            cuentaTransferencia: c.ruta.cuentaTransferencia || null,
          } : null,
        },
        prestamo: {
          id: p.id,
          estado: p.estado,
          nota: p.nota || null,
          montoPrestado: p.montoPrestado,
          totalAPagar: p.totalAPagar,
          totalPagado: p.totalPagado,
          cuotaDiaria: p.cuotaDiaria,
          frecuencia: p.frecuencia,
          fechaInicio: p.fechaInicio,
          fechaFin: p.fechaFin,
          diasPlazo: p.diasPlazo,
          modoInteres: p.modoInteres,
          saldoPendiente,
          diasMora,
          montoEnMora,
          ...refNum,
          ...refCred,
        },
        rutaNombre: c.ruta?.nombre || null,
        diasMora,
        montoEnMora,
        cuotaHoy,
        saldoPendiente,
        cobroPendienteHoy,
        pagoHoy,
        porcentaje,
      })
    }
  }

  const cola = clasificarColaWhatsApp(items)

  return Response.json({
    fechaBogota: fechaHoyBogota(),
    orgNombre: org?.nombre || '',
    ocultarSaldoWA: Boolean(org?.ocultarSaldoWA),
    camposRecibo: org?.camposRecibo || null,
    interesAutoRegistrado: Boolean(interesPrevio),
    ...cola,
  })
}
