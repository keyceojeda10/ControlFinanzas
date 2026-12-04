// app/api/capital/plata-de-hoy — «¿Cuánta plata tienes hoy para prestar?»
// Ver lib/dinero/plata-de-hoy.js (DETALLES-CARTERA #2, decisión de Carlos).
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { logActividad } from '@/lib/activity-log'
import { asegurarCapital, getSaldosPorCuenta } from '@/lib/capital'
import { esSinCuentaConocida } from '@/lib/dinero/sin-repartir'
import {
  anotarPlataDeHoyPorCuenta, cuentasDeLaPlataSonDelNegocio, faltaLaPlataDeHoy, faltaTrasCarga, yaDijoSuPlata, yaPrestoNuevo, fechaCorta, REF_PLATA_DE_HOY,
} from '@/lib/dinero/plata-de-hoy'
import { esAsientoDeMigracion, prestamosMigrados } from '@/lib/dinero/abono-previo'

/* ⚠ DESPUÉS DE PASAR UN CUADERNO SE VUELVE A PREGUNTAR (Carlos, 4 dic 2026,
   opción 1). Quien dijo su plata al abrir la cuenta y después pasó el cuaderno
   quedaba con la caja corta —lo prestado de antes salía otra vez— y como «ya
   la había dicho», nada se lo decía: 48 negocios desde octubre. Con `desde`
   (la hora en que empezó la carga) se suma lo que esa carga movió; si bajó la
   caja y no ha contestado desde entonces, se pregunta otra vez. */
async function laCargaDesde(organizationId, desde) {
  const [movs, contesto] = await Promise.all([
    prisma.movimientoCapital.findMany({
      where: { organizationId, createdAt: { gte: desde }, tipo: { in: ['desembolso', 'recaudo'] }, noMueveCapital: false },
      select: { tipo: true, monto: true, descripcion: true, ajusteArranqueRuta: true, referenciaTipo: true, referenciaId: true },
    }),
    prisma.movimientoCapital.count({ where: { organizationId, referenciaTipo: REF_PLATA_DE_HOY, createdAt: { gte: desde } } }),
  ])
  const migrados = await prestamosMigrados(prisma, movs.filter((m) => m.referenciaTipo === 'prestamo').map((m) => m.referenciaId))
  const neto = movs
    .filter((m) => esAsientoDeMigracion(m, migrados))
    .reduce((a, m) => a + (m.tipo === 'recaudo' ? 1 : -1) * Number(m.monto || 0), 0)
  return { neto: Math.round(neto), contesto: contesto > 0 }
}

// GET [?desde=ISO] — si hay que preguntarle, la caja de ahora y si ya la dijo.
export async function GET(request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) return Response.json({ error: 'No autorizado' }, { status: 401 })
  if (session.user.rol !== 'owner') return Response.json({ falta: false })
  const { organizationId } = session.user
  const desdeTxt = new URL(request.url).searchParams.get('desde')
  const desde = desdeTxt ? new Date(desdeTxt) : null
  const conDesde = !!desde && !Number.isNaN(desde.getTime())
  const [capital, yaLaDijo, carga] = await Promise.all([
    prisma.capital.findUnique({ where: { organizationId }, select: { saldo: true } }),
    yaDijoSuPlata(prisma, organizationId),
    conDesde ? laCargaDesde(organizationId, desde) : null,
  ])
  const saldo = Math.round(Number(capital?.saldo ?? 0))
  const falta = faltaLaPlataDeHoy({ saldo, yaLaDijo })
    || (!!carga && faltaTrasCarga({ netoDeLaCarga: carga.neto, contestoDespues: carga.contesto }))
  // La hoja del préstamo nuevo es solo para el primero (`yaPrestoNuevo`).
  const prestoNuevo = !yaLaDijo && await yaPrestoNuevo(prisma, organizationId)
  // Lo que tiene cada cuenta, para que la pregunta las traiga ya puestas: solo
  // cuando se va a preguntar (Inicio, carga o primer préstamo nuevo).
  const cuentas = (falta || (!yaLaDijo && !prestoNuevo))
    ? (await getSaldosPorCuenta(prisma, organizationId)).filter((c) => !esSinCuentaConocida(c)).map((c) => ({ key: c.key, neto: Math.round(Number(c.neto) || 0) }))
    : []
  return Response.json({ falta, saldo, yaLaDijo, yaPrestoNuevo: prestoNuevo, cuentas })
}

/** Las cuentas que dijo el dueño, juntando una cuenta repetida. null si algo no es un monto. */
function cuentasDichas(body) {
  if (Array.isArray(body?.cuentas) && body.cuentas.length) {
    const juntas = new Map()
    for (const c of body.cuentas) {
      const monto = Number(c?.monto)
      const cuenta = String(c?.cuenta ?? '')
      if (!cuenta || !Number.isFinite(monto) || monto < 0) return null
      juntas.set(cuenta, (juntas.get(cuenta) ?? 0) + monto)
    }
    return [...juntas].map(([cuenta, monto]) => ({ cuenta, monto }))
  }
  const objetivo = Number(body?.monto)
  if (body?.monto == null || !Number.isFinite(objetivo) || objetivo < 0) return null
  return [{ cuenta: 'efectivo', monto: objetivo }]
}

// POST { cuentas: [{ cuenta, monto }] } o { monto } (al efectivo) — deja cada
// cuenta en lo que el dueño tiene hoy y la caja en la suma.
export async function POST(request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) return Response.json({ error: 'No autorizado' }, { status: 401 })
  if (session.user.rol !== 'owner') return Response.json({ error: 'Solo el dueño anota su plata' }, { status: 403 })
  const { organizationId, id: usuarioId } = session.user
  const dice = cuentasDichas(await request.json().catch(() => ({})))
  if (!dice) return Response.json({ error: 'Escribe cuánta plata tienes hoy para prestar' }, { status: 400 })
  if (!(await cuentasDeLaPlataSonDelNegocio(prisma, organizationId, dice))) {
    return Response.json({ error: 'Esa cuenta no es de tu negocio' }, { status: 400 })
  }

  // La fila del capital antes de la transacción (`asegurarCapital`).
  await asegurarCapital(prisma, organizationId)
  const r = await prisma.$transaction(
    (tx) => anotarPlataDeHoyPorCuenta(tx, { organizationId, dice, usuarioId, fecha: fechaCorta(session.user.country) }),
    { timeout: 30000 },
  )

  logActividad({
    session, accion: 'movimiento_capital', entidadTipo: 'capital', entidadId: organizationId,
    detalle: `Plata para prestar hoy: $${r.despues.toLocaleString('es-CO')} en ${dice.length} cuenta${dice.length === 1 ? '' : 's'} (la caja estaba en $${r.antes.toLocaleString('es-CO')})`,
    ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
  })
  return Response.json({ ok: true, saldo: r.despues, asentado: r.asentado })
}
