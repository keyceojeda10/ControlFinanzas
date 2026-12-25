// app/api/cobradores/[id]/control/route.js
// Control Antifraude GPS + Base real para liquidación de comisiones de un cobrador (#11).
// Solo lectura y solo para dueños (owner).

import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getUtcOffset } from '@/lib/i18n'
import { SIN_ABONO_PREVIO } from '@/lib/dinero/abono-previo'
import { analizarAnomaliasGPS } from '@/lib/cobradores/auditoria-gps'

const VENTANAS_VALIDAS = new Set([1, 7, 15, 30])

function rangoDiasBogota(dias, country = 'co') {
  const now = new Date()
  const absOffset = Math.abs(getUtcOffset(country))
  const local = new Date(now.getTime() - absOffset * 60 * 60 * 1000)
  const inicioHoy = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), absOffset, 0, 0, 0))
  const hasta = new Date(inicioHoy.getTime() + 24 * 60 * 60 * 1000)
  const desde = new Date(inicioHoy.getTime() - Math.max(0, dias - 1) * 24 * 60 * 60 * 1000)
  return { desde, hasta }
}

export async function GET(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  if (session.user.rol !== 'owner') {
    return Response.json({ error: 'Solo el dueño puede ver este control' }, { status: 403 })
  }

  const { id } = await params
  const { organizationId, country = 'co' } = session.user
  const { searchParams } = new URL(request.url)
  const diasRaw = Number(searchParams.get('dias') || 7)
  const dias = VENTANAS_VALIDAS.has(diasRaw) ? diasRaw : 7

  const cobrador = await prisma.user.findFirst({
    where: { id, organizationId, rol: 'cobrador' },
    select: { id: true, nombre: true, telefono: true, activo: true },
  })
  if (!cobrador) {
    return Response.json({ error: 'Cobrador no encontrado' }, { status: 404 })
  }

  const { desde, hasta } = rangoDiasBogota(dias, country)

  const [org, pagos, gastos] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { nombre: true },
    }),
    prisma.pago.findMany({
      where: {
        organizationId,
        cobradorId: id,
        fechaPago: { gte: desde, lt: hasta },
        tipo: { notIn: ['recargo', 'descuento'] },
        ...SIN_ABONO_PREVIO,
      },
      orderBy: { fechaPago: 'desc' },
      select: {
        id: true,
        prestamoId: true,
        montoPagado: true,
        fechaPago: true,
        metodoPago: true,
        latitud: true,
        longitud: true,
        prestamo: {
          select: {
            cliente: {
              select: {
                id: true,
                nombre: true,
                latitud: true,
                longitud: true,
              },
            },
          },
        },
      },
    }),
    prisma.gastoMenor.findMany({
      where: {
        organizationId,
        cobradorId: id,
        estado: 'aprobado',
        fecha: { gte: desde, lt: hasta },
      },
      select: { id: true, monto: true },
    }),
  ])

  const pagosPlanos = pagos.map((p) => ({
    id: p.id,
    prestamoId: p.prestamoId,
    montoPagado: Number(p.montoPagado || 0),
    fechaPago: p.fechaPago,
    metodoPago: p.metodoPago,
    latitud: p.latitud,
    longitud: p.longitud,
    cliente: p.prestamo?.cliente || null,
  }))

  const recaudado = Math.round(pagosPlanos.reduce((s, p) => s + p.montoPagado, 0))
  const gastosAprobados = Math.round(gastos.reduce((s, g) => s + Number(g.monto || 0), 0))
  const auditoria = analizarAnomaliasGPS(pagosPlanos)

  return Response.json({
    cobrador,
    orgNombre: org?.nombre || '',
    periodo: {
      dias,
      desde: desde.toISOString(),
      hasta: hasta.toISOString(),
    },
    metricas: {
      recaudado,
      pagosCount: pagosPlanos.length,
      gastosAprobados,
    },
    auditoria,
  })
}
