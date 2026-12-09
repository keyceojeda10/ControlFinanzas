// app/api/cobros-hoy/route.js
// Devuelve todos los clientes pendientes de cobro del dia para el cobrador,
// agregando todas sus rutas en una sola lista plana.

import { getServerSession } from 'next-auth'
import { authOptions }      from '@/lib/auth'
import { prisma }           from '@/lib/prisma'
import { calificacionDe } from '@/lib/calificacion'
import { historialPorCliente } from '@/lib/historial-cliente'
import {
  calcularDiasMora,
  calcularSaldoPendiente,
  calcularMontoParaPonerseAlDia,
  tieneCobroPendienteHoy,
  tienePeriodoEsperadoHoy,
  obtenerCuotaPeriodoActual,
  obtenerProximaCuotaTabla,
  tieneTablaAmortizacion,
  cuotaProximoCobro,
  // La tira de cifras de T03-01.
  calcularCuotasPendientes,
  calcularCuotasEnMora,
} from '@/lib/calculos'
import { obtenerDiasSinCobro, parsearDiasSinCobro, esHoySinCobro, esHoyFestivo } from '@/lib/dias-sin-cobro'
import { getUtcOffset } from '@/lib/i18n'
import { CAMPOS_DEL_REPARTO } from '@/lib/dinero/capital-base'
import { pagosDelCalculoPorPrestamo } from '@/lib/dinero/pagos-del-calculo'
import { faltaDeHoy, tocaDeHoy, cuotaDelPeriodo } from '@/lib/dinero/esperado'
import { numerosDeClientes, camposDeNumero } from '@/lib/prestamos/numero'
import { camposDeLaReferencia } from '@/lib/prestamos/referencia'
import { jsonComprimido } from '@/lib/http/json-comprimido'

function detectarCuotaExtra(prestamo, proximaCuota) {
  if (!proximaCuota || !Array.isArray(prestamo.capitalExtra) || !prestamo.capitalExtra.length) {
    return { cuotaExtraHoy: false, montoCuotaExtra: 0 }
  }
  const periodo = proximaCuota.numeroPeriodo
  const extra = prestamo.capitalExtra.find(e => e.numeroPeriodo === periodo)
  if (!extra || !extra.monto) return { cuotaExtraHoy: false, montoCuotaExtra: 0 }
  return { cuotaExtraHoy: true, montoCuotaExtra: Math.round(extra.monto) }
}

const hoy = (country = 'co') => {
  const now = new Date()
  const absOffset = Math.abs(getUtcOffset(country))
  const col = new Date(now.getTime() - absOffset * 60 * 60 * 1000)
  const y = col.getUTCFullYear(), m = col.getUTCMonth(), d = col.getUTCDate()
  return new Date(Date.UTC(y, m, d, absOffset, 0, 0, 0))
}
const manana = (country = 'co') => {
  const h = hoy(country)
  return new Date(h.getTime() + 24 * 60 * 60 * 1000)
}

export async function GET(request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }

  const { id: userId, organizationId, rol, rutaIds: rutaIdsRaw } = session.user
  const esCobrador = rol === 'cobrador'
  const rutaIds = rutaIdsRaw ?? []

  // Antes esto devolvia 403 "Solo para cobradores" y el comentario decia que
  // los owners usan el dashboard normal. Pero el dashboard NO tiene lista de
  // cobro: esta es la unica pantalla del producto que responde "a quien le
  // cobro hoy", que es la pregunta que abre el dia. Y el 95% de las
  // organizaciones no tiene cobradores: el dueño sale a la calle el mismo.
  //
  // Ademas se consultaba rutas -> clientes, asi que un cliente sin ruta era
  // invisible aunque tuviera cuota hoy. Ahora se parte de los clientes y la
  // ruta es una relacion opcional.
  const _hoy = hoy(), _manana = manana()

  const [org, festivos] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { diasSinCobro: true },
    }),
    prisma.festivo.findMany({
      where: { organizationId },
      select: { fecha: true },
    }),
  ])

  // Cobrador: los clientes de sus rutas, mas los que el mismo creo sin ruta
  // (mismo criterio que /api/clientes y /api/prestamos, para que las tres
  // pantallas muestren el mismo universo).
  // Dueño: todos los clientes de la organizacion, con o sin ruta.
  //
  // pagos: solo los de HOY (filtramos en DB, no en JS) — evita traer meses de
  // historial. Los calculos de mora/saldo usan totalPagado (denormalizado).
  /* El historial de pago de toda la organización, para la estrella. Una sola
     consulta agregada; ver `lib/historial-cliente.js`. */
  const historial = await historialPorCliente(organizationId)

  const clientes = await prisma.cliente.findMany({
    where: {
      organizationId,
      estado: { notIn: ['eliminado'] },
      ...(esCobrador
        ? { OR: [{ rutaId: { in: rutaIds } }, { rutaId: null, creadoPorId: userId }] }
        : {}),
    },
    orderBy: [{ ordenRuta: 'asc' }, { nombre: 'asc' }],
    select: {
      id: true,
      nombre: true,
      cedula: true,
      direccion: true,
      // `referencia` TAMBIEN: son dos campos distintos del cliente y en la
      // practica unos tienen uno y otros el otro. Sin este, la fila de T02-02
      // sale sin el «donde», que en una pantalla para caminar es lo que hace
      // falta. Y no cuesta nada: es un VarChar(100) de la misma fila.
      referencia: true,
      /* La corrección a mano de la estrella. ⚠ Un campo que existe y NO se pide
         vale `undefined`, no da error y quien lo lee decide en silencio: sin
         esto el cobrador vería el color calculado aunque el dueño lo hubiera
         corregido, y la ruta diría una cosa y la lista otra. */
      calificacionManual: true,
      // ── PARA LAS ACCIONES DE LA PARADA ACTUAL (T03-01) ──
      // La lámina le pone WhatsApp y Mapa al primer cobro pendiente, y sin
      // estos tres campos las dos acciones no pueden hacer nada: el botón de
      // WhatsApp mandaría a TODOS a la ficha del cliente en vez de abrir el
      // chat, y el mapa caería siempre en la dirección escrita aunque el
      // cliente tenga su punto marcado. Son tres columnas de la misma fila.
      telefono: true,
      latitud: true,
      longitud: true,
      diasSinCobro: true,
      ruta: { select: { id: true, nombre: true, diasSinCobro: true } },
      prestamos: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          estado: true,
          esClavo: true,
          cuotaDiaria: true,
          montoPrestado: true, interesFinanciado: true, ...CAMPOS_DEL_REPARTO,
          totalAPagar: true,
          totalPagado: true, abonadoCapital: true,
          frecuencia: true,
          fechaInicio: true,
          /* ⚠ `fechaFin` ES EL PLAZO PACTADO, NO EL FINAL DE VERDAD.
          El préstamo se cobra hasta saldar, no hasta que se acabe el
          calendario: un recargo sube la deuda sin mover esta fecha. Por eso
          en la tarjeta se enseña como un TRAMO —«11 jun → 23 sep»— y nunca
          con la palabra «termina», que sería prometer algo que el sistema no
          cumple. Lo pidió el cliente que camina la ruta: «tiene que poderse
          ver la fecha de inicio y la de finalización sin entrar y salir». */
          fechaFin: true,
          diasPlazo: true,
          diaCobroSemana: true,
          diaCobroMes: true,
          primerCobro: true, interesPorMes: true,
          diaCobroMes2: true,
          diasSinCobro: true,
          modoInteres: true,
          capitalExtra: true,
          proximoCobroManual: true, proximoCobroPorInteres: true, periodosComprados: true, interesComprado: true,
          // «Ult. pago 21 jun», la cuarta columna de la tira de T03-01. Es la
          // que dice si el cliente esta frio o si se le vio la semana pasada.
          ultimoPagoAt: true,
          /* ⚠ SIN ESTO UN PRÉSTAMO ABIERTO SALE «AL DÍA» SIEMPRE: su mora es el
             interés devengado sin pagar, y un campo que no se pide vale `undefined`
             —no da error, decide en silencio—. Ver lib/dinero/devengar.js. */
          devengos: { select: { periodo: true, interes: true } },
          cuotasAmortizacion: {
            select: { numeroPeriodo: true, cuotaTotal: true, interes: true, capital: true, pagado: true, interesPagado: true, fechaEsperada: true },
            orderBy: { numeroPeriodo: 'asc' },
          },
          pagos: {
            where: { fechaPago: { gte: _hoy, lt: _manana } },
            select: { id: true, montoPagado: true, fechaPago: true, tipo: true },
          },
        },
      },
    },
  })

  /* ⚠ `p.pagos` TRAE SOLO LOS DE HOY, y el cálculo lo leía igual. Los pagos de
     hoy pasan a `p.pagosHoy`; `p.pagos` queda con lo que lee el cálculo, como
     en el Inicio. Sin esto, un préstamo abierto que pagó el interés ayer salía
     hoy debiéndolo. Ver lib/dinero/pagos-del-calculo.js. */
  const delCalculo = await pagosDelCalculoPorPrestamo(prisma, clientes.flatMap((c) => c.prestamos.map((p) => p.id)))
  for (const c of clientes) {
    for (const p of c.prestamos) { p.pagosHoy = p.pagos; p.pagos = delCalculo.get(p.id) ?? [] }
  }

  let totalClientes = 0
  let totalPendientes = 0
  let totalPagados = 0
  let esperadoHoyTotal = 0
  let recaudadoHoyTotal = 0
  // Lo que les queda de la cuota de hoy a los que siguen debiendo (#63). La
  // misma cuenta que «Falta» en Rutas: lo que pague otro de más no la tapa.
  let faltaHoyTotal = 0

  /* La visita que el cobrador ya dio por cerrada hoy. Misma nota larga que en
     /api/rutas/[id]: NO toca `cobroPendienteHoy`, porque ese campo alimenta el
     esperado del día y el cuadre. Solo cambia dónde sale el cliente en la
     lista y si sigue contando como parada por hacer. */
  const cerradasHoy = await prisma.visitaReagendada.findMany({
    where: {
      organizationId,
      clienteId: { in: clientes.map((c) => c.id) },
      fechaOriginal: { gte: _hoy, lt: _manana },
    },
    select: { clienteId: true, motivo: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  })
  const cierreDeHoy = new Map()
  for (const v of cerradasHoy) if (!cierreDeHoy.has(v.clienteId)) cierreDeHoy.set(v.clienteId, v.motivo)

  // El número de cada crédito dentro de su cliente, el que dicen las plantillas
  // y el comprobante (lib/prestamos/numero.js). Una consulta para todos.
  const numeros = await numerosDeClientes(prisma, { organizationId, clienteIds: clientes.map((c) => c.id) })
  const clientesAgregados = []

  {
    for (const c of clientes) {
      const ruta = c.ruta   // puede ser null: cliente sin ruta asignada
      totalClientes++

      const diasExcluidos = obtenerDiasSinCobro(c, ruta, org)
      const _hoySinCobro = esHoySinCobro(diasExcluidos) || esHoyFestivo(festivos)

      let cuotaCliente = 0
      // `frecuencia` estaba en el `select` de Prisma y no se devolvia, asi
      // que la tarjeta de Cobrar hoy no podia decir de que periodo es la
      // cuota. Es la misma tarjeta que la de la ruta: o lo saben las dos o
      // el mismo cliente se ve distinto en cada pantalla.
      let frecuencia = null
      let pagadoHoy = 0
      let mora = 0
      let montoParaAlDia = 0
      // La tira de cifras de T03-01: Atraso · Cumple · Cuota · Ult. pago.
      // El atraso en plata es `montoParaAlDia`, que ya estaba. Estas tres no.
      let cuotasVencidas = 0
      let cuotasPagadasSum = 0
      /* CUÁNTO LLEVA PAGADO, en plata, sumando sus préstamos activos.
         Es lo que pinta la barra a sangre de la Adenda 5, y NO es lo mismo que
         «cumple»: cumple mira las cuotas que YA vencieron —si va al día con lo
         exigible—, y esto mira el préstamo entero. Un cliente recién prestado
         puede cumplir al 100% llevando pagado el 4%. Los dos acentos de la
         tarjeta solo pueden convivir si dicen cosas distintas. */
      let pagadoAcum = 0
      let totalAcum = 0
      let cuotaDeMayorMora = null
      let ultimoPagoISO = null
      let cobroPendienteHoy = false
      const prestamosActivos = []
      // La HORA del ultimo cobro de hoy y el SALDO total del cliente.
      //
      // T02-02 no borra al cobrado: lo deja tachado en su sitio diciendo
      // «Cobrado 9:06 a. m.». `fechaPago` ya se leia de la base para sumar; solo
      // no se devolvia. Y el saldo hacia falta para el «debe $160.000» de la
      // derecha, que es lo que distingue una cuota de $12.000 sobre una deuda de
      // $160.000 de la misma cuota sobre una de $20.000.
      let ultimoCobroHoy = null
      /* ── ⚠ EL «POTECITO» QUE SE PERDÍA A LOS 10 SEGUNDOS ──────────────────
         Reportado por PRESTA MIL el 20 ago 2026:

           «Desde el administrador fui a eliminar un abono, pero no me da la
            opción. La vez pasada, ahí donde se coloca el abono, ahí aparecía
            un potecito, uno le daba ahí y el abono lo eliminaba.»

         Lo recordaba bien: el aviso de «Deshacer» existe, pero es un toast con
         `setTimeout(…, 10000)`. A los 10 segundos —o al cambiar de pantalla—
         se va, y ya no hay vuelta atrás sin abrir la ficha del préstamo.

         Y el botón de la ficha SÍ le funciona (anula pagos a diario, incluso
         el día que escribió). No faltaba el permiso: faltaba el botón DONDE SE
         COBRA, que es donde uno se da cuenta de que puso mal la cifra.

         Se devuelve el ÚLTIMO pago del día, no todos: deshacer significa
         «quítame lo que acabo de meter», y con varios abonos el último es el
         único predecible. */
      let ultimoPagoHoyId = null
      let saldoCliente = 0
      let faltaHoyCliente = 0
      let pideHoyCliente = 0

      for (const p of c.prestamos) {
        // Los de hoy, filtrados en la consulta (where fechaPago gte/lt).
        const pagosHoy = p.pagosHoy
        const montoPagadoHoy = pagosHoy
          .filter(pg => !['recargo', 'descuento'].includes(pg.tipo))
          .reduce((a, pg) => a + pg.montoPagado, 0)
        pagadoHoy += montoPagadoHoy
        recaudadoHoyTotal += montoPagadoHoy
        for (const pg of pagosHoy) {
          if (['recargo', 'descuento'].includes(pg.tipo)) continue
          if (!ultimoCobroHoy || pg.fechaPago > ultimoCobroHoy) {
            ultimoCobroHoy = pg.fechaPago
            ultimoPagoHoyId = pg.id
          }
        }

        /* «Últ. pago» mira TODOS sus préstamos, no solo los activos (#63). Jhon
           Fredy pagó su préstamo entero hoy, el préstamo se cerró y la tarjeta
           decía «Cobrado 8:29 a. m. · $222.667» con «Últ. pago: nunca». Uno
           anulado no cuenta: su pago ya no existe. */
        if (p.ultimoPagoAt && p.estado !== 'cancelado') {
          const t = new Date(p.ultimoPagoAt).getTime()
          if (!ultimoPagoISO || t > new Date(ultimoPagoISO).getTime()) ultimoPagoISO = p.ultimoPagoAt
        }

        if (p.estado !== 'activo') continue
        if (p.esClavo) {
          const cuotaClavo = tieneTablaAmortizacion(p) ? obtenerCuotaPeriodoActual(p) : p.cuotaDiaria
          const saldoClavo = calcularSaldoPendiente(p)
          const proximaCuotaClavo = tieneTablaAmortizacion(p) ? obtenerProximaCuotaTabla(p) : null
          const extraClavo = detectarCuotaExtra(p, proximaCuotaClavo)
          cuotaCliente += cuotaClavo
          // El clavo TAMBIEN cuenta en lo que el cliente debe. Se le sigue
          // cobrando —su cuota ya entra en `cuotaCliente` dos lineas arriba— asi
          // que dejarlo fuera del saldo diria «debe $80.000» cobrandole sobre
          // $160.000. Un clavo es plata dificil, no plata que no existe.
          saldoCliente += saldoClavo
          prestamosActivos.push({
            id: p.id,
            ...camposDeNumero(numeros, p.id), ...camposDeLaReferencia(p),
            cuotaDiaria: Math.round(cuotaClavo),
            saldoPendiente: Math.round(saldoClavo),
            diasMora: 0,
            modoInteres: p.modoInteres || 'fijo',
            esBalloon: false,
            cuotaNumero: proximaCuotaClavo?.numeroPeriodo ?? null,
            esClavo: true,
            // La hoja de cobro compartida (AtajosCobro), como en la ruta.
            pagadoHoy: montoPagadoHoy > 0,
            montoPagadoHoy: Math.round(montoPagadoHoy),
            montoParaPonerseAlDia: 0,
            frecuencia: p.frecuencia || 'diario',
            ...extraClavo,
          })
          continue
        }

        const diasExcluidosPrestamo = obtenerDiasSinCobro(c, ruta, org, p)
        // cuotaProximoCobro topa la ultima cuota al saldo real (tras abonos/excedentes)
        // y usa la tabla en modos que la tienen. Antes mostraba la cuota fija completa.
        const cuotaReal = cuotaProximoCobro(p)
        cuotaCliente += cuotaReal
        // `varias` cuando no coinciden: rotular con la de uno solo es mentir.
        const suya = p.frecuencia || 'diario'
        frecuencia = frecuencia === null ? suya : (frecuencia === suya ? suya : 'varias')
        /* ⚠ «DE $3.442.901» ERA LA CUOTA DE TODOS LOS PRÉSTAMOS DEL NEGOCIO. Aquí se
           sumaba `cuotaReal` de CADA préstamo activo de CADA cliente, antes del
           filtro de más abajo que decide quién entra en la lista: el avance del día
           se medía contra un techo —«7 %» con un tercio del día cobrado— y no
           coincidía con el inicio ($613.167) ni con Rutas. Es el mismo defecto que
           ya se había corregido en `/api/rutas` («antes sumaba todas las cuotas
           activas e inflaba la cifra») y aquí se quedó.

           Ahora es LA MISMA pregunta con la MISMA regla que el inicio y Rutas: lo
           que el calendario dice que toca cobrar HOY (`tienePeriodoEsperadoHoy` ×
           `cuotaDiaria`). Lo atrasado no entra: son dos números y no se suman
           (`lib/dinero/esperado.js`). Los atrasados siguen en la lista, que es
           donde importan; lo que cambia es contra qué se mide el día. */
        /* ⚠ Y CON LA REGLA DE RUTAS DESDE cf-v1163 (DETALLES-RUTAS #58, #63): la
           cuota de quien hoy DEBE algo o PAGÓ hoy, no la de todo el que tiene
           día de cuota. Por calendario sumaba al cliente adelantado: «de
           $297.500 que toca cobrar» cuando sus dos rutas sumaban $278.100. */
        const _diasSinCobroDelPrestamo = esHoySinCobro(diasExcluidosPrestamo) || esHoyFestivo(festivos)
        const pendienteEste = !_hoySinCobro && tieneCobroPendienteHoy(p, diasExcluidosPrestamo, festivos)
        // Lo que le falta para ponerse al día, una vez: tope de «faltan» (#67) y
        // el «Debe hoy» de la tarjeta.
        const alDia = calcularMontoParaPonerseAlDia(p, diasExcluidosPrestamo, festivos)
        if ((pendienteEste || montoPagadoHoy > 0) && tienePeriodoEsperadoHoy(p, _diasSinCobroDelPrestamo, diasExcluidosPrestamo, festivos)) {
          /* Su cuota sin lo que adelantó antes de hoy, y la del período: la misma
             cuenta de Rutas y del Inicio (`tocaDeHoy`, DETALLES-RUTAS #70). */
          esperadoHoyTotal += tocaDeHoy({ cuota: cuotaDelPeriodo(p), pagadoHoy: montoPagadoHoy, alDia })
          if (pendienteEste) {
            const leFalta = faltaDeHoy({ cuota: cuotaDelPeriodo(p), pagadoHoy: montoPagadoHoy, alDia })
            faltaHoyTotal += leFalta
            faltaHoyCliente += leFalta
          }
        }

        const saldo = calcularSaldoPendiente(p)
        // Lo que el cliente debe EN TOTAL, sumando sus prestamos activos. Es el
        // «debe $160.000» de la derecha en T02-02.
        saldoCliente += saldo
        const moraPrestamo = calcularDiasMora(p, diasExcluidosPrestamo, festivos)
        mora = Math.max(mora, moraPrestamo)
        montoParaAlDia += alDia

        // ── LA TIRA DE CIFRAS DE T03-01: Atraso · Cumple · Cuota · Ult. pago ──
        // El atraso en plata ya lo da `montoParaAlDia`. Faltaban las otras tres.
        //
        // CUMPLIMIENTO: de las cuotas que YA debian estar pagadas, cuantas lo
        // estan. Misma definicion que en /api/clientes — si se cambia alli, se
        // cambia aqui.
        const totalCuotas = tieneTablaAmortizacion(p)
          ? p.cuotasAmortizacion.length
          : (p.cuotaDiaria > 0 ? Math.ceil((p.totalAPagar || 0) / p.cuotaDiaria) : 0)
        const pagadasP = Math.max(0, totalCuotas - calcularCuotasPendientes(p))
        cuotasPagadasSum += pagadasP
        // Los dos campos ya venían en el `select`; solo faltaba sumarlos.
        pagadoAcum += Number(p.totalPagado ?? 0)
        totalAcum += Number(p.totalAPagar ?? 0)
        cuotasVencidas += pagadasP + calcularCuotasEnMora(p, diasExcluidosPrestamo, festivos)
        // «Cuota 13/24». Se queda con la del prestamo mas atrasado, que es el
        // que manda la visita: con dos prestamos, el numero de uno solo mentiria.
        if (totalCuotas > 0 && moraPrestamo >= (cuotaDeMayorMora?.mora ?? -1)) {
          cuotaDeMayorMora = { mora: moraPrestamo, texto: `${Math.min(totalCuotas, pagadasP + 1)}/${totalCuotas}` }
        }
        const proximaCuota = tieneTablaAmortizacion(p) ? obtenerProximaCuotaTabla(p) : null
        const extraInfo = detectarCuotaExtra(p, proximaCuota)
        prestamosActivos.push({
          id: p.id,
          ...camposDeNumero(numeros, p.id), ...camposDeLaReferencia(p),
          cuotaDiaria: Math.round(cuotaReal),
          saldoPendiente: Math.round(saldo),
          diasMora: moraPrestamo,
          modoInteres: p.modoInteres || 'fijo',
          esBalloon: proximaCuota?.esBalloon || false,
          cuotaNumero: proximaCuota?.numeroPeriodo ?? null,
          /* ── PARA EL PLEGADOR DE E07 ──
             Con dos préstamos, la tarjeta abre una lista donde cada uno se
             identifica POR SU FECHA —«del 4 de marzo»—, no como «Préstamo 1»:
             el cliente dice «el de marzo», no «el uno». Y cada uno con su
             barra, así que hace falta cuánto lleva pagado.
             Los tres campos ya venían en el `select`. */
          fechaInicio: p.fechaInicio ?? null,
          // El plazo pactado, para el tramo «11 jun → 23 sept» de la tarjeta.
          fechaFin: p.fechaFin ?? null,
          totalPagado: Number(p.totalPagado ?? 0),
          totalAPagar: Number(p.totalAPagar ?? 0),
          /* ── LA HOJA DE COBRO COMPARTIDA (DETALLES-RUTAS #75, #77) ──
             Cobros de hoy usaba un modal propio que no dejaba cobrar más de una
             cuota (Wilmer no se podía poner al día) y, tras un abono, pedía la
             cuota entera (Yaneth: «$32.000» debiendo $12.000). Ahora usa
             AtajosCobro, la de la ruta, que con estos cuatro campos ofrece «Le
             falta hoy», «Ponerse al día» y «Todo», con las cifras del servidor. */
          pagadoHoy: montoPagadoHoy > 0,
          montoPagadoHoy: Math.round(montoPagadoHoy),
          montoParaPonerseAlDia: Math.round(alDia),
          frecuencia: p.frecuencia || 'diario',
          ...extraInfo,
        })

        // La visita de hoy se cierra con la cuota de hoy (#69): ver app/api/rutas/[id].
        if (pendienteEste) pideHoyCliente += faltaDeHoy({ cuota: cuotaReal, pagadoHoy: montoPagadoHoy, alDia })
      }

      const yaPageHoy = pagadoHoy > 0
      cobroPendienteHoy = pideHoyCliente > 0
      const pendienteHoyCliente = !_hoySinCobro && cobroPendienteHoy
      // El cobro de hoy también es un pago, aunque la fecha del préstamo no
      // se haya movido todavía.
      if (ultimoCobroHoy && (!ultimoPagoISO || ultimoCobroHoy.getTime() > new Date(ultimoPagoISO).getTime())) ultimoPagoISO = ultimoCobroHoy

      if (pendienteHoyCliente) totalPendientes++
      if (yaPageHoy && !pendienteHoyCliente) totalPagados++

      // Solo incluir clientes que tienen cobro hoy (pendiente o pagado)
      if (!pendienteHoyCliente && !yaPageHoy) continue

      clientesAgregados.push({
        id: c.id,
        nombre: c.nombre,
        cedula: c.cedula,
        direccion: c.direccion,
        referencia: c.referencia,
        // ⚠ ESTOS TRES SE PEDÍAN AL `select` Y NO SE DEVOLVÍAN.
        // Los dos botones de la tarjeta dependen de ellos, así que sin ellos
        // caían SIEMPRE en su caso de fallo: WhatsApp abría un chat vacío sin
        // número —o mandaba a la ficha del cliente— y «Mapa» acababa en la
        // lista de rutas. Reportado: «no corresponden a nada de eso».
        telefono: c.telefono,
        latitud: c.latitud,
        longitud: c.longitud,
        rutaId: ruta?.id ?? null,
        rutaNombre: ruta?.nombre ?? 'Sin ruta',
        cuota: cuotaCliente,
        faltaHoy: Math.round(faltaHoyCliente),
        pideHoy: Math.round(pideHoyCliente),
        frecuencia: frecuencia ?? 'diario',
        // Un préstamo dado por perdido. Lo tenía la ruta y aquí no, así que el
        // mismo cliente salía avisado en una pantalla y mudo en la otra —y la
        // tarjeta es la misma—. Sin el aviso se lee como un cliente cualquiera
        // al que se le sigue cobrando normal.
        tieneClavo: (c.prestamos ?? []).some((p) => p.esClavo && p.estado === 'activo'),
        // Cómo ha pagado ANTES, que no es cómo está hoy. Es el dato que el
        // cobrador no tenía en la calle.
        calificacion: calificacionDe({ ...historial.get(c.id), manual: c.calificacionManual }),
        pagoHoy: yaPageHoy,
        // ISO: la hora se formatea en el CLIENTE. Hecho aca saldria en la zona
        // del servidor, y en produccion eso es UTC: «Cobrado 14:06» cuando el
        // cobrador lo hizo a las 9:06.
        cobradoA: ultimoCobroHoy ? ultimoCobroHoy.toISOString() : null,
        montoCobradoHoy: Math.round(pagadoHoy),
        pagoHoyId: ultimoPagoHoyId,
        saldoTotal: Math.round(saldoCliente),
        cobroPendienteHoy: pendienteHoyCliente,
        visitaCerradaHoy: cierreDeHoy.has(c.id),
        motivoCierre: cierreDeHoy.get(c.id) ?? null,
        diasMora: mora,
        montoParaPonerseAlDia: Math.round(montoParaAlDia),
        // La tira de T03-01. `null` cuando no hay nada vencido todavia: un 0%
        // en un cliente recien prestado lo pinta como el peor de la ruta.
        cumplimiento: cuotasVencidas > 0 ? Math.round((cuotasPagadasSum / cuotasVencidas) * 100) : null,
        cuotaTexto: cuotaDeMayorMora?.texto ?? null,
        // Para la barra a sangre de la tarjeta. Acotado a 100: con un recargo
        // el total sube, pero un pago adelantado puede dejar la razón por
        // encima de 1 y una barra al 140% se sale de su pista.
        pagadoPct: totalAcum > 0
          ? Math.max(0, Math.min(100, Math.round((pagadoAcum / totalAcum) * 100)))
          : null,
        ultimoPagoAt: ultimoPagoISO,
        hoySinCobro: _hoySinCobro,
        prestamoActivo: prestamosActivos[0]?.id ?? null,
        prestamosActivos,
        cuotaExtraHoy: prestamosActivos.some(p => p.cuotaExtraHoy),
        montoCuotaExtra: prestamosActivos.reduce((s, p) => s + (p.montoCuotaExtra || 0), 0),
      })
    }
  }

  // Orden: mora primero → pendientes → pagados; dentro de cada grupo por nombre
  clientesAgregados.sort((a, b) => {
    if (a.diasMora > 0 && b.diasMora === 0) return -1
    if (a.diasMora === 0 && b.diasMora > 0) return 1
    if (a.cobroPendienteHoy && !b.cobroPendienteHoy) return -1
    if (!a.cobroPendienteHoy && b.cobroPendienteHoy) return 1
    return a.nombre.localeCompare(b.nombre)
  })

  return jsonComprimido(request, {
    clientes: clientesAgregados,
    resumen: {
      total: totalClientes,
      pendientes: totalPendientes,
      pagados: totalPagados,
      esperadoHoy: Math.round(esperadoHoyTotal),
      faltaHoy: Math.round(faltaHoyTotal),
      recaudadoHoy: Math.round(recaudadoHoyTotal),
    },
    // Los días sin cobro DEL NEGOCIO (0=Dom … 6=Sáb), ya leídos arriba: con ellos la
    // pantalla dice a qué día pasan las cuotas cuando hoy se marca como «no se cobra»
    // (components/cf/HoyNoSeCobra.jsx) sin pedir nada más.
    diasSinCobro: parsearDiasSinCobro(org?.diasSinCobro) ?? [],
  })
}
