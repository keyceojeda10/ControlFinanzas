// app/api/gastos/route.js
import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { logActividad } from '@/lib/activity-log'
import { getCachedMutation, setCachedMutation, buildMutationKey } from '@/lib/mutation-idempotency'
import { getUtcOffset, getLocalDateStr } from '@/lib/i18n'
import { bloquearSiSuscripcionVencida } from '@/lib/suscripcion'
import { notificar, plata } from '@/lib/notificar'
import { registrarMovimientoCapital, asegurarCapital } from '@/lib/capital'
import { rutaDelGasto } from '@/lib/dinero/gasto-ruta'
import { rangoDePeriodo, rangoManual } from '@/lib/reportes/contador'
import { anotadoEnDelId } from '@/lib/gastos'

const DAY_MS = 24 * 60 * 60 * 1000
const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/
const getLocalDate = (country = 'co') => new Date(Date.now() - Math.abs(getUtcOffset(country)) * 60 * 60 * 1000)
const getLocalDateOnly = (country = 'co') => getLocalDateStr(country)
const diasAtrasDesdeHoy = (fechaHoy, fechaObjetivo, country = 'co') => {
  const absOffset = Math.abs(getUtcOffset(country))
  const pad = (n) => String(n).padStart(2, '0')
  const offsetStr = `-${pad(absOffset)}:00`
  const hoy = new Date(fechaHoy + `T00:00:00${offsetStr}`)
  const objetivo = new Date(fechaObjetivo + `T00:00:00${offsetStr}`)
  return Math.floor((hoy - objetivo) / DAY_MS)
}

export async function GET(request) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const { organizationId, rol, id: userId } = session.user
  const { searchParams } = new URL(request.url)
  const fechaParam = searchParams.get('fecha')
  const estadoParam = searchParams.get('estado')
  const cobradorParam = searchParams.get('cobrador')
  const periodoParam = searchParams.get('periodo')

  const where = {
    organizationId,
    ...(rol === 'cobrador' && { cobradorId: userId }),
  }

  // Filtro estado (pendiente | aprobado | rechazado)
  if (estadoParam && ['pendiente', 'aprobado', 'rechazado'].includes(estadoParam)) {
    where.estado = estadoParam
  }

  // Filtro cobrador (solo owner)
  if (rol === 'owner' && cobradorParam) {
    where.cobradorId = cobradorParam
  }

  // Filtro fecha: default = hoy cuando no hay estado, si hay estado y no fecha → todas.
  /* ── `periodo=mes`: EL MES EN CURSO, CORTADO EN LA HORA DEL PAÍS ──
     Lo pide la cabecera de Gastos para «$X aprobados este mes». Antes esa cifra
     sumaba la pestaña abierta —pendientes, aprobados o rechazados— y de todos
     los tiempos: «$25.000 este mes» en Rechazados, plata que nunca salió (QA,
     19 oct 2026, #27). `rangoDePeriodo` es el corte de los informes: el 1 a las
     00:00 de Bogotá, con la aritmética en UTC para que el portátil y el servidor
     digan lo mismo. Se filtra por `fecha`, el día al que pertenece el gasto,
     igual que «gastos del mes» del Inicio (`/api/dashboard/resumen`). */
  /* `desde`/`hasta` (AAAA-MM-DD, ambos): un rango cualquiera, con el corte de
     los informes (`rangoManual`: el último día entra entero). Lo pide Lucas
     para «los gastos de esta semana»: con solo `periodo` caía a hoy y decía
     «no tienes gastos» (examen, 5 dic 2026). */
  const rango = rangoManual(searchParams, Math.abs(getUtcOffset(session.user.country ?? 'co')))
  if (rango) {
    where.fecha = { gte: rango.desde, lt: rango.hasta }
  } else if (periodoParam === 'mes') {
    const { desde, hasta } = rangoDePeriodo('mes', Math.abs(getUtcOffset(session.user.country ?? 'co')))
    where.fecha = { gte: desde, lt: hasta }
  } else if (fechaParam && FECHA_REGEX.test(fechaParam)) {
    const fecha = new Date(fechaParam + 'T00:00:00')
    const fechaInicio = new Date(fecha)
    fechaInicio.setHours(5, 0, 0, 0)
    const fechaFin = new Date(fecha)
    fechaFin.setDate(fechaFin.getDate() + 1)
    fechaFin.setHours(4, 59, 59, 999)
    where.fecha = { gte: fechaInicio, lt: fechaFin }
  } else if (!estadoParam) {
    const hoy = getLocalDateOnly()
    const fecha = new Date(hoy + 'T00:00:00')
    const fechaInicio = new Date(fecha)
    fechaInicio.setHours(5, 0, 0, 0)
    const fechaFin = new Date(fecha)
    fechaFin.setDate(fechaFin.getDate() + 1)
    fechaFin.setHours(4, 59, 59, 999)
    where.fecha = { gte: fechaInicio, lt: fechaFin }
  }

  const gastos = await prisma.gastoMenor.findMany({
    where,
    include: { cobrador: { select: { id: true, nombre: true } } },
    orderBy: { fecha: 'desc' },
  })

  const ahora = new Date()
  const resultado = gastos.map((g) => ({
    id: g.id,
    description: g.description,
    monto: g.monto,
    // El DÍA del gasto (guardado al mediodía): no lleva hora que valga.
    fecha: g.fecha,
    // CUÁNDO SE ANOTÓ, que es la hora que la lista enseña. La tabla no tiene
    // `createdAt`; sale del id. Ver `anotadoEnDelId` (lib/gastos.js).
    anotadoEn: anotadoEnDelId(g.id, g.fecha, ahora),
    estado: g.estado,
    cobradorId: g.cobradorId,
    cobradorNombre: g.cobrador?.nombre,
  }))

  return NextResponse.json(resultado)
}

export async function POST(req) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  if (session.user.rol !== 'cobrador' && session.user.rol !== 'owner') {
    return NextResponse.json({ error: 'No tienes permisos para reportar gastos' }, { status: 403 })
  }
  const bloqueoSub = await bloquearSiSuscripcionVencida(session)
  if (bloqueoSub) return bloqueoSub

  const mutationId = req.headers.get('x-mutation-id')
  const idemKey = mutationId ? buildMutationKey(session, mutationId, 'gasto.create') : null
  if (idemKey) {
    const cached = getCachedMutation(idemKey)
    if (cached) return NextResponse.json(cached)
  }

  if (session.user.rol === 'cobrador') {
    const cobrador = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { puedeReportarGastos: true },
    })
    const puedeReportarGastos = cobrador?.puedeReportarGastos ?? true
    if (!puedeReportarGastos) {
      return NextResponse.json({ error: 'No tienes permiso para reportar gastos menores' }, { status: 403 })
    }
  }

  const body = await req.json()
  const { description, monto, fecha, cobradorId: cobradorIdBody } = body

  if (!description?.trim()) {
    return NextResponse.json({ error: 'La descripción es requerida' }, { status: 400 })
  }
  if (!monto || Number(monto) <= 0) {
    return NextResponse.json({ error: 'El monto debe ser mayor a 0' }, { status: 400 })
  }

  if (fecha != null && (typeof fecha !== 'string' || !FECHA_REGEX.test(fecha))) {
    return NextResponse.json({ error: 'La fecha debe tener formato YYYY-MM-DD' }, { status: 400 })
  }

  const fechaSolicitada = typeof fecha === 'string' && FECHA_REGEX.test(fecha)
    ? fecha
    : getLocalDateOnly()
  const hoyColombia = getLocalDateOnly()
  const diasAtras = diasAtrasDesdeHoy(hoyColombia, fechaSolicitada)

  if (diasAtras < 0) {
    return NextResponse.json({ error: 'No puedes reportar gastos en fechas futuras' }, { status: 400 })
  }
  if (session.user.rol === 'cobrador' && diasAtras > 1) {
    return NextResponse.json({ error: 'Solo puedes reportar gastos de hoy o ayer' }, { status: 403 })
  }

  // El cobrador siempre queda como sí mismo. El owner puede asignar a un cobrador.
  let cobradorIdFinal = null
  if (session.user.rol === 'cobrador') {
    cobradorIdFinal = session.user.id
  } else if (session.user.rol === 'owner' && cobradorIdBody) {
    // Validar que el cobrador pertenezca a la misma organización
    const cobExiste = await prisma.user.findFirst({
      where: { id: cobradorIdBody, organizationId: session.user.organizationId, rol: 'cobrador' },
      select: { id: true },
    })
    if (cobExiste) cobradorIdFinal = cobExiste.id
  }

  /* ⚠ EL GASTO QUE ANOTA EL DUEÑO NACE APROBADO (decisión del dueño, 17 oct
     2026). Quedaba «Pendiente» y él mismo tenía que aprobarlo en Gastos; mientras
     tanto la caja lo contaba y el libro no, y salía «Hoy la cuenta no cierra» por
     un gasto que acababa de anotar (DETALLES-CAJA-Y-CAPITAL #2). Se asienta en el
     capital como al aprobar (`/api/gastos/[id]`), en la misma transacción. Los
     de los cobradores siguen pidiendo aprobación. */
  const loAnotaElDueno = session.user.rol === 'owner'
  const fechaGasto = new Date(fechaSolicitada + 'T12:00:00-05:00')
  // La fila del capital antes de la transacción: dentro, dos a la vez se traban (`asegurarCapital`).
  await asegurarCapital(prisma, session.user.organizationId)
  const gasto = await prisma.$transaction(async (tx) => {
    const creado = await tx.gastoMenor.create({
      data: {
        description: description.trim(),
        monto: Number(monto),
        fecha: fechaGasto,
        cobradorId: cobradorIdFinal,
        organizationId: session.user.organizationId,
        ...(loAnotaElDueno ? { estado: 'aprobado' } : {}),
      },
    })
    if (loAnotaElDueno) {
      await registrarMovimientoCapital(tx, {
        organizationId: session.user.organizationId,
        tipo: 'gasto',
        monto: creado.monto,
        descripcion: `Gasto: ${creado.description}`,
        referenciaId: creado.id,
        referenciaTipo: 'gasto',
        rutaId: await rutaDelGasto(tx, session.user.organizationId, cobradorIdFinal),
        creadoPorId: session.user.id,
        metodoPago: 'efectivo',
        fecha: fechaGasto,
        // La plata ya salió: un gasto no se «saca de la caja» con permiso, se
        // anota. Con la caja en rojo —un tercio de los negocios— la guarda le
        // impediría al dueño anotar sus propios gastos.
        permitirNegativo: true,
      })
    }
    return creado
  })

  logActividad({ session, accion: 'registrar_gasto', entidadTipo: 'gasto', entidadId: gasto.id, detalle: `Gasto $${gasto.monto.toLocaleString('es-CO')} - ${gasto.description}`, ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() })
  /* UN GASTO DE UN COBRADOR NACE «PENDIENTE» Y NADIE SE ENTERABA. El dueño tenía
     que acordarse de entrar a Gastos a aprobarlo, y mientras tanto la caja del
     cobrador no lo descuenta. Ahora avisa, y además sale arriba en la campana
     con su botón de aprobar (`/api/notificaciones/pendientes`). */
  if (session.user.rol === 'cobrador') {
    notificar({
      organizationId: session.user.organizationId, para: 'owners', tipo: 'gasto_por_aprobar',
      titulo: 'Gasto por aprobar',
      mensaje: `${session.user.nombre || 'Un cobrador'} anotó ${plata(gasto.monto)}: ${gasto.description}.`,
      href: '/gastos', datos: { gastoId: gasto.id },
    })
  }

  if (idemKey) setCachedMutation(idemKey, gasto)
  return NextResponse.json(gasto)
}
