// app/api/dashboard/resumen/route.js
import { tocaCobrarEn } from '@/lib/dinero/esperado'
import { NextResponse }     from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions }      from '@/lib/auth'
import { prisma }           from '@/lib/prisma'
import { calcularDiasMora, calcularSaldoPendiente, calcularPatrimonio, calcularCapitalRestante } from '@/lib/calculos'
import { obtenerDiasSinCobro, parsearDiasSinCobro } from '@/lib/dias-sin-cobro'
import { getUtcOffset } from '@/lib/i18n'
import { fraccionInteres } from '@/lib/dinero/reparto'
import { interesCobradoDeLosPrestamos, SELECT_PARA_INTERES } from '@/lib/dinero/interes-cobrado'
import { PAGOS_DEL_CALCULO } from '@/lib/dinero/pagos-del-calculo'
import { CAMPOS_DEL_REPARTO } from '@/lib/dinero/capital-base'
import { SIN_ABONO_PREVIO, prestamosMigrados } from '@/lib/dinero/abono-previo'
import { faltaLaPlataDeHoy, yaDijoSuPlata } from '@/lib/dinero/plata-de-hoy'
import { loDeHoyDelPrestamo } from '@/lib/dinero/esperado'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function getLocalDate(country = 'co') {
  return new Date(Date.now() - Math.abs(getUtcOffset(country)) * 60 * 60 * 1000)
}

export async function GET(request) {
  // `?detalle=1` — lo pide «Tu resumen del día». Añade las LISTAS que respaldan
  // las cifras (quién pagó, a quién le tocaba y no pagó, qué toca mañana). Salen
  // del MISMO bucle y la MISMA regla que las cifras: una lista que contradiga al
  // número de arriba sería peor que no tenerla. El Inicio no lo pide ni lo paga.
  const detalle = (() => { try { return new URL(request.url).searchParams.get('detalle') === '1' } catch { return false } })()
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const orgId = session.user.organizationId
  if (!orgId) return NextResponse.json({ error: 'Sin organización' }, { status: 403 })

  // Cobrador: limitar metricas a clientes/prestamos/pagos de SU ruta
  const esCobrador = session.user.rol === 'cobrador'
  const rutaIdsCobrador = session.user.rutaIds ?? []
  const filtroRutaCliente = esCobrador ? { rutaId: { in: rutaIdsCobrador } } : {}
  /* ⚠ SIN EL ABONO PREVIO: es lo que el cliente ya había pagado antes de pasar
     al sistema, no un cobro del día (decisión de Carlos, 18 oct 2026, la misma
     regla de la caja: lib/dinero/abono-previo.js). Al pasar el cuaderno, una
     cuenta recién creada veía «Recaudado hoy $186.000» (DETALLES-CARTERA #2).
     Va en el filtro común para que lo hereden todas las consultas de pagos. */
  const filtroRutaPagos = esCobrador
    ? { prestamo: { estado: { notIn: ['cancelado', 'pendiente_aprobacion'] }, cliente: { rutaId: { in: rutaIdsCobrador } } }, AND: [SIN_ABONO_PREVIO] }
    : { prestamo: { estado: { notIn: ['cancelado', 'pendiente_aprobacion'] } }, AND: [SIN_ABONO_PREVIO] }

  // Rangos UTC que representan "hoy" y "este mes" en hora Colombia (UTC-5)
  // Colombia midnight = UTC 05:00. Fin del día Colombia = UTC 04:59:59 del día siguiente.
  const country = session.user.country ?? 'co'
  const hoy = getLocalDate(country)
  const y = hoy.getUTCFullYear()
  const m = hoy.getUTCMonth()
  const d = hoy.getUTCDate()
  const inicioDiaUTC = new Date(Date.UTC(y, m, d, 5, 0, 0))
  const finDiaUTC    = new Date(Date.UTC(y, m, d + 1, 4, 59, 59))
  const inicioMes    = new Date(Date.UTC(y, m, 1, 5, 0, 0))
  const finMes       = new Date(Date.UTC(y, m + 1, 1, 4, 59, 59))
  // Rango de ayer Colombia: para comparativos vs ayer
  const inicioAyerUTC = new Date(Date.UTC(y, m, d - 1, 5, 0, 0))
  const finAyerUTC    = new Date(Date.UTC(y, m, d, 4, 59, 59))
  // Corte de ayer a la MISMA hora que llevamos hoy. Comparar la mañana contra
  // el dia completo de ayer siempre da negativo antes del cierre: a las 10am
  // el cartel decia "94% menos que ayer" todos los dias, asi que la alarma
  // sonaba siempre y dejaba de significar algo.
  const msTranscurridosHoy = Math.max(0, Date.now() - inicioDiaUTC.getTime())
  const finAyerMismaHoraUTC = new Date(
    Math.min(inicioAyerUTC.getTime() + msTranscurridosHoy, finAyerUTC.getTime())
  )
  // Rango ultimos 7 dias (incluye hoy) para el sparkline.
  // Antes se traian 30 dias de pagos para alimentar un heatmap que nunca se
  // renderizaba: 23 dias de pagos individuales leidos en CADA carga del
  // dashboard para no pintar nada.
  const inicio7DiasUTC = new Date(Date.UTC(y, m, d - 6, 5, 0, 0))

  const [
    org,
    festivos,
    prestamosActivosDetalle,
    prestamosCompletados,
    pagosHoy,
    pagosMes,
    ultimosPagos,
    rutasActivas,
    capitalRow,
    gastosMesAgg,
    pagosAyer,
    pagosAyerMismaHora,
    pagosHoyPorCobrador,
    prestamosCreadosHoy,
    gastosHoy,
    movimientosHoy,
    clientesSinRutaCount,
    clientesSinPagosLargo,
    pagos7Dias,
    prestamosQueCobraronEsteMes,
  ] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: orgId },
      select: { diasSinCobro: true },
    }),

    prisma.festivo.findMany({
      where: { organizationId: orgId },
      select: { fecha: true },
    }),

    prisma.prestamo.findMany({
      where: {
        organizationId: orgId,
        estado: 'activo',
        esClavo: false,
        cliente: {
          estado: { notIn: ['eliminado', 'inactivo'] },
          ...filtroRutaCliente,
        },
      },
      select: {
        id: true,
        clienteId: true,
        montoPrestado: true, ...CAMPOS_DEL_REPARTO,
        totalAPagar: true,
        cuotaDiaria: true,
        fechaInicio: true,
        diasPlazo: true,
        frecuencia: true,
        estado: true,
        totalPagado: true, abonadoCapital: true,
        ultimoPagoAt: true,
        modoInteres: true,
        proximoCobroManual: true, proximoCobroPorInteres: true, periodosComprados: true, interesComprado: true,
        /* ⚠ LOS CAMPOS DEL DÍA DE COBRO. FALTABAN LOS CINCO, y `tienePeriodoEsperadoHoy`
           los lee: sin `diaCobroSemana`/`diaCobroMes` un semanal que cobra los
           martes o un quincenal de «los 5 y 20» se medía contra su fecha de inicio,
           y sin `primerCobro` se ignoraba el primer cobro pactado. No da error:
           decide mal en silencio. Medido el 19 sep 2026 en doce negocios: en
           cuatro, la lista de Rutas decía que tocaba cobrar MÁS que este inicio
           —imposible, porque el inicio cuenta también a quien no tiene ruta—. La
           pantalla lo enseñaba en la misma página: «de $613.167 que toca cobrar»
           arriba y «Por ruta hoy … de $1.063.167» abajo. */
        diaCobroSemana: true,
        diaCobroMes: true,
        diaCobroMes2: true,
        primerCobro: true, interesPorMes: true,
        diasSinCobro: true,
        sinPlazo: true,
        /* ⚠ SIN ESTO UN PRÉSTAMO ABIERTO SALE «AL DÍA» SIEMPRE: su mora es el
           interés devengado sin pagar, y un campo que no se pide vale `undefined`
           —no da error, decide en silencio—. Ver lib/dinero/devengar.js. */
        devengos: { select: { periodo: true, interes: true } },
        cuotasAmortizacion: {
          orderBy: { numeroPeriodo: 'asc' },
          // `capital` lo necesita calcularCapitalRestante en los modos con tabla.
          select: { numeroPeriodo: true, cuotaTotal: true, capital: true, interes: true, pagado: true, interesPagado: true, fechaEsperada: true },
        },
        /* Los pagos DECLARADOS (capital, intereses) y, en los abiertos, los
           corrientes. Aquí decía «SOLO los abonos a capital», y con eso un abierto
           que paga su interés puntual salía con 210 días de mora y el capital en
           la calle bajaba sin que nadie lo devolviera. Traerlos TODOS costaría
           caro en las carteras grandes. Ver lib/dinero/pagos-del-calculo.js. */
        pagos: PAGOS_DEL_CALCULO,
        cliente: {
          select: {
            id: true,
            nombre: true,
            telefono: true,
            diasSinCobro: true,
            ruta: { select: { id: true, nombre: true, diasSinCobro: true, activo: true } },
          },
        },
      },
    }),

    prisma.prestamo.count({
      where: {
        organizationId: orgId,
        estado: 'completado',
        ...(esCobrador ? { cliente: { rutaId: { in: rutaIdsCobrador } } } : {}),
      },
    }),

    // Pagos de hoy (excluye recargos/descuentos — son ajustes contables, no efectivo)
    prisma.pago.aggregate({
      where: {
        organizationId: orgId,
        fechaPago: {
          gte: inicioDiaUTC,
          lte: finDiaUTC,
        },
        tipo: { notIn: ['recargo', 'descuento'] },
        ...filtroRutaPagos,
      },
      _sum: { montoPagado: true },
      _count: true,
    }),

    // Pagos del mes (excluye recargos/descuentos)
    prisma.pago.aggregate({
      where: {
        organizationId: orgId,
        fechaPago: { gte: inicioMes, lte: finMes },
        tipo: { notIn: ['recargo', 'descuento'] },
        ...filtroRutaPagos,
      },
      _sum: { montoPagado: true },
      _count: true,
    }),

    // Últimos 5 pagos registrados
    prisma.pago.findMany({
      where: { organizationId: orgId, ...filtroRutaPagos },
      orderBy: { fechaPago: 'desc' },
      take: 5,
      select: {
        id: true,
        montoPagado: true,
        fechaPago: true,
        tipo: true,
        prestamo: {
          select: {
            cliente: { select: { nombre: true } },
          },
        },
      },
    }),

    prisma.ruta.count({
      where: {
        organizationId: orgId,
        activo: true,
        ...(esCobrador ? { id: { in: rutaIdsCobrador } } : {}),
      },
    }),

    // Saldo de capital actual (caja disponible). Solo para owner/superadmin.
    esCobrador ? Promise.resolve(null) : prisma.capital.findFirst({
      where: { organizationId: orgId },
      select: { saldo: true },
    }),

    // Gastos del mes. Solo para owner/superadmin.
    //
    // Solo los APROBADOS. Sin este filtro se sumaban tambien los RECHAZADOS
    // ($247.000 en produccion) y los pendientes ($49.000): plata que no salio,
    // bajando la ganancia. Analiticas, capital y «mas» ya filtraban asi, con lo
    // que «gastos del mes» daba dos cifras segun la pantalla.
    esCobrador ? Promise.resolve(null) : prisma.gastoMenor.aggregate({
      where: {
        organizationId: orgId,
        estado: 'aprobado',
        fecha: { gte: inicioMes, lte: finMes },
      },
      _sum: { monto: true },
    }),

    // Pagos de AYER (para comparativo vs hoy)
    prisma.pago.aggregate({
      where: {
        organizationId: orgId,
        fechaPago: { gte: inicioAyerUTC, lte: finAyerUTC },
        tipo: { notIn: ['recargo', 'descuento'] },
        ...filtroRutaPagos,
      },
      _sum: { montoPagado: true },
      _count: true,
    }),

    // Pagos de ayer HASTA LA MISMA HORA que llevamos hoy: es la unica
    // comparacion honesta antes de que termine el dia.
    prisma.pago.aggregate({
      where: {
        organizationId: orgId,
        fechaPago: { gte: inicioAyerUTC, lte: finAyerMismaHoraUTC },
        tipo: { notIn: ['recargo', 'descuento'] },
        ...filtroRutaPagos,
      },
      _sum: { montoPagado: true },
    }),

    // Desglose de pagos de hoy POR COBRADOR (solo owner; cobrador ya ve solo lo suyo)
    esCobrador ? Promise.resolve([]) : prisma.pago.groupBy({
      by: ['cobradorId'],
      where: {
        organizationId: orgId,
        fechaPago: { gte: inicioDiaUTC, lte: finDiaUTC },
        tipo: { notIn: ['recargo', 'descuento'] },
        prestamo: { estado: { notIn: ['cancelado', 'pendiente_aprobacion'] } },
        AND: [SIN_ABONO_PREVIO],
      },
      _sum: { montoPagado: true },
      _count: true,
    }),

    // Préstamos creados hoy (para "lo que pasó hoy")
    prisma.prestamo.findMany({
      where: {
        organizationId: orgId,
        createdAt: { gte: inicioDiaUTC, lte: finDiaUTC },
        ...(esCobrador ? { cliente: { rutaId: { in: rutaIdsCobrador } } } : {}),
      },
      select: {
        id: true,
        montoPrestado: true, ...CAMPOS_DEL_REPARTO,
        totalAPagar: true,
        cliente: { select: { nombre: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),

    // Gastos de hoy. Solo owner.
    //
    // Aqui SI cuenta el pendiente, y es a proposito: es la caja del dia y el
    // cobrador ya saco esa plata de su bolsillo aunque el dueño no la haya
    // revisado. El rechazado no cuenta en ningun sitio: nunca salio.
    esCobrador ? Promise.resolve(null) : prisma.gastoMenor.aggregate({
      where: {
        organizationId: orgId,
        estado: { in: ['pendiente', 'aprobado'] },
        fecha: { gte: inicioDiaUTC, lte: finDiaUTC },
      },
      _sum: { monto: true },
      _count: true,
    }),

    // Movimientos de capital hoy (retiros e inyecciones). Solo owner.
    esCobrador ? Promise.resolve([]) : prisma.movimientoCapital.findMany({
      where: {
        organizationId: orgId,
        createdAt: { gte: inicioDiaUTC, lte: finDiaUTC },
        tipo: { in: ['retiro', 'inyeccion'] },
      },
      select: { tipo: true, monto: true, descripcion: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),

    // Alerta: clientes activos sin ruta asignada. Solo owner.
    esCobrador ? Promise.resolve(0) : prisma.cliente.count({
      where: {
        organizationId: orgId,
        rutaId: null,
        estado: { notIn: ['eliminado', 'inactivo'] },
        prestamos: { some: { estado: 'activo' } },
      },
    }),

    // Alerta: prestamos activos sin pagos hace +7 dias (clientes "abandonados")
    // Usa ultimoPagoAt denormalizado en vez de subqueries every/none sobre pagos
    // (every/none generan dependent subqueries por fila, caros a escala).
    prisma.prestamo.count({
      where: {
        organizationId: orgId,
        estado: 'activo',
        cliente: {
          estado: { notIn: ['eliminado', 'inactivo'] },
          ...filtroRutaCliente,
        },
        // Sin ningún pago: solo si empezó hace más de 7 días (4 dic 2026).
        OR: [
          { ultimoPagoAt: null, fechaInicio: { lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
          { ultimoPagoAt: { lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
        ],
      },
    }),

    // Pagos individuales de los ultimos 30 dias para construir sparkline 7d y heatmap 30d
    prisma.pago.findMany({
      where: {
        organizationId: orgId,
        fechaPago: { gte: inicio7DiasUTC, lte: finDiaUTC },
        tipo: { notIn: ['recargo', 'descuento'] },
        ...filtroRutaPagos,
      },
      select: { montoPagado: true, fechaPago: true },
    }),

    /* Los PRÉSTAMOS que cobraron este mes, con su tabla y su historial de pagos.
     *
     * ⚠ Antes esto traía los pagos sueltos y repartía cada uno por la PROPORCIÓN
     *   del préstamo entero. En un préstamo francés las primeras cuotas son casi
     *   todo interés, así que esa cuenta se queda corta: Miguel Ángel veía
     *   $135.417 aquí y $215.019 en analíticas, el mismo mes. Ver
     *   lib/dinero/interes-cobrado.js.
     *
     * ⚠ Hace falta el historial ENTERO, no solo los pagos del mes: el interés de
     *   un pago depende de por dónde va la tabla, y eso lo dice lo pagado antes.
     *
     * El coste medido es despreciable: el negocio con más movimiento son 43
     * préstamos y 169 filas de cuotas. */
    esCobrador ? Promise.resolve([]) : prisma.prestamo.findMany({
      where: {
        organizationId: orgId,
        estado: { notIn: ['cancelado', 'pendiente_aprobacion'] },
        pagos: {
          some: {
            fechaPago: { gte: inicioMes, lte: finMes },
            tipo: { notIn: ['recargo', 'descuento'] },
          },
        },
      },
      select: SELECT_PARA_INTERES,
    }),
  ])

  const clientesActivos = new Set()
  const clientesMora = new Set()
  let carteraActiva = 0
  let saldoPorCobrar = 0
  // Capital que sigue AFUERA, no el que salio algun dia. Antes esto sumaba
  // `montoPrestado` de cada prestamo activo, o sea el monto original, y nunca
  // bajaba cuando el cliente abonaba: decia "cuanto hay en la calle" mostrando
  // cuanto SALIO a la calle. Medido en produccion, inflaba 15,2% en las 12
  // carteras mas grandes (hasta 37% en una) — $210 millones de mas en total.
  // Dos clientes lo reportaron el mismo dia, uno con el diagnostico exacto:
  // "no descuenta lo que ya le he colocado como pagado".
  let capitalEnCalle = 0
  let cuotaDiariaTotal = 0
  // Meta REAL del dia: solo las cuotas que de verdad vencen HOY segun la
  // frecuencia de cada prestamo, descontando dias sin cobro y festivos.
  // `cuotaDiariaTotal` suma una cuota de CADA prestamo activo, asi que con
  // cartera semanal o quincenal inflaba la meta varias veces: el usuario veia
  // $3.261.868 cuando lo que tocaba cobrar ese dia eran $647.867, y el donut
  // marcaba 1% en vez de 3%. Una meta inalcanzable enseña a ignorar la meta.
  let esperadoHoy = 0
  /* Lo que le queda a cada uno de su cuota de hoy: el «Te faltan» del hero y la
     barra, con la cuenta de Rutas y Cobros de hoy (DETALLES-RUTAS #70). */
  let faltaHoy = 0
  const faltaPorCliente = new Map()
  /* Lo cobrado HOY a cada préstamo (sin el abono previo): con él se sabe quién
     pagó hoy y cuánto de su cuota ya adelantó antes (`loDeHoyDelPrestamo`). */
  /* Lo de hoy de quien no está en una ruta activa: entra en el total de arriba
     y en ninguna fila de «Por ruta hoy», y la suma de las filas no cuadraba con
     el hero ($281.900 contra $296.400 en el negocio de la grabación). Va en su
     propia fila, con su nombre. Solo para quien ve todo el negocio. */
  const sinRutaHoy = { esperadoHoy: 0, faltaHoy: 0, recaudadoHoy: 0, clientes: new Set() }
  const pagadoHoyPorPrestamo = new Map((await prisma.pago.groupBy({
    by: ['prestamoId'],
    where: { organizationId: orgId, fechaPago: { gte: inicioDiaUTC, lte: finDiaUTC }, tipo: { notIn: ['recargo', 'descuento'] }, AND: [SIN_ABONO_PREVIO] },
    _sum: { montoPagado: true },
  })).map((g) => [g.prestamoId, Number(g._sum?.montoPagado) || 0]))
  // Cuanta plata hay ATRAPADA en los prestamos en mora. T02-01 lo pide junto al
  // conteo: «20 de 25 · $3,1M expuestos».
  //
  // El conteo solo no dice el tamano del problema: veinte clientes en mora
  // debiendo $50.000 cada uno es un mal dia, y veinte debiendo $500.000 es el
  // negocio en peligro. Son la misma cifra en la pantalla vieja y dos
  // situaciones distintas.
  let saldoEnMora = 0
  // Cuantos pasan de 30 dias. ESTABA FIJADO A CERO en la respuesta —el campo
  // existia y nunca se calculaba— asi que la fila «N prestamos con mas de 30
  // dias de mora» de T02-01 no podia aparecer nunca.
  let mora30plus = 0
  // ── LOS MONTOS DE CADA ALERTA (T02-07) ──
  // La lamina pone la PLATA al lado de cada fila —«13 prestamos con mas de 30
  // dias de mora · $1.84M»— y hasta ahora solo viajaba el conteo. Sin el monto,
  // las tres filas parecen igual de urgentes: trece prestamos de $50.000 y tres
  // de $2.000.000 se leen igual, y no lo son.
  //
  // Se suman en el MISMO bucle y con `saldoP`, que ya se calcula aqui abajo:
  // hacerlo aparte obligaria a recorrer la cascada de pagos otra vez.
  let mora30Monto = 0
  let sinPagosMonto = 0
  let sinPagos7 = 0
  // ⚠ SIETE DÍAS DE CALENDARIO, NO 7×24 HORAS AL MILISEGUNDO.
  //
  // Decía `new Date(Date.now() - 7*86400000)`: una ventana que se arrastra con
  // el reloj. Medido contra producción, en DIECINUEVE MINUTOS la cifra se movió
  // sola porque los préstamos iban cruzando el borde:
  //
  //     PRESTA MIL        499 → 502 préstamos · $133.986.898 → $134.765.898
  //     PRESTAMOS PEDRO    24 →  25 · $88.386.551 → $91.081.177
  //
  // Comprobado en la base: exactamente 3 y 1 préstamos con su último pago
  // dentro de esos 19 minutos, y $779.000 y $2.694.626. Cuadraba al peso.
  //
  // Un dueño que recarga dos veces ve dos números distintos sin que haya pasado
  // nada, y eso es de lo que más desconfianza genera. Anclado al inicio del día
  // —el mismo `inicioDiaUTC` que ya usa el resto del archivo— la cifra solo
  // cambia cuando cambia el día o cuando alguien paga.
  const hace7dias = new Date(inicioDiaUTC.getTime() - 7 * 24 * 60 * 60 * 1000)
  let renovarMonto = 0
  // A cuantos clientes toca cobrarles hoy. Ver la nota del `.add()` de abajo.
  const clientesConCobroHoy = new Set()
  // Solo con `?detalle=1`: a quién le tocaba hoy y cuánto, y lo mismo para mañana.
  const tocabaHoy = new Map()      // clienteId → { nombre, cuota, diasMora }
  const tocaManana = new Map()     // clienteId → { nombre, cuota }
  const manana = detalle ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null
  let esperadoManana = 0
  const proximosACompletar = []

  // Cachear diasExcluidos por cliente: los prestamos del mismo cliente
  // comparten el calculo. Evita repetirlo cientos de veces en orgs grandes.
  const diasExcluidosCache = new Map()
  const getDiasExcluidos = (cliente) => {
    if (!cliente?.id) return obtenerDiasSinCobro(cliente, cliente?.ruta, org)
    if (!diasExcluidosCache.has(cliente.id)) {
      diasExcluidosCache.set(cliente.id, obtenerDiasSinCobro(cliente, cliente?.ruta, org))
    }
    return diasExcluidosCache.get(cliente.id)
  }

  for (const p of prestamosActivosDetalle) {
    clientesActivos.add(p.clienteId)
    // Cartera activa = totalAPagar (capital + intereses esperados). Lo que va
    // a entrar a la organizacion cuando se cobre todo. NO es saldo pendiente.
    carteraActiva += p.totalAPagar ?? 0
    // Saldo por cobrar = saldo pendiente real (totalAPagar - pagado, sin recargos/descuentos).
    saldoPorCobrar += calcularSaldoPendiente(p)
    // calcularCapitalRestante devuelve null si el prestamo no tiene monto util;
    // ahi el capital vivo es lo mejor que tenemos: el monto prestado.
    capitalEnCalle += calcularCapitalRestante(p, { paraReparto: true }) ?? p.montoPrestado ?? 0
    cuotaDiariaTotal += p.cuotaDiaria ?? 0

    // Misma regla que usa /api/rutas para su esperadoHoy, para que el hero y el
    // bloque "Por ruta hoy" no se contradigan.
    // Si el PRÉSTAMO trae sus propios días sin cobro, mandan sobre los del cliente
    // (misma herencia que Cobros de hoy y la ficha de la ruta): si no, las tres
    // pantallas deciden «hoy toca» con calendarios distintos.
    const _diasExcl = p.diasSinCobro != null
      ? obtenerDiasSinCobro(p.cliente, p.cliente?.ruta, org, p)
      : getDiasExcluidos(p.cliente)
    /* ⚠ LO QUE TOCA HOY, CON LA REGLA DE TODAS LAS PANTALLAS (DETALLES-RUTAS
       #70). Por calendario contaba a Óscar, que tenía cubierto hasta el 27 con
       su abono a capital: «9 cobros · $191.300» aquí y «8 · $171.900» en Cobros
       de hoy. Y la cuota entera de quien ya adelantó. Ver `loDeHoyDelPrestamo`. */
    const hoyEste = loDeHoyDelPrestamo(p, { diasExcluidos: _diasExcl, festivos, pagadoHoy: pagadoHoyPorPrestamo.get(p.id) ?? 0 })
    const sinRutaActiva = !esCobrador && !(p.cliente?.ruta?.id && p.cliente.ruta.activo !== false)
    if (sinRutaActiva) sinRutaHoy.recaudadoHoy += pagadoHoyPorPrestamo.get(p.id) ?? 0
    if (hoyEste.cuenta) {
      esperadoHoy += hoyEste.toca
      faltaHoy += hoyEste.falta
      faltaPorCliente.set(p.clienteId, (faltaPorCliente.get(p.clienteId) ?? 0) + hoyEste.falta)
      if (sinRutaActiva) {
        sinRutaHoy.esperadoHoy += hoyEste.toca
        sinRutaHoy.faltaHoy += hoyEste.falta
        sinRutaHoy.clientes.add(p.clienteId)
      }
      // A CUANTOS toca cobrarles hoy, con la MISMA regla que la plata.
      //
      // Esto faltaba, y era una carencia con consecuencia: el resumen daba
      // `esperadoHoy` (la plata) pero no el conteo, asi que el panel lo pasaba
      // en 0 y el bloque del dia no se pintaba. La alternativa que se descarto
      // —usar `cantidadClientes` de /api/rutas— es el total de la ruta, no los
      // que tocan hoy: habria dicho 68 cobros pendientes habiendo 12.
      //
      // Es un Set de clienteId, no un contador: un cliente con tres prestamos
      // que vencen hoy es UNA visita, no tres.
      clientesConCobroHoy.add(p.clienteId)
      if (detalle) {
        const v = tocabaHoy.get(p.clienteId) ?? { nombre: p.cliente?.nombre ?? 'Cliente', cuota: 0, diasMora: 0 }
        v.cuota += hoyEste.toca
        tocabaHoy.set(p.clienteId, v)
      }
    }
    // MAÑANA, con la función que sabe preguntar por otra fecha (`tocaCobrarEn`),
    // que es la gemela de la de hoy: `esperado-vs-calculos.test.js` las compara.
    if (detalle && !p.esClavo && tocaCobrarEn(p, manana, _diasExcl, festivos)) {
      esperadoManana += p.cuotaDiaria ?? 0
      const v = tocaManana.get(p.clienteId) ?? { nombre: p.cliente?.nombre ?? 'Cliente', cuota: 0 }
      v.cuota += p.cuotaDiaria ?? 0
      tocaManana.set(p.clienteId, v)
    }

    const diasExcluidos = getDiasExcluidos(p.cliente)
    const diasMora = calcularDiasMora(p, diasExcluidos, festivos)
    if (detalle && tocabaHoy.has(p.clienteId)) {
      const v = tocabaHoy.get(p.clienteId)
      v.diasMora = Math.max(v.diasMora, diasMora)
    }
    const estaEnMora = diasMora > 0
    if (estaEnMora) {
      clientesMora.add(p.clienteId)
      // Mas de 30 dias es otra cosa: no es un atraso, es un prestamo que
      // probablemente no vuelve. T02-01 le da su propia fila en «Necesita tu
      // atencion», separada del conteo general de mora.
      if (diasMora > 30) mora30plus += 1
    }

    const saldoP = calcularSaldoPendiente(p)
    // SIN PAGOS HACE +7 DIAS, contado y sumado EN EL MISMO SITIO.
    // El conteo venia de un `count()` aparte cuyo filtro no es identico al de
    // este bucle —aquel no excluye los clavos— asi que el numero y el monto
    // habrian salido de dos reglas distintas. Eso es exactamente el fallo que
    // llevo toda la tanda arreglando: dos preguntas parecidas que se contestan
    // por caminos distintos y se contradicen. Excluir los clavos ademas es mas
    // correcto: un clavo ya esta dado por perdido, no es un cliente abandonado.
    // ⚠ Sin ningún pago cuenta desde que EMPEZÓ, no desde siempre (4 dic 2026):
    // con `!p.ultimoPagoAt` a secas, un préstamo entregado HOY salía como «sin
    // pagos hace más de 7 días». Era lo primero que veía un negocio nuevo tras
    // su primer préstamo, y en los grandes metía en la alerta todo lo prestado
    // en la semana.
    const desdeCuandoSinPagar = p.ultimoPagoAt ?? p.fechaInicio
    if (desdeCuandoSinPagar && new Date(desdeCuandoSinPagar) < hace7dias) {
      sinPagos7 += 1
      sinPagosMonto += saldoP
    }
    // El monto va DESPUES de `saldoP`, por lo mismo que el expuesto de abajo.
    if (estaEnMora && diasMora > 30) mora30Monto += saldoP
    // El saldo expuesto se suma ACA y no arriba porque `saldoP` se calcula en
    // esta linea: hacerlo antes obligaria a llamar dos veces a
    // calcularSaldoPendiente(), que recorre la cascada de pagos del prestamo.
    if (estaEnMora) saldoEnMora += saldoP
    const pctPagado = p.totalAPagar > 0 ? Math.round(((p.totalPagado || 0) / p.totalAPagar) * 100) : 0
    if (pctPagado >= 80 && pctPagado < 100 && saldoP > 0) {
      renovarMonto += saldoP
      const cuotasRest = p.cuotaDiaria > 0 ? Math.ceil(saldoP / p.cuotaDiaria) : 0
      proximosACompletar.push({
        prestamoId: p.id,
        clienteId: p.clienteId,
        clienteNombre: p.cliente?.nombre ?? '—',
        clienteTelefono: p.cliente?.telefono ?? null,
        rutaNombre: p.cliente?.ruta?.nombre ?? null,
        montoPrestado: p.montoPrestado,
        saldoPendiente: Math.round(saldoP),
        porcentaje: pctPagado,
        cuotaDiaria: p.cuotaDiaria,
        cuotasRestantes: cuotasRest,
        alDia: !estaEnMora,
        diasMora,
      })
    }
  }

  // Patrimonio = lo que te deben (saldo real por cobrar) + lo que tienes en caja.
  //
  // NO se restan los gastos del mes: `capital.saldo` YA los descontó. En
  // lib/capital.js el tipo 'gasto' esta en la lista de egresos, asi que todo
  // gasto aprobado ya bajo el saldo. Restarlos aqui otra vez subestimaba el
  // patrimonio exactamente en los gastos del mes, y es el numero por el que el
  // dueño decide si retira utilidades.
  const cajaDisponible = capitalRow?.saldo ?? 0
  /* En negativo y sin haber dicho nunca con cuánta plata trabaja: el Inicio le
     pregunta «¿Cuánta plata tienes hoy para prestar?» en vez de decirle en rojo
     que no le queda caja (lib/dinero/plata-de-hoy.js, DETALLES-CARTERA #2). */
  const faltaPlataDeHoy = !esCobrador && Number(cajaDisponible) < 0
    && faltaLaPlataDeHoy({ saldo: cajaDisponible, yaLaDijo: await yaDijoSuPlata(prisma, orgId) })
  const gastosMes = gastosMesAgg?._sum?.monto ?? 0 // se sigue enviando: la UI lo muestra aparte
  const patrimonio = esCobrador ? null : calcularPatrimonio({ saldoPorCobrar, cajaDisponible })

  // Mapear cobradorIds a nombres para el desglose de hoy
  /* Cobrado = ya no le queda nada de lo de hoy, la regla de Rutas (cf-v1166):
     el abono parcial no es cobro. */
  let clientesCobradosHoy = 0
  for (const id of clientesConCobroHoy) if ((faltaPorCliente.get(id) ?? 0) <= 0) clientesCobradosHoy += 1

  const cobradorIds = (pagosHoyPorCobrador || []).map(g => g.cobradorId).filter(Boolean)
  const cobradores = cobradorIds.length > 0
    ? await prisma.user.findMany({
        where: { id: { in: cobradorIds }, organizationId: orgId },
        select: { id: true, nombre: true },
      })
    : []
  const nombrePorId = new Map(cobradores.map(c => [c.id, c.nombre]))
  const desgloseCobradores = (pagosHoyPorCobrador || [])
    .map(g => ({
      cobradorId: g.cobradorId,
      nombre: g.cobradorId ? (nombrePorId.get(g.cobradorId) || 'Cobrador eliminado') : 'Sin asignar',
      pagos: g._count,
      monto: g._sum?.montoPagado ?? 0,
    }))
    .sort((a, b) => b.monto - a.monto)

  // Totales del dia para "lo que paso hoy"
  /* Los préstamos que se pasaron hoy desde el cuaderno (o la carga masiva) ya
     estaban en la calle: no salió plata hoy (DETALLES-CARTERA #2). */
  const migradosHoy = await prestamosMigrados(prisma, prestamosCreadosHoy.map((p) => p.id))
  const prestamosHoy = prestamosCreadosHoy.filter((p) => !migradosHoy.has(p.id))
  const prestamosHoyMontoTotal = prestamosHoy.reduce((acc, p) => acc + (p.montoPrestado ?? 0), 0)
  const retirosHoyMonto = (movimientosHoy || []).filter(m => m.tipo === 'retiro').reduce((a, m) => a + m.monto, 0)
  const inyeccionesHoyMonto = (movimientosHoy || []).filter(m => m.tipo === 'inyeccion').reduce((a, m) => a + m.monto, 0)
  const gastosHoyMonto = gastosHoy?._sum?.monto ?? 0
  const gastosHoyCount = gastosHoy?._count ?? 0

  // Comparativos vs ayer
  const cobrosAyerMonto = pagosAyer?._sum?.montoPagado ?? 0
  const cobrosAyerCount = pagosAyer?._count ?? 0

  // Interes ganado este mes (proporcional). Solo owner.
  // La fraccion la define lib/dinero/reparto.js, no esta linea.
  // Funciona para prestamos y mercancia (ahi el "interes" es la ganancia
  // = precio venta - costo). El resto del pago es recuperacion de capital.
  //
  // De paso se separa lo de HOY: "recaudado hoy" mezcla dos cosas muy
  // distintas —la plata del prestamista volviendo (capital) y lo que de verdad
  // gano (interes)—. Cobrar $500.000 de capital no es ganar $500.000.
  let interesGanadoMes = null
  let interesGanadoHoy = null
  let capitalRecuperadoHoy = null
  if (!esCobrador) {
    /* La MISMA cuenta que analíticas, de la misma función: con tabla manda la
       tabla, sin tabla manda la proporción. Escrita aparte era como la misma
       ganancia del mismo mes salía distinta según la pantalla. */
    const conPagos = prestamosQueCobraronEsteMes || []
    interesGanadoMes = interesCobradoDeLosPrestamos(conPagos, { desde: inicioMes, hasta: finMes })
    interesGanadoHoy = interesCobradoDeLosPrestamos(conPagos, { desde: inicioDiaUTC, hasta: finMes })
    // El capital de hoy es el resto: lo recaudado hoy menos lo que fue interés.
    let recaudadoHoy = 0
    for (const pr of conPagos) {
      for (const g of (pr.pagos || [])) {
        if (g.fechaPago && g.fechaPago >= inicioDiaUTC && g.fechaPago <= finMes) {
          recaudadoHoy += g.montoPagado ?? 0
        }
      }
    }
    capitalRecuperadoHoy = Math.round(Math.max(0, recaudadoHoy - interesGanadoHoy))
  }

  // Sparkline 7d (de mas viejo a mas reciente, hoy es el ultimo): sparkline7d[6] = hoy
  const sparkline7d = Array(7).fill(0)
  const cobros7d = Array(7).fill(0)
  // Las fechas de esos mismos siete días, en LOCAL (y/m/d ya vienen del país).
  const dias7d = Array.from({ length: 7 }, (_, i) => {
    const f = new Date(Date.UTC(y, m, d - (6 - i)))
    return f.toISOString().slice(0, 10)
  })
  for (const p of pagos7Dias) {
    const fecha = new Date(p.fechaPago)
    const offsetMs = Math.abs(getUtcOffset(country)) * 60 * 60 * 1000
    const fechaCO = new Date(fecha.getTime() - offsetMs)
    const diaCO = Date.UTC(fechaCO.getUTCFullYear(), fechaCO.getUTCMonth(), fechaCO.getUTCDate())
    const hoyCO = Date.UTC(y, m, d)
    const diasAtras = Math.floor((hoyCO - diaCO) / (24 * 60 * 60 * 1000))
    if (diasAtras >= 0 && diasAtras < 7) {
      sparkline7d[6 - diasAtras] += p.montoPagado
      cobros7d[6 - diasAtras] += 1
    }
  }

  /* ── EL DETALLE DEL DÍA (solo con `?detalle=1`) ──────────────────────────
     Las listas que respaldan las cifras de «Tu resumen del día». Dos lecturas
     más —los pagos y los gastos de hoy, con nombre— y nada de plata recalculada:
     «sin cobrar» son los de `clientesConCobroHoy` a los que todavía les falta
     algo de lo de hoy, la misma cuenta de la que sale «N de M cobrados». */
  let detalleDia = null
  if (detalle) {
    const [pagosLista, gastosLista] = await Promise.all([
      prisma.pago.findMany({
        where: { organizationId: orgId, fechaPago: { gte: inicioDiaUTC, lte: finDiaUTC }, tipo: { notIn: ['recargo', 'descuento'] }, ...filtroRutaPagos },
        orderBy: { fechaPago: 'desc' }, take: 300,
        select: {
          id: true, montoPagado: true, fechaPago: true, tipo: true, metodoPago: true, prestamoId: true,
          metodoPagoRef: { select: { nombre: true } },
          cobrador: { select: { nombre: true } },
          prestamo: { select: { clienteId: true, cliente: { select: { nombre: true } } } },
        },
      }),
      esCobrador ? Promise.resolve([]) : prisma.gastoMenor.findMany({
        where: { organizationId: orgId, estado: { in: ['pendiente', 'aprobado'] }, fecha: { gte: inicioDiaUTC, lte: finDiaUTC } },
        orderBy: { monto: 'desc' }, take: 50,
        select: { id: true, description: true, monto: true, estado: true, cobrador: { select: { nombre: true } } },
      }),
    ])
    const enEfectivo = pagosLista.filter((x) => x.metodoPago !== 'transferencia').reduce((n, x) => n + x.montoPagado, 0)
    const hoyCO = Date.UTC(y, m, d)
    detalleDia = {
      pagos: pagosLista.map((x) => ({
        id: x.id, prestamoId: x.prestamoId, clienteId: x.prestamo?.clienteId ?? null,
        cliente: x.prestamo?.cliente?.nombre ?? 'Cliente', monto: Math.round(x.montoPagado),
        hora: x.fechaPago, tipo: x.tipo,
        medio: x.metodoPago === 'transferencia' ? (x.metodoPagoRef?.nombre ?? 'Transferencia') : 'Efectivo',
        cobrador: x.cobrador?.nombre ?? null,
      })),
      // Por dónde entró. «Efectivo» es lo que NO es transferencia: lo que no dice
      // nada es efectivo (ver `entraAlFajo`). Aquí solo se separa por medio; no
      // decide quién lleva la plata encima.
      medios: { efectivo: Math.round(enEfectivo), transferencia: Math.round(pagosLista.reduce((n, x) => n + x.montoPagado, 0) - enEfectivo) },
      // Los que todavía deben algo de lo de hoy: la misma cuenta de «N de M cobrados».
      sinCobrar: [...tocabaHoy.entries()]
        .filter(([id]) => (faltaPorCliente.get(id) ?? 0) > 0)
        .map(([clienteId, v]) => ({ clienteId, nombre: v.nombre, cuota: Math.round(faltaPorCliente.get(clienteId) ?? v.cuota), diasMora: v.diasMora }))
        .sort((a, b) => b.diasMora - a.diasMora || b.cuota - a.cuota),
      manana: {
        monto: Math.round(esperadoManana), clientes: tocaManana.size,
        lista: [...tocaManana.entries()].map(([clienteId, v]) => ({ clienteId, nombre: v.nombre, cuota: Math.round(v.cuota) }))
          .sort((a, b) => b.cuota - a.cuota).slice(0, 40),
      },
      semana: sparkline7d.map((monto, i) => ({
        fecha: new Date(hoyCO - (6 - i) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        monto: Math.round(monto), cobros: cobros7d[i],
      })),
      gastos: gastosLista.map((g) => ({ id: g.id, que: g.description, monto: Math.round(g.monto), pendiente: g.estado === 'pendiente', quien: g.cobrador?.nombre ?? null })),
    }
  }

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    // Los días de la semana que el NEGOCIO no cobra (0=Dom … 6=Sáb; [] si no lo configuró).
    // El aviso de festivos del Inicio lo necesita para no preguntar por un día que el
    // negocio no cobra. Es el de la organización: una ruta, un cliente o un préstamo
    // pueden tener el suyo, pero la pregunta del festivo es del negocio entero.
    diasSinCobro: parsearDiasSinCobro(org?.diasSinCobro) ?? [],
    ...(detalleDia ? { detalleDia } : {}),
    clientes: {
      total:  clientesActivos.size,
      enMora: clientesMora.size,
      // Ver la nota de `saldoEnMora`: el conteo solo no dice el tamano del
      // problema. Veinte clientes debiendo $50.000 y veinte debiendo $500.000
      // son la misma cifra en pantalla y dos situaciones distintas.
      saldoEnMora: Math.round(saldoEnMora),
    },
    prestamos: {
      activos:         prestamosActivosDetalle.length,
      completados:     prestamosCompletados,
      carteraActiva:   carteraActiva,
      saldoPorCobrar:  saldoPorCobrar,
      // Nombre nuevo a proposito: la clave vieja `capitalPrestado` describia el
      // numero viejo. Renombrar obliga a que cualquier consumidor se entere del
      // cambio de significado en vez de heredarlo en silencio.
      capitalEnCalle: capitalEnCalle,
      cuotaDiariaTotal: cuotaDiariaTotal,
      // Lo que de verdad toca cobrar hoy. Es la meta del hero; cuotaDiariaTotal
      // se queda como "suma de cuotas de la cartera" en el bloque Operacion.
      esperadoHoy: Math.round(esperadoHoy),
      // Lo que le queda a cada uno de lo de hoy, sumado (la «Falta» de Rutas).
      faltaHoy: Math.round(faltaHoy),
      // La parte de lo de hoy que no está en ninguna ruta activa: la fila «Sin
      // ruta» de «Por ruta hoy», para que las filas sumen el total de arriba.
      sinRutaHoy: {
        esperadoHoy: Math.round(sinRutaHoy.esperadoHoy),
        faltaHoy: Math.round(sinRutaHoy.faltaHoy),
        recaudadoHoy: Math.round(sinRutaHoy.recaudadoHoy),
        clientes: sinRutaHoy.clientes.size,
      },
      // Cuantos clientes toca visitar hoy, con la MISMA regla que `esperadoHoy`.
      clientesConCobroHoy: clientesConCobroHoy.size,
      // «2 de 15»: de los que tocaban hoy, cuántos YA pagaron. Antes el inicio
      // ponía de numerador el número de PAGOS del día (`cantidadHoy`) sobre un
      // denominador de CLIENTES: con tres pagos de tres clientes decía «3 de 15»
      // mientras la suma de Rutas decía «2 de 15» (uno de los tres no tocaba
      // hoy). Misma definición que `cobradosHoy` en /api/rutas.
      clientesCobradosHoy,
    },
    finanzas: esCobrador ? null : {
      faltaPlataDeHoy,
      cajaDisponible,
      gastosMes,
      patrimonio,
    },
    cobros: {
      hoy:         pagosHoy._sum?.montoPagado    ?? 0,
      cantidadHoy: pagosHoy._count              ?? 0,
      mes:         pagosMes._sum?.montoPagado   ?? 0,
      cantidadMes: pagosMes._count              ?? 0,
      ayer:        cobrosAyerMonto,
      cantidadAyer: cobrosAyerCount,
      // Lo que llevabas ayer a esta misma hora. Es contra esto que tiene
      // sentido comparar el dia en curso.
      ayerAEstaHora: Math.round(pagosAyerMismaHora?._sum?.montoPagado ?? 0),
      interesGanadoMes,
      // De lo cobrado hoy, cuanto fue ganancia real y cuanto capital propio
      // volviendo. Solo owner.
      interesGanadoHoy,
      capitalRecuperadoHoy,
      sparkline7d,
      /* LA FECHA DE CADA BARRA, para que el nombre del día lo sepa el SERVIDOR.
         Sin ella el navegador tenía que derivarlo de su reloj en un efecto, y
         el primer pintado salía con los días en blanco: el «parpadeo» que
         reportó el dueño el 20 sep 2026. Son siete cadenas. */
      dias7d,
      /* CUÁNTOS cobros hubo cada día, no solo cuánto. Sale del MISMO bucle que
         `sparkline7d` —coste cero— y hasta hoy solo viajaba con `?detalle=1`,
         dentro del resumen del día. Lo pide la barra tocada del Inicio: «$228.400»
         a secas no dice si fue un pago grande o quince pequeños. */
      cobros7d,
    },
    rutas: {
      activas: rutasActivas ?? 0,
    },
    ultimosPagos: ultimosPagos.map((p) => ({
      id:         p.id,
      cliente:    p.prestamo.cliente.nombre,
      monto:      p.montoPagado,
      fecha:      p.fechaPago,
      tipo:       p.tipo,
    })),
    // Nuevo: resumen completo del dia (lo que paso hoy)
    actividadHoy: {
      pagos: {
        cantidad: pagosHoy._count ?? 0,
        monto: pagosHoy._sum?.montoPagado ?? 0,
      },
      prestamos: {
        cantidad: prestamosHoy.length,
        monto: prestamosHoyMontoTotal,
        lista: prestamosHoy.slice(0, 5).map(p => ({
          id: p.id,
          cliente: p.cliente?.nombre ?? '—',
          monto: p.montoPrestado,
          totalAPagar: p.totalAPagar,
        })),
      },
      gastos: esCobrador ? null : {
        cantidad: gastosHoyCount,
        monto: gastosHoyMonto,
      },
      retiros: esCobrador ? null : {
        monto: retirosHoyMonto,
      },
      inyecciones: esCobrador ? null : {
        monto: inyeccionesHoyMonto,
      },
      desgloseCobradores: esCobrador ? null : desgloseCobradores,
    },
    alertas: esCobrador ? null : {
      clientesSinRuta: clientesSinRutaCount ?? 0,
      prestamosSinPagosLargo: sinPagos7,
      mora30plus,
      // Los tres montos que la lamina pone a la derecha de cada fila.
      mora30Monto:   Math.round(mora30Monto),
      sinPagosMonto: Math.round(sinPagosMonto),
      renovarMonto:  Math.round(renovarMonto),
      // «5 prestamos listos para renovar»: los que van por encima del 80%. Ya se
      // calculaban para otra cosa; T02-01 les da su fila.
      listosParaRenovar: proximosACompletar.length,
      proximosACompletar: proximosACompletar
        .sort((a, b) => b.porcentaje - a.porcentaje)
        .slice(0, 20),
    },
  }, {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
      'Pragma': 'no-cache',
      'Expires': '0',
    },
  })
}
