import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { interesGanado, capitalEnCalle as capitalEnCalleDe } from '@/lib/dinero/reparto'
import {
  interesDelSocioEnPrestamo,
  normalizarPorcentajeSocio,
  resumenCuentaSocio,
} from '@/lib/dinero/socios-cuenta'
import { logActividad } from '@/lib/activity-log'
import { bloquearSiSuscripcionVencida } from '@/lib/suscripcion'
import { PAGOS_DEL_CALCULO } from '@/lib/dinero/pagos-del-calculo'
import { CAMPOS_DEL_REPARTO } from '@/lib/dinero/capital-base'

export async function GET(request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.organizationId) {
      return Response.json({ error: 'No autorizado' }, { status: 401 })
    }
    if (session.user.rol !== 'owner') {
      return Response.json({ error: 'Solo el owner puede ver socios' }, { status: 403 })
    }

    const orgId = session.user.organizationId

    const socios = await prisma.socio.findMany({
      where: { organizationId: orgId },
      include: {
        aportes: { orderBy: { fecha: 'desc' } },
        prestamos: {
          where: { estado: { notIn: ['cancelado', 'pendiente_aprobacion'] }, organizationId: orgId },
          select: {
            id: true,
            montoPrestado: true, ...CAMPOS_DEL_REPARTO,
            tasaInteres: true,
            totalAPagar: true,
            totalPagado: true, abonadoCapital: true,
            estado: true,
            frecuencia: true,
            modoInteres: true, sinPlazo: true,
            socioPorcentaje: true,
            fechaInicio: true,
            cliente: { select: { nombre: true } },
            // Los dos hacen falta para `interesGanado` y `capitalEnCalle`: sin
            // la tabla un decreciente reparte plano, y sin los abonos el
            // capital no baja lo que el prestamista dijo que bajaba.
            /* ⚠ SIN ESTO UN PRÉSTAMO ABIERTO SALE «AL DÍA» SIEMPRE: su mora es el
               interés devengado sin pagar, y un campo que no se pide vale `undefined`
               —no da error, decide en silencio—. Ver lib/dinero/devengar.js. */
            devengos: { select: { periodo: true, interes: true } },
            cuotasAmortizacion: {
              orderBy: { numeroPeriodo: 'asc' },
              select: { numeroPeriodo: true, cuotaTotal: true, interes: true },
            },
            pagos: PAGOS_DEL_CALCULO,
          },
        },
      },
      orderBy: { nombre: 'asc' },
    })

    const result = socios.map((s) => {
      const prestamosActivos = s.prestamos.filter((p) => p.estado === 'activo')
      // Lo que del socio sigue AFUERA, no lo que salio algun dia. Con
      // `Σ montoPrestado` la tarjeta del socio decia que tenia en la calle plata
      // que el cliente ya le habia devuelto.
      const capitalEnCalle = prestamosActivos.reduce((acc, p) => acc + capitalEnCalleDe(p), 0)

      // Misma respuesta que la ficha del socio y que el reparto de utilidades,
      // respetando `socioPorcentaje` por préstamo (null = 100%).
      const prestamosConParte = s.prestamos.map((p) => {
        const interesesCobrados = interesGanado(p)
        return {
          socioPorcentaje: p.socioPorcentaje,
          interesesCobrados,
          interesSocio: interesDelSocioEnPrestamo(interesesCobrados, p.socioPorcentaje),
        }
      })

      const cuenta = resumenCuentaSocio({ aportes: s.aportes, prestamos: prestamosConParte })
      const totalAportes = cuenta.capitalAportado + cuenta.utilidadesAsignadas

      return {
        id: s.id,
        nombre: s.nombre,
        cedula: s.cedula,
        telefono: s.telefono,
        notas: s.notas,
        porcentajeDefault: s.porcentajeDefault ?? null,
        activo: s.activo,
        createdAt: s.createdAt,
        totalAportes,
        capitalAportado: cuenta.capitalAportado,
        utilidadesAsignadas: cuenta.utilidadesAsignadas,
        totalRetiros: cuenta.totalRetirosCapital,
        totalPagosGanancia: cuenta.totalPagosGanancia,
        capitalInvertido: cuenta.capitalInvertido,
        balanceNeto: cuenta.capitalInvertido,
        prestamosActivos: prestamosActivos.length,
        capitalEnCalle: Math.round(capitalEnCalle),
        interesesCobrados: cuenta.interesesPrestamosSocio,
        haGanado: cuenta.haGanado,
        leDebes: cuenta.leDebes,
      }
    })

    return Response.json(result)
  } catch (e) {
    console.error('[GET /api/socios] error:', e)
    return Response.json({ error: 'Error interno del servidor' }, { status: 500 })
  }
}

export async function POST(request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.organizationId) {
      return Response.json({ error: 'No autorizado' }, { status: 401 })
    }
    if (session.user.rol !== 'owner') {
      return Response.json({ error: 'Solo el owner puede crear socios' }, { status: 403 })
    }
    const bloqueoSub = await bloquearSiSuscripcionVencida(session)
    if (bloqueoSub) return bloqueoSub

    const body = await request.json()
    const { nombre, cedula, telefono, notas, porcentajeDefault } = body

    if (!nombre?.trim()) {
      return Response.json({ error: 'El nombre es obligatorio' }, { status: 400 })
    }

    const pctDefault = normalizarPorcentajeSocio(porcentajeDefault)
    const orgId = session.user.organizationId

    if (cedula?.trim()) {
      const existe = await prisma.socio.findFirst({
        where: { organizationId: orgId, cedula: cedula.trim() },
      })
      if (existe) {
        return Response.json({ error: 'Ya existe un socio con esa cédula' }, { status: 400 })
      }
    }

    const socio = await prisma.socio.create({
      data: {
        organizationId: orgId,
        nombre: nombre.trim(),
        cedula: cedula?.trim() || null,
        telefono: telefono?.trim() || null,
        notas: notas?.trim() || null,
        porcentajeDefault: pctDefault,
      },
    })

    logActividad({
      session,
      accion: 'crear_socio',
      entidadTipo: 'socio',
      entidadId: socio.id,
      detalle: `Socio creado: ${socio.nombre}`,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })

    return Response.json(socio, { status: 201 })
  } catch (e) {
    console.error('[POST /api/socios] error:', e)
    return Response.json({ error: 'Error interno del servidor' }, { status: 500 })
  }
}
