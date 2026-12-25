import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { logActividad } from '@/lib/activity-log'
import { bloquearSiSuscripcionVencida } from '@/lib/suscripcion'
import { interesGanado, capitalEnCalle as capitalEnCalleDe } from '@/lib/dinero/reparto'
import { interesPagoAPago } from '@/lib/dinero/interes-cobrado'
import { calcularDiasMora } from '@/lib/calculos'
import {
  clasificarMovimientosSocio,
  interesDelSocioEnPrestamo,
  normalizarPorcentajeSocio,
  resumenCuentaSocio,
} from '@/lib/dinero/socios-cuenta'
import { porcentajeParticipacion } from '@/lib/socios'

export async function GET(request, { params }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.organizationId) {
      return Response.json({ error: 'No autorizado' }, { status: 401 })
    }
    if (session.user.rol !== 'owner') {
      return Response.json({ error: 'Solo el owner puede ver socios' }, { status: 403 })
    }

    const { id } = await params
    const orgId = session.user.organizationId

    const socio = await prisma.socio.findFirst({
      where: { id, organizationId: orgId },
      include: {
        aportes: { orderBy: { fecha: 'desc' } },
        prestamos: {
          where: { estado: { notIn: ['cancelado', 'pendiente_aprobacion'] }, organizationId: orgId },
          include: {
            cliente: { select: { nombre: true } },
            pagos: {
              where: { tipo: { notIn: ['descuento', 'recargo'] } },
              select: { montoPagado: true, tipo: true, fechaPago: true },
              orderBy: { fechaPago: 'desc' },
            },
            // Sin la tabla, el interes de un decreciente sale repartido plano y
            // esta pantalla contradice al reparto de utilidades, que si la lee.
            /* ⚠ SIN ESTO UN PRÉSTAMO ABIERTO SALE «AL DÍA» SIEMPRE: su mora es el
               interés devengado sin pagar, y un campo que no se pide vale `undefined`
               —no da error, decide en silencio—. Ver lib/dinero/devengar.js. */
            devengos: { select: { periodo: true, interes: true } },
            cuotasAmortizacion: {
              orderBy: { numeroPeriodo: 'asc' },
              select: { numeroPeriodo: true, cuotaTotal: true, interes: true },
            },
          },
        },
      },
    })

    if (!socio) {
      return Response.json({ error: 'Socio no encontrado' }, { status: 404 })
    }

    // "Cuanto interes ha producido este socio" tenia TRES respuestas: esta, la de
    // la lista (/api/socios) y la del reparto de utilidades — y solo la ultima
    // leia la tabla de amortizacion. Las tres salen ya de lib/dinero/reparto.js.
    const prestamosConInteres = socio.prestamos.map((p) => {
      const interesesTotalesPrestamo = interesGanado(p)
      const interesSocio = interesDelSocioEnPrestamo(interesesTotalesPrestamo, p.socioPorcentaje)
      const factorSocio = (p.socioPorcentaje == null ? 100 : normalizarPorcentajeSocio(p.socioPorcentaje) ?? 100) / 100

      /* El desglose por año sale pago a pago de `interesPagoAPago`, la misma
         cuenta que el informe del contador y el reparto a socios. Aquí había una
         cuarta, a mano, que no sabía de los pagos declarados, del techo del
         préstamo ni de las renovaciones: el año no sumaba lo que decía el total. */
      const enOrden = (p.pagos ?? [])
        .filter(pg => !['recargo', 'descuento'].includes(pg.tipo))
        .slice()
        .sort((a, b) => new Date(a.fechaPago) - new Date(b.fechaPago))

      const interesesPorAnio = {}
      for (const fila of interesPagoAPago({ prestamo: p, cuotas: p.cuotasAmortizacion ?? null, pagos: enOrden })) {
        if (!fila.fecha) continue
        const anio = fila.fecha.getFullYear()
        interesesPorAnio[anio] = (interesesPorAnio[anio] || 0) + fila.interes * factorSocio
      }
      for (const anio of Object.keys(interesesPorAnio)) interesesPorAnio[anio] = Math.round(interesesPorAnio[anio])

      return {
        id: p.id,
        clienteNombre: p.cliente?.nombre,
        montoPrestado: p.montoPrestado,
        tasaInteres: p.tasaInteres,
        totalAPagar: p.totalAPagar,
        totalPagado: p.totalPagado,
        estado: p.estado,
        frecuencia: p.frecuencia,
        modoInteres: p.modoInteres,
        fechaInicio: p.fechaInicio,
        socioPorcentaje: p.socioPorcentaje ?? null,
        interesesTotalesPrestamo,
        interesesCobrados: interesSocio,
        interesSocio,
        interesesPorAnio,
        saldoPendiente: Math.round(p.totalAPagar - (p.totalPagado || 0)),
      }
    })

    const cuenta = resumenCuentaSocio({ aportes: socio.aportes, prestamos: prestamosConInteres })
    const totalAportes = cuenta.capitalAportado + cuenta.utilidadesAsignadas

    // Participación exacta del socio frente al total de capital de socios activos
    const todosSocios = await prisma.socio.findMany({
      where: { organizationId: orgId, activo: true },
      select: { id: true, aportes: { select: { tipo: true, monto: true } } },
    })
    const totalCapitalSocios = todosSocios.reduce(
      (acc, s) => acc + clasificarMovimientosSocio(s.aportes).capitalInvertido,
      0,
    )
    const participacionPct = totalCapitalSocios > 0 && socio.activo
      ? porcentajeParticipacion(cuenta.capitalInvertido, totalCapitalSocios)
      : null

    /* ⚠ Y «CUÁNTO TIENE ESTE SOCIO EN LA CALLE» TENÍA DOS.
     *
     * Es el mismo cuento del interés que cuenta el comentario de arriba, con el
     * capital: la lista (`/api/socios`) ya lo arregló y esta ficha se quedó
     * sumando `montoPrestado` de TODOS los préstamos no cancelados — incluidos
     * los ya pagados y por su monto original.
     *
     * El comentario de la lista describe literalmente el fallo que seguía aquí:
     * «lo que del socio sigue AFUERA, no lo que salió algún día; con
     * `Σ montoPrestado` la tarjeta decía que tenía en la calle plata que el
     * cliente ya le había devuelto».
     *
     * Medido en producción el 27 ago 2026: 2 socios, 35 préstamos, la ficha
     * inflaba $4.533.334. Uno tiene sus DOS préstamos pagados y su ficha decía
     * $1.800.000 en la calle donde su tarjeta decía $0.
     *
     * Se calcula aquí y no en la pantalla para que haya UNA cuenta, que es lo
     * que ya se hizo con el interés. */
    const activos = socio.prestamos.filter((p) => p.estado === 'activo')
    const capitalEnCalle = Math.round(activos.reduce((acc, p) => acc + capitalEnCalleDe(p), 0))

    /* ⚠ Y «CUÁNTO TIENE EN MORA» DECÍA CERO SIEMPRE.
     *
     * La pantalla filtraba por `p.diasMora > 0` y este API NUNCA ha devuelto
     * `diasMora`: `undefined ?? 0` es 0, el filtro deja la lista vacía y la
     * tarjeta escribe «$0 en mora» tenga lo que tenga. No revienta, no avisa —
     * es la trampa del campo que no se pide, con el socio mirando la cifra.
     *
     * Va con el capital VIVO, no con `montoPrestado`, para que las dos cifras
     * de la misma tarjeta se puedan comparar: con el monto original «en mora»
     * podía salir MAYOR que «en la calle», que no significa nada. */
    const capitalEnMora = Math.round(
      activos
        .filter((p) => calcularDiasMora(p) > 0)
        .reduce((acc, p) => acc + capitalEnCalleDe(p), 0),
    )

    return Response.json({
      id: socio.id,
      nombre: socio.nombre,
      cedula: socio.cedula,
      telefono: socio.telefono,
      notas: socio.notas,
      porcentajeDefault: socio.porcentajeDefault ?? null,
      activo: socio.activo,
      createdAt: socio.createdAt,
      totalAportes: Math.round(totalAportes),
      capitalAportado: cuenta.capitalAportado,
      utilidadesAsignadas: cuenta.utilidadesAsignadas,
      totalRetiros: cuenta.totalRetirosCapital,
      totalPagosGanancia: cuenta.totalPagosGanancia,
      capitalInvertido: cuenta.capitalInvertido,
      balanceNeto: cuenta.capitalInvertido,
      interesesCobrados: cuenta.interesesPrestamosSocio,
      haGanado: cuenta.haGanado,
      leDebes: cuenta.leDebes,
      participacionPct,
      capitalEnCalle,
      capitalEnMora,
      aportes: socio.aportes,
      prestamos: prestamosConInteres,
    })
  } catch (e) {
    console.error('[GET /api/socios/[id]] error:', e)
    return Response.json({ error: 'Error interno del servidor' }, { status: 500 })
  }
}

export async function PATCH(request, { params }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.organizationId) {
      return Response.json({ error: 'No autorizado' }, { status: 401 })
    }
    if (session.user.rol !== 'owner') {
      return Response.json({ error: 'Solo el owner puede editar socios' }, { status: 403 })
    }
    const bloqueoSub = await bloquearSiSuscripcionVencida(session)
    if (bloqueoSub) return bloqueoSub

    const { id } = await params
    const orgId = session.user.organizationId
    const body = await request.json()

    const socio = await prisma.socio.findFirst({
      where: { id, organizationId: orgId },
    })
    if (!socio) {
      return Response.json({ error: 'Socio no encontrado' }, { status: 404 })
    }

    const data = {}
    if (typeof body.nombre === 'string') data.nombre = body.nombre.trim()
    if (body.cedula !== undefined) {
      const nuevaCedula = typeof body.cedula === 'string' ? body.cedula.trim() : null
      if (nuevaCedula && nuevaCedula !== socio.cedula) {
        const existe = await prisma.socio.findFirst({
          where: { organizationId: orgId, cedula: nuevaCedula, id: { not: id } },
        })
        if (existe) {
          return Response.json({ error: 'Ya existe un socio con esa cédula' }, { status: 400 })
        }
      }
      data.cedula = nuevaCedula || null
    }
    if (body.telefono !== undefined) data.telefono = typeof body.telefono === 'string' ? body.telefono.trim() || null : null
    if (body.notas !== undefined) data.notas = typeof body.notas === 'string' ? body.notas.trim() || null : null
    if (body.porcentajeDefault !== undefined) data.porcentajeDefault = normalizarPorcentajeSocio(body.porcentajeDefault)
    if (body.activo !== undefined) data.activo = Boolean(body.activo)

    const actualizado = await prisma.socio.update({ where: { id }, data })

    logActividad({
      session,
      accion: 'editar_socio',
      entidadTipo: 'socio',
      entidadId: id,
      detalle: `Socio editado: ${actualizado.nombre}`,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })

    return Response.json(actualizado)
  } catch (e) {
    console.error('[PATCH /api/socios/[id]] error:', e)
    return Response.json({ error: 'Error interno del servidor' }, { status: 500 })
  }
}

export async function DELETE(request, { params }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.organizationId) {
      return Response.json({ error: 'No autorizado' }, { status: 401 })
    }
    if (session.user.rol !== 'owner') {
      return Response.json({ error: 'Solo el owner puede eliminar socios' }, { status: 403 })
    }

    const { id } = await params
    const orgId = session.user.organizationId

    const socio = await prisma.socio.findFirst({
      where: { id, organizationId: orgId },
      include: {
        prestamos: {
          where: { estado: { in: ['activo', 'completado'] } },
          select: { id: true, estado: true },
        },
      },
    })
    if (!socio) {
      return Response.json({ error: 'Socio no encontrado' }, { status: 404 })
    }
    const activos = socio.prestamos.filter((p) => p.estado === 'activo')
    if (activos.length > 0) {
      return Response.json({ error: 'No se puede eliminar un socio con prestamos activos' }, { status: 400 })
    }
    const completados = socio.prestamos.filter((p) => p.estado === 'completado')
    if (completados.length > 0) {
      return Response.json({ error: 'Este socio tiene prestamos completados. Si lo eliminas se pierde el historial de intereses. Desactivalo en vez de eliminarlo.' }, { status: 400 })
    }

    await prisma.$transaction([
      prisma.prestamo.updateMany({ where: { socioId: id }, data: { socioId: null, socioPorcentaje: null } }),
      prisma.aporteSocio.deleteMany({ where: { socioId: id } }),
      prisma.socio.delete({ where: { id } }),
    ])

    logActividad({
      session,
      accion: 'eliminar_socio',
      entidadTipo: 'socio',
      entidadId: id,
      detalle: `Socio eliminado: ${socio.nombre}`,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })

    return Response.json({ ok: true })
  } catch (e) {
    console.error('[DELETE /api/socios/[id]] error:', e)
    return Response.json({ error: 'Error interno del servidor' }, { status: 500 })
  }
}
