// app/api/prestamos/route.js

import { PAGOS_DEL_CALCULO } from '@/lib/dinero/pagos-del-calculo'
import { renovacionesDe } from '@/lib/prestamos/renovaciones'
import { getServerSession }    from 'next-auth'
import { authOptions }         from '@/lib/auth'
import { prisma }              from '@/lib/prisma'
import { primerCobroElegido, primerCorteMesCompleto } from '@/lib/dinero/calendario'
import {
  fechaDePeriodo,
  calcularPrestamo,
  calcularDiasMora,
  calcularMontoEnMora,
  calcularSaldoPendiente,
  calcularPorcentajePagado,
  calcularCapitalRestante,
  calcularProximoCobro,
  calcularCuotasPendientes,
  tieneTablaAmortizacion,
  pagoHoy,
  prestamoDevuelveMenosDeLoPrestado,
  mensajePrestamoConPerdida,
} from '@/lib/calculos'
import { obtenerDiasSinCobro } from '@/lib/dias-sin-cobro'
import { tocaCobrarEn } from '@/lib/dinero/esperado'
import { registrarMovimientoCapital, asegurarCapital } from '@/lib/capital'
import { anotarPlataDeHoyPorCuenta, yaDijoSuPlata, yaPrestoNuevo, fechaCorta, cuentasDeLaPlataSonDelNegocio } from '@/lib/dinero/plata-de-hoy'
import { logActividad } from '@/lib/activity-log'
import { trackEvent } from '@/lib/analytics'
import { refrescarTotalesPrestamo } from '@/lib/prisma-pago-helpers'
import { devengarAlCrear, asentarPeriodoPagadoAlCrear } from '@/lib/dinero/devengar'
import { TIPOS_ABONO_PREVIO, sePreguntaElTipo, NOTA_ABONO_PREVIO_MANUAL, NOTA_INTERES_YA_COBRADO } from '@/lib/dinero/abono-previo'
import { evaluarCorreccion, MARCA_CORREGIDO, PREFIJO_CORRECCION, TEXTO_REEMPLAZADO } from '@/lib/dinero/corregir-prestamo'
import { borradosParaReemplazar, ajusteDelReemplazo } from '@/lib/dinero/reemplazo-borrado'
import { limpiarNota } from '@/lib/prestamos/nota'
import { devengosPendientes, periodoEnCursoAbierto } from '@/lib/calculos'
import { getLocalDateStr, inicioDelDiaLocal, getLocalDayRange } from '@/lib/i18n'
import { bloquearSiSuscripcionVencida } from '@/lib/suscripcion'
import { normalizarPorcentajeSocio } from '@/lib/dinero/socios-cuenta'
import { rutaPermitida } from '@/lib/limites-plan'
import { notificar, plata } from '@/lib/notificar'
import { numerosDeClientes, camposDeNumero } from '@/lib/prestamos/numero'
import { perdidosDelCliente, textoClienteEnPerdidos } from '@/lib/dinero/cliente-en-perdidos'
import { chocanEnLaRuta } from '@/lib/clientes/misma-persona'
import { seguroADescontar, marcaSeguroDescontado, ERROR_SEGURO_EXCEDE } from '@/lib/dinero/seguro'
import { situacionParaPrestar, textoNecesitaPermiso } from '@/lib/dinero/permiso-prestamo'
import { jsonComprimido } from '@/lib/http/json-comprimido'
import { prestamoYaCreado } from '@/lib/prestamos/ya-creado'

// ─── GET /api/prestamos ─────────────────────────────────────────
export async function GET(request) {
  try {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }

  const { organizationId, rol, rutaIds = [] } = session.user
  const { searchParams } = new URL(request.url)
  const clienteId = searchParams.get('clienteId')
  const estado    = searchParams.get('estado')
  const frecuenciaRaw = searchParams.get('frecuencia')
  const frecuencia = ['diario', 'semanal', 'quincenal', 'mensual'].includes(frecuenciaRaw) ? frecuenciaRaw : null
  const buscar    = searchParams.get('buscar')?.trim()
  const rutaId    = searchParams.get('rutaId')
  // Los de clientes sin ruta (no son de ningún cobrador). Al cobrador no aplica.
  const sinRuta   = searchParams.get('sinRuta') === '1'
  const creadoPorId = searchParams.get('creadoPorId')
  const renovacion = searchParams.get('renovacion') // 'si' | 'no' | null
  const modoInteres = searchParams.get('modoInteres')
  // Prestamos activos sin pagos hace N dias. Existe para que la alerta
  // "N prestamos sin pagos hace mas de 7 dias" del dashboard tenga a donde
  // llevar: antes enlazaba a /prestamos pelado y caias al listado completo.
  // Dos filtros que YO ya enlazaba desde el panel («N prestamos con mas de 30
  // dias de mora» y «N listos para renovar») y que el endpoint NO entendia: los
  // enlaces existian y no filtraban nada. Cuarta vez el patron del control
  // muerto, esta vez de mi propia mano y en la misma sesion.
  const diasMoraMinRaw = Number(searchParams.get('diasMoraMin'))
  const diasMoraMin = Number.isFinite(diasMoraMinRaw) && diasMoraMinRaw > 0
    ? Math.min(diasMoraMinRaw, 3650)
    : null
  const listosRenovar = searchParams.get('listosRenovar') === '1'
  /* «NI UN PESO»: lleva más de un mes fuera y no ha entrado un solo abono.
     NO es lo mismo que «en mora» —un mensual de 20 días todavía no está en
     mora y ya lleva 20 días sin dar nada— y es donde está la plata quieta:
     medido el 27 ago 2026, 1.054 préstamos vivos por $1.176.809.287. */
  const niUnPeso = searchParams.get('niUnPeso') === '1'

  const sinPagosDiasRaw = Number(searchParams.get('sinPagosDias'))
  const sinPagosDias = Number.isFinite(sinPagosDiasRaw) && sinPagosDiasRaw > 0
    ? Math.min(sinPagosDiasRaw, 365)
    : null
  const page      = searchParams.get('page') ? Number(searchParams.get('page')) : null
  const limit     = Math.min(Number(searchParams.get('limit')) || 50, 100)
  // "En mora" no es un estado en BD: sale de calcularDiasMora, que corre en JS
  // (depende de dias sin cobro, festivos y la tabla de amortizacion). Antes la
  // lista pedia una PAGINA de activos y filtraba por mora en el navegador, asi
  // que solo veias los morosos que cayeran en esa pagina: con 97 prestamos en 2
  // paginas, los de la pagina 2 eran invisibles — y el contador, calculado sobre
  // el mismo arreglo ya filtrado, mentia igual. Con soloMora el filtro se evalua
  // en el server sobre TODOS los activos y despues se pagina el resultado.
  const soloMora  = searchParams.get('soloMora') === '1'

  /* ── LOS DOS QUE FALTABAN ────────────────────────────────────────────────
     Reportados por el dueño: «no hay un filtro claro para los préstamos clavos
     dentro del apartado de préstamos […] tampoco hay un filtro claro de nuevos
     préstamos». No estaban ni escondidos: no existían.

     Los dos son columnas, así que se filtran en SQL y la paginación sigue
     siendo cierta.

     ── ⚠ «DE HOY» ES LA JORNADA, NO UNA VENTANA DE 24 HORAS ──
     Lo escribí primero a 24 horas —la misma definición que la pastilla «Nuevo»
     de la tarjeta— y el dueño lo cuestionó. Tiene razón, y el motivo es de
     cuadre, no de gusto:

     TODO lo demás de esta app es un día —la caja, el cierre, «recaudado hoy»,
     «cobrar hoy»— y todos corren de 05:00Z a 05:00Z. Con una ventana móvil, a
     las 9 de la mañana el filtro enseñaría desde las 9 de ayer: preguntas
     «¿cuántos préstamos salieron hoy?», el filtro dice 7 y la caja dice 5
     desembolsos. Dos números para lo mismo, que en esta app ya ha costado caro.

     La PASTILLA de la tarjeta se queda en 24 horas a propósito, y por eso el
     chip se llama «De hoy» y no «Nuevos»: la pastilla dice «recién creado» —ahí
     manda que dure lo mismo para todos, o uno metido a las 23:50 deja de ser
     nuevo diez minutos después— y el chip dice «entró en esta jornada». Son dos
     preguntas distintas y el nombre lo dice. */
  const soloClavos = searchParams.get('clavo') === '1'
  const soloNuevos = searchParams.get('nuevos') === '1'

  /* ══ LOS QUE VENCEN PRONTO ═══════════════════════════════════════════════
   *
   * Pedido por Miguel Ángel (Préstamos Rincón) por el banner de sugerencias:
   *
   *   «Los filtros que más se usan son los de próximos a vencer, bien sea en 5
   *    días o 10 días. Esta aplicación no tiene ese filtro, tiene otros pero no
   *    son los adecuados. O que automáticamente los primeros préstamos en la
   *    lista sean los más cercanos a vencer.»
   *
   * Tenía razón: los chips eran Todos · Pendientes · Activos · En mora ·
   * Renovar · Perdidos · De hoy · Completados · Cancelados. Ninguno contesta
   * «¿a quién tengo que llamar esta semana?».
   *
   * ⚠ SIN LOS QUE YA ESTÁN EN MORA. Vencido no es «por vencer», y «En mora» es
   *   el chip de al lado: si los dos trajeran lo mismo, uno de los dos sobra.
   *   Aquí se contesta lo que todavía se puede evitar.
   *
   * La fecha sale de `calcularProximoCobro`, que es la única que manda en toda
   * la app — la misma que pinta la ficha y la que agrupa la ruta. */
  /* ── A QUIÉN LE TOCA COBRAR, Y CUÁNDO ──────────────────────────────────
   *
   * `porVencer=N` = «los que vencen de aquí a N días». Estaba, pero solo
   * aceptaba 5 y 10, y solo se ofrecían esos dos chips.
   *
   * El dueño lo pidió más ancho: «si el cliente quiere saber a quién le toca
   * cobrar mañana, o en un rango de tiempo, o a quién le tiene que cobrar en 7
   * días, en los próximos 15 días… así no puede filtrar».
   *
   * ⚠ «MAÑANA» NO ES «DE AQUÍ A UN DÍA». Con un solo número no se puede pedir
   * un día suelto: `porVencer=1` trae los de hoy Y los de mañana. Por eso ahora
   * hay DOS extremos, y «mañana» es 1 a 1. Sin `porVencerDesde` el borde de
   * abajo es 0, así que las llamadas viejas —y los dos chips de siempre—
   * siguen dando exactamente lo mismo. */
  /* ⚠⚠ `Number(null)` ES 0, Y ESO DEJÓ LA PANTALLA DE PRÉSTAMOS EN CERO.
   *
   * Sin el parámetro en la URL, `searchParams.get('porVencer')` devuelve `null`,
   * `Number(null)` da 0, y `Number.isInteger(0)` es cierto: la guarda daba por
   * bueno un `porVencer = 0` que nadie pidió. Con la ventana 0 a 0 el listado se
   * recortaba a «los que vencen HOY y no deben nada», así que el dueño abría
   * Préstamos y veía «0 activos · EN LA CALLE $0».
   *
   * La versión vieja no tenía el fallo por casualidad: `[5, 10].includes(0)` es
   * falso. Al abrir el rango a cualquier número, el cero dejó de ser inofensivo.
   *
   * Se mira la CADENA antes de convertirla: sin parámetro, o vacío, no hay
   * filtro. Y el 0 sigue siendo válido cuando SÍ lo piden («hoy»). */
  const leerDia = (nombre) => {
    const crudo = searchParams.get(nombre)
    if (crudo == null || crudo.trim() === '') return null
    const n = Number(crudo)
    return Number.isInteger(n) && n >= 0 && n <= 90 ? n : null
  }
  const porVencer = leerDia('porVencer')
  const porVencerDesde = leerDia('porVencerDesde') ?? 0

  /* ⚠⚠ EL FILTRO CORRIA SOBRE UNA PAGINA DE 20, NO SOBRE LA CARTERA.
   *
   * `soloMora` era el UNICO que se libraba de la paginacion en SQL, y el
   * comentario de abajo explicaba muy bien por que… para uno solo. Los otros
   * tres criterios que tambien se resuelven en JS —los dias de mora, los listos
   * para renovar y la ventana de cobro— seguian recibiendo la pagina ya
   * recortada por la base y filtrandola despues.
   *
   * Lo que se veia: el dueño escogia «Hoy» y le salia CERO teniendo 43 clientes
   * para cobrar hoy; escogia «Mañana» y cero; y a partir del quinto dia
   * empezaban a aparecer algunos. No era casualidad: la lista viene ordenada por
   * fecha de creacion, asi que esos 20 primeros son los ultimos prestamos
   * creados, y entre ellos no habia ninguno que venciera hoy.
   *
   * Es el MISMO defecto que ya se corrigio para la mora («los morosos de la
   * pagina 2 eran invisibles»); se arreglo aquel caso y se dejaron los otros.
   *
   * Con esto, todo criterio que se evalue en JS trae los activos completos y se
   * pagina DESPUES, ya filtrado — que es lo unico que hace que el contador del
   * chip y el largo de la lista digan lo mismo. */
  /* ── EL RANGO A MANO ──────────────────────────────────────────────────
   * «Poderle colocar el rango de fecha»: dos fechas del calendario en vez de
   * una ventana fija. Es la MISMA pregunta que los chips —de qué día a qué día
   * cae el próximo cobro— así que acaba en el MISMO criterio; lo único que
   * cambia es cómo se escribe la ventana.
   *
   * Se aceptan sueltas: solo «desde» = de esa fecha en adelante; solo «hasta» =
   * de hoy a esa fecha. Obligar a poner las dos para ver algo es de las cosas
   * que hacen que un filtro se abandone a medio llenar.
   *
   * ⚠ Se valida el formato ANTES de convertir, por lo mismo que `leerDia`:
   * `new Date('cualquier cosa')` no revienta, devuelve `Invalid Date`, y toda
   * comparación con él es `false` — o sea, una lista vacía sin un solo error. */
  const leerFecha = (nombre) => {
    const crudo = searchParams.get(nombre)
    if (crudo == null) return null
    const limpio = crudo.trim()
    return /^\d{4}-\d{2}-\d{2}$/.test(limpio) ? limpio : null
  }
  const cobraDesde = leerFecha('cobraDesde')
  const cobraHasta = leerFecha('cobraHasta')
  const hayRangoFechas = cobraDesde != null || cobraHasta != null
  // Las dos maneras de decir lo mismo. A partir de aquí el resto del endpoint
  // pregunta por ESTO y no por cuál de las dos vino.
  const hayVentana = porVencer != null || hayRangoFechas

  /* ⚠ `niUnPeso` VA AQUÍ, y por poco no lo pongo. Sin esto el endpoint pagina
     PRIMERO y el criterio filtra solo la página 1: en el espejo la lista traía
     32 donde la base decía 188. Es el defecto que este mismo comentario avisa
     tres párrafos más arriba —«se arregló aquel caso y se dejaron los otros»—
     y lo cazó el espejo, no las pruebas. */
  const filtraEnJs = soloMora || diasMoraMin != null || listosRenovar || hayVentana || niUnPeso

  // Cobrador sin ruta asignada no ve nada (previene fuga de datos multi-tenant)
  if (rol === 'cobrador' && rutaIds.length === 0) {
    return Response.json(page != null ? { prestamos: [], total: 0, page, totalPages: 0 } : [])
  }

  const clienteWhere = {
    ...(rol === 'cobrador' && { rutaId: { in: rutaIds } }),
    ...(rutaId && { rutaId }),
    ...(sinRuta && rol !== 'cobrador' && { rutaId: null }),
    ...(buscar && {
      OR: [
        { nombre: { contains: buscar } },
        { cedula: { contains: buscar } },
      ],
    }),
  }
  const where = {
    organizationId,
    ...(clienteId && { clienteId }),
    ...(estado    ? { estado } : rol === 'cobrador' ? { estado: { not: 'pendiente_aprobacion' } } : {}),
    // Solo un prestamo activo puede estar en mora, listo para renovar o por
    // vencer: los tres criterios lo exigen en JS. Se fuerza aqui para que el
    // filtro sea correcto aunque el llamador no mande estado, y para no traerse
    // los saldados sin necesidad ahora que estas consultas van sin paginar.
    ...((soloMora || listosRenovar || hayVentana || niUnPeso) && { estado: 'activo' }),
    ...(frecuencia && { frecuencia }),
    ...(creadoPorId && { creadoPorId }),
    /* ⚠ FINANCIAR TAMBIÉN DEJA `renovadoDeId`, y no es renovar: renovar entrega
       plata nueva; financiar le da más tiempo a la misma deuda. «Sí, le presté
       de nuevo» ya no trae las financiadas, que tienen su propia opción
       (PRESTA MIL, 28 sep 2026). Ver `esFinanciacion` en lib/financiar.js. */
    ...(renovacion === 'si' && { renovadoDeId: { not: null }, interesFinanciado: null }),
    ...(renovacion === 'no' && { renovadoDeId: null }),
    ...(renovacion === 'financiado' && { interesFinanciado: { not: null } }),
    ...(modoInteres && { modoInteres }),
    ...(soloClavos && { esClavo: true }),
    ...(soloNuevos && { createdAt: { gte: inicioDelDiaLocal(session.user.country ?? 'co') } }),
    // MISMA definicion que usa el dashboard para contar la alerta, para que el
    // numero que ves arriba y la lista que abres coincidan. Usa el campo
    // denormalizado ultimoPagoAt (tiene indice con estado) en vez de subqueries
    // sobre pagos, que son caras a escala. `null` = nunca ha pagado.
    ...(sinPagosDias && {
      estado: 'activo',
      // Sin ningún pago cuenta desde que empezó: uno entregado hoy no lleva
      // «más de 7 días sin pagar» (4 dic 2026, misma regla que el dashboard).
      OR: [
        { ultimoPagoAt: null, fechaInicio: { lt: new Date(Date.now() - sinPagosDias * 24 * 60 * 60 * 1000) } },
        { ultimoPagoAt: { lt: new Date(Date.now() - sinPagosDias * 24 * 60 * 60 * 1000) } },
      ],
    }),
    ...(Object.keys(clienteWhere).length > 0 && { cliente: clienteWhere }),
  }

  const prestamos = await prisma.prestamo.findMany({
    where,
    include: {
      cliente: { select: { id: true, nombre: true, cedula: true, telefono: true, fotoUrl: true, rutaId: true, diasSinCobro: true, ruta: { select: { id: true, nombre: true, diasSinCobro: true } } } },
      // Solo los ultimos 10 pagos: suficiente para pagoHoy y calcularCapitalRestante.
      // El totalPagado real se lee del campo denormalizado del prestamo.
      pagos: {
        take: 10,
        orderBy: { fechaPago: 'desc' },
        select: { id: true, montoPagado: true, fechaPago: true, tipo: true },
      },
      /* ⚠ SIN ESTO UN PRÉSTAMO ABIERTO SALE «AL DÍA» SIEMPRE: su mora es el
         interés devengado sin pagar, y un campo que no se pide vale `undefined`
         —no da error, decide en silencio—. Ver lib/dinero/devengar.js. */
      devengos: { select: { periodo: true, interes: true } },
      cuotasAmortizacion: {
        orderBy: { numeroPeriodo: 'asc' },
        select: { numeroPeriodo: true, cuotaTotal: true, interes: true, capital: true, pagado: true, interesPagado: true, fechaEsperada: true },
      },
    },
    orderBy: [
      { createdAt: 'desc' },
    ],
    // Cuando el filtro se resuelve en JS no se pagina en SQL: hay que calcular
    // la mora y el proximo cobro de TODOS los activos antes de saber cuales
    // entran. Se pagina abajo, ya filtrado. Es el mismo costo que /api/mora,
    // que tambien recorre todos los activos.
    ...(page != null && !filtraEnJs && { take: limit, skip: (page - 1) * limit }),
  })

  // Config org para días sin cobro + festivos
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

  // Lookup de nombres de creadores para auditoría
  const creadorIds = [...new Set(prestamos.map(p => p.creadoPorId).filter(Boolean))]
  const creadoresMap = new Map()
  if (creadorIds.length > 0) {
    const users = await prisma.user.findMany({
      where: { id: { in: creadorIds } },
      select: { id: true, nombre: true },
    })
    users.forEach(u => creadoresMap.set(u.id, u.nombre))
  }

  // Cachear diasExcluidos por cliente: el calculo es identico para todos
  // los prestamos del mismo cliente, asi que se hace una sola vez.
  const diasExcluidosCache = new Map()
  const getDiasExcluidos = (cliente) => {
    const key = cliente?.id
    if (!key) return obtenerDiasSinCobro(cliente, cliente?.ruta, org)
    if (!diasExcluidosCache.has(key)) {
      diasExcluidosCache.set(key, obtenerDiasSinCobro(cliente, cliente?.ruta, org))
    }
    return diasExcluidosCache.get(key)
  }

  // El número de cada crédito dentro de su cliente (plantillas y comprobante).
  const numeros = await numerosDeClientes(prisma, { organizationId, clienteIds: prestamos.map((p) => p.clienteId) })
  /* ⚠ «CAPITAL AFUERA» NO SALE DE LOS 10 ÚLTIMOS PAGOS. La relación `pagos` de
     arriba trae solo los 10 más recientes (para `pagoHoy`), y un pago de SOLO
     INTERÉS más viejo que esos se quedaba fuera: `calcularCapitalRestante` lo
     repartía como capital devuelto. Se piden aparte los que lee el cálculo
     (`PAGOS_DEL_CALCULO`), que son pocos por préstamo. 14 oct 2026. */
  const pagosCalculoDe = new Map()
  if (prestamos.length) {
    const pc = await prisma.pago.findMany({
      where: { prestamoId: { in: prestamos.map((p) => p.id) }, ...PAGOS_DEL_CALCULO.where },
      select: { prestamoId: true, tipo: true, montoPagado: true },
    })
    for (const x of pc) {
      if (!pagosCalculoDe.has(x.prestamoId)) pagosCalculoDe.set(x.prestamoId, [])
      pagosCalculoDe.get(x.prestamoId).push(x)
    }
  }
  // Los cerrados por una renovación: su tarjeta dice «Renovado» y cuándo.
  const renovadoEl = await renovacionesDe(prisma, {
    organizationId, ids: prestamos.filter((p) => p.estado === 'completado').map((p) => p.id),
  })
  const resultado = prestamos.map((p) => {
    const diasExcluidos = getDiasExcluidos(p.cliente)
    return {
    id:               p.id,
    clienteId:        p.clienteId,
    cliente:          p.cliente,
    creadoPorId:      p.creadoPorId,
    creadoPorNombre:  creadoresMap.get(p.creadoPorId) || null,
    renovadoDeId:     p.renovadoDeId,
    renovadoEl:       renovadoEl.get(p.id) ?? null,
    // La marca de «saldo financiado» (lib/financiar.js `esFinanciacion`). Esta
    // respuesta es una lista blanca: sin la línea, la tarjeta no la ve.
    interesFinanciado: p.interesFinanciado,
    ...camposDeNumero(numeros, p.id),
    montoPrestado:    p.montoPrestado,
    totalAPagar:      p.totalAPagar,
    cuotaDiaria:      p.cuotaDiaria,
    frecuencia:       p.frecuencia,
    diaCobroSemana:   p.diaCobroSemana,
    diaCobroMes:      p.diaCobroMes,
    diaCobroMes2:     p.diaCobroMes2,
    tasaInteres:      p.tasaInteres,
    diasPlazo:        p.diasPlazo,
    fechaInicio:      p.fechaInicio,
    fechaFin:         p.fechaFin,
    estado:           p.estado,
    modoInteres:      p.modoInteres,
    /* ⚠ LAS FILAS VIAJAN, y antes no.
     *
     * Se pedían a Prisma para las cuentas del servidor y NO se devolvían: la
     * respuesta es una lista blanca de campos y esta faltaba. La hoja de pago
     * las necesita —`elInteresSubeLaDeuda` no puede decidir sin ellas y
     * REVIENTA a propósito en vez de adivinar—, así que el cobro rápido de un
     * préstamo con tabla se abría en una pantalla de error y el prestamista se
     * quedaba sin poder cobrarle a su cliente.
     *
     * Visto en los registros de producción el 17 ago: el préstamo del error
     * tenía sus 8 filas en la base y se había creado ese mismo día. O sea que
     * no era dato incompleto, era este `select`. Aparece también el 4 y el 10
     * de agosto: llevaba dos semanas.
     *
     * En los modos sin tabla llega `[]`, que también vale: la guardia solo
     * salta con `undefined`, que es «no me las pidieron». */
    cuotasAmortizacion: p.cuotasAmortizacion,
    createdAt:        p.createdAt,
    ultimoPagoAt:     p.ultimoPagoAt,
    // Usa el campo denormalizado (mantenido por refrescarTotalesPrestamo).
    totalPagado:      p.totalPagado ?? 0,
    saldoPendiente:   calcularSaldoPendiente(p),
    porcentajePagado: calcularPorcentajePagado(p),
    capitalRestante:  calcularCapitalRestante({ ...p, pagos: pagosCalculoDe.get(p.id) ?? [] }),
    diasMora:         calcularDiasMora(p, diasExcluidos, festivos),
    // ── LA TIRA DE CIFRAS DE T03-04 ──
    // «ATRASO» en PLATA, no en dias. La tarjeta ya dice «36d» en la pastilla; lo
    // que el dueño decide con ello es cuanto le deben de mas, y eso son pesos.
    // Se calcula aca porque `calcularMontoEnMora` necesita los dias excluidos y
    // los festivos de la organizacion, que el navegador no tiene.
    montoEnMora:      calcularMontoEnMora(p, diasExcluidos, festivos),
    // «cuota 13 de 24», que es lo que T02-06 pone en la linea de contexto.
    //
    // Se calcula ACA y no en el adaptador porque `calcularCuotasPendientes` sabe
    // distinguir los modos CON tabla de amortizacion de los que no: en los que
    // la tienen, la cuota varia y dividir el total por la cuota da un numero
    // equivocado. Es el 6,2% de la cartera, pero es justo donde el error no se
    // notaria al mirar.
    cuotasPendientes: calcularCuotasPendientes(p),
    /* ⚠ UN ABIERTO NO TIENE CUOTAS, Y EL NÚMERO CRECÍA SOLO.
       Reportado por Rhoders con la captura: «cuota 11/11» en un préstamo recién
       creado y sin un solo pago. Sale de `total ÷ cuota` —759.000 ÷ 69.000— así
       que cada mes que devenga interés inventa una cuota más: era 10/10 el día
       anterior. En un préstamo sin plazo no hay última cuota que contar, y con
       0 la tarjeta enseña solo el porcentaje. */
    totalCuotas:      p.sinPlazo && p.modoInteres === 'solo_interes' ? 0
      : tieneTablaAmortizacion(p)
        ? p.cuotasAmortizacion.length
        : (p.cuotaDiaria > 0 ? Math.ceil((p.totalAPagar || 0) / p.cuotaDiaria) : 0),
    esClavo:          p.esClavo,
    pagoHoy:          pagoHoy(p),
    proximoCobro:     calcularProximoCobro(p, diasExcluidos, festivos),
    /* Qué días de los próximos cuatro (0 = hoy) le toca cobro por calendario:
       las ventanas de UN día («Mañana», «En 2 días») preguntan «a quién le
       toca ese día», no «a quién le vence ahí el próximo» (DETALLES-RUTAS #72).
       Lo usa también la copia sin conexión (`filtrarPrestamosGuardados`). */
    cobraEn:          [0, 1, 2, 3].filter((d) => tocaCobrarEn(p, new Date(Date.now() + d * 86400000), diasExcluidos, festivos)),
  }})

  // Orden cronologico puro: prestamo mas nuevo arriba (ya viene del Prisma orderBy).
  // El cliente que quiera ver los prestamos agrupados por persona usa el filtro
  // "Agrupar por cliente" en el frontend, que reordena ahi.

  // Filtros que dependen de algo YA CALCULADO en JS —dias de mora, porcentaje
  // pagado— asi que no pueden ir en el `where` de Prisma. Se aplican aqui y
  // recien despues se pagina, para que el total y la lista cubran TODA la cartera
  // y no la pagina que toco cargar.
  //
  // `listosRenovar`: al dia Y por encima del 80% pagado. Es el mejor momento
  // para prestar de nuevo, y de ahi sale el crecimiento del negocio. Mismo
  // umbral que usa el panel para contarlos, para que el numero de la fila y el
  // largo de la lista coincidan.
  const RENOVAR_DESDE = 80
  // El arranque del día del país, el mismo que usa «De hoy»: si se midiera desde
  // «ahora», un cobro de esta tarde saldría con cero días y mañana con menos uno.
  const pais = session.user.country ?? 'co'
  const inicioHoy = inicioDelDiaLocal(pais)
  /* Los dos extremos de la ventana, ya en días desde hoy, vengan de los chips o
     de las dos fechas. `getLocalDayRange` es el mismo convenio que usa el resto
     del sistema: un 'YYYY-MM-DD' es un DÍA DEL CALENDARIO del país, no un
     instante — leerlo como medianoche UTC contesta por el día anterior. */
  const enDias = (f) => Math.round((getLocalDayRange(f, pais).inicio - inicioHoy) / 86400000)
  const ventanaDesde = hayRangoFechas ? (cobraDesde != null ? enDias(cobraDesde) : 0) : porVencerDesde
  const ventanaHasta = hayRangoFechas ? (cobraHasta != null ? enDias(cobraHasta) : Infinity) : porVencer
  const HACE_UN_MES = inicioHoy.getTime() - 30 * 86400000
  const criterio = soloMora ? ((p) => p.diasMora > 0)
    /* El mes se cuenta desde el arranque del día del país, el mismo corte que
       usan «De hoy» y la ventana de vencimientos. Con «ahora» un préstamo
       entregado hace 30 días entra o no según la hora a la que se mire. */
    : niUnPeso ? ((p) => p.estado === 'activo' && Number(p.totalPagado ?? 0) <= 0
        && p.fechaInicio && new Date(p.fechaInicio).getTime() < HACE_UN_MES)
    // MAS DE N, no «N o mas». Todas las etiquetas del producto dicen «mas de 30
    // dias» —la fila del panel, las opciones de la hoja— y el contador del panel
    // usa `> 30`. Con `>=` la lista traia 3 donde la fila decia 2: el mismo
    // numero con dos umbrales, que es el defecto que ya corregi una vez en los
    // avisos (7 dias contra 15). Un solo criterio, escrito donde se aplica.
    // Y SIN CLAVOS. El contador del panel excluye `esClavo` y la lista no, asi
    // que la fila decia 2 y la lista traia 3. Un clavo esta por definicion en
    // mora larga, ya se clasifico como perdido y vive en su propia pantalla:
    // volver a alarmar sobre algo ya decidido es ruido, y encima hace que el
    // numero de la fila no cuadre con lo que se abre al tocarla.
    //
    // Solo se excluye de ESTE filtro. En la lista normal los clavos siguen
    // estando: se les sigue cobrando.
    : diasMoraMin != null ? ((p) => p.diasMora > diasMoraMin && !p.esClavo)
    : listosRenovar ? ((p) => p.estado === 'activo' && p.diasMora === 0 && p.porcentajePagado >= RENOVAR_DESDE)
    /* Vivo, sin mora, y con su próximo cobro dentro de la ventana. El corte de
       «hoy» va con el convenio de la casa —el día arranca a las 05:00Z— para que
       un cobro de esta tarde no se caiga de la lista por el huso del servidor. */
    : hayVentana ? ((p) => {
      if (p.estado !== 'activo' || !p.proximoCobro) return false
      const dias = Math.ceil((new Date(p.proximoCobro) - inicioHoy) / 86400000)
      /* ⚠ UN SOLO DÍA ES «A QUIÉN LE TOCA ESE DÍA» (DETALLES-RUTAS #72). Con el
         próximo cobro, «¿Y mañana? Ver a quién le toca» abría «Mañana 0» a las
         8 a. m.: los 8 diarios de Ruta Centro tenían su próximo cobro HOY. Y
         después de cobrar a 4, salían esos 4. Ahora: le toca ese día por
         calendario y su próximo cobro no pasa de ahí (el que tiene las cuotas
         cubiertas, como Óscar hasta el 27, no sale). El atrasado también: se
         le visita mañana. Los rangos («de aquí a 7 días») siguen igual. */
      if (ventanaDesde === ventanaHasta && Array.isArray(p.cobraEn) && ventanaDesde >= 0 && ventanaDesde <= 3) {
        return !p.esClavo && p.cobraEn.includes(ventanaDesde) && dias <= ventanaDesde
      }
      if (p.diasMora > 0) return false
      return dias >= ventanaDesde && dias <= ventanaHasta
    })
    : null

  if (criterio) {
    let filtrados = resultado.filter(criterio)
    /* «Que automáticamente los primeros préstamos en la lista sean los más
       cercanos a vencer» — es la segunda mitad de lo que pidió, y sin ella el
       filtro obliga a leer veinte fechas para encontrar la de mañana. */
    if (hayVentana) {
      filtrados = [...filtrados].sort((a, b) => new Date(a.proximoCobro) - new Date(b.proximoCobro))
    }
    /* «EN MORA», EL MÁS ATRASADO PRIMERO. Salía por fecha de creación, como la
       lista normal, y el dueño (19 sep 2026): «quiero ver rápidamente quién es
       el que me debe, a quién le puedo cobrar… en orden». En una lista de mora
       el orden que sirve es a quién ir a buscar primero: más días, y a igualdad
       de días, más plata atrasada. */
    if (soloMora || diasMoraMin != null) {
      filtrados = [...filtrados].sort((a, b) =>
        (b.diasMora - a.diasMora) || ((Number(b.montoEnMora) || 0) - (Number(a.montoEnMora) || 0)))
    }
    if (page != null) {
      const desde = (page - 1) * limit
      return jsonComprimido(request, {
        prestamos: filtrados.slice(desde, desde + limit),
        total: filtrados.length,
        page,
        totalPages: Math.max(1, Math.ceil(filtrados.length / limit)),
      })
    }
    return jsonComprimido(request, filtrados)
  }

  // If paginated, return object with total; otherwise array for backward compat
  if (page != null) {
    /* «De hoy» trae además CUÁNTAS de las de hoy fueron saldo financiado, con
       el mismo filtro (ruta incluida) y contadas en la base, no en la página:
       «cuando el cobrador llega yo reviso la ruta 1, cuántas cartulinas
       prestó» (PRESTA MIL, 28 sep 2026). */
    const [total, financiados] = await Promise.all([
      prisma.prestamo.count({ where }),
      soloNuevos ? prisma.prestamo.count({ where: { ...where, interesFinanciado: { not: null } } }) : null,
    ])
    return jsonComprimido(request, { prestamos: resultado, total, page, totalPages: Math.ceil(total / limit), ...(financiados != null && { financiados }) })
  }
  return jsonComprimido(request, resultado)
  } catch (err) {
    console.error('[GET /api/prestamos]', err)
    return Response.json({ error: 'Error interno del servidor' }, { status: 500 })
  }
}

// ─── POST /api/prestamos ────────────────────────────────────────
export async function POST(request) {
  let faltanteCapital = 0
  let saldoCapitalActual = 0
  try {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  const bloqueoSub = await bloquearSiSuscripcionVencida(session)
  if (bloqueoSub) return bloqueoSub
  // Verificar permisos: owner siempre puede, cobrador solo si tiene permiso
  if (session.user.rol !== 'owner') {
    if (session.user.rol === 'cobrador') {
      const cobrador = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { puedeCrearPrestamos: true },
      })
      if (!cobrador?.puedeCrearPrestamos) {
        return Response.json({ error: 'No tienes permiso para crear préstamos' }, { status: 403 })
      }
    } else {
      return Response.json({ error: 'No autorizado' }, { status: 403 })
    }
  }

  const { organizationId, rol } = session.user
  const body = await request.json()
  const { clienteId, montoPrestado, tasaInteres, diasPlazo, fechaInicio, frecuencia, yaAbonado, cuotaManual, inyeccionPrevia, primerCobro: primerCobroPedido, interesPorMes, interesMesCompleto, abonoPrevioInteres, abonoPrevioCapital, fechaAbonoCapital, diaCobroSemana, diaCobroMes, diaCobroMes2, seguro, montoSeguro, modoInteres, nombreProducto, interesAdelantado, capitalExtra, socioId, socioPorcentaje, sinPlazo, tipoAbonoPrevio, metodoPago: metodoPagoDesembolso, metodoPagoId: metodoPagoIdDesembolso } = body
  // Cuenta de la que sale el desembolso (para el desglose por cuenta). Si no
  // viene, se asume efectivo (el caso mas comun en gota a gota).
  const cuentaDesembolso = metodoPagoDesembolso || 'efectivo'
  const cuentaDesembolsoId = metodoPagoDesembolso === 'transferencia' ? (metodoPagoIdDesembolso || null) : null


  const freq = frecuencia || 'diario'
  const frecuenciasValidas = ['diario', 'semanal', 'quincenal', 'mensual']
  if (!frecuenciasValidas.includes(freq)) {
    return Response.json({ error: 'Frecuencia no válida' }, { status: 400 })
  }

  // Dia ancla: semanal/quincenal usa diaCobroSemana (0-6), mensual usa diaCobroMes (1-31).
  // Ambos son opcionales. Se ignoran para frecuencias que no aplican.
  let diaCobroSemanaDb = null
  let diaCobroMesDb = null
  let diaCobroMes2Db = null
  if ((freq === 'semanal' || freq === 'quincenal') && diaCobroSemana != null && diaCobroSemana !== '') {
    const v = Number(diaCobroSemana)
    if (!Number.isInteger(v) || v < 0 || v > 6) {
      return Response.json({ error: 'Día de la semana inválido (0-6)' }, { status: 400 })
    }
    diaCobroSemanaDb = v
  }
  if ((freq === 'mensual' || freq === 'quincenal') && diaCobroMes != null && diaCobroMes !== '') {
    const v = Number(diaCobroMes)
    if (!Number.isInteger(v) || v < 1 || v > 31) {
      return Response.json({ error: 'Día del mes inválido (1-31)' }, { status: 400 })
    }
    diaCobroMesDb = v
  }
  if (freq === 'quincenal' && diaCobroMes2 != null && diaCobroMes2 !== '') {
    const v = Number(diaCobroMes2)
    if (!Number.isInteger(v) || v < 1 || v > 31) {
      return Response.json({ error: 'Segundo día del mes inválido (1-31)' }, { status: 400 })
    }
    diaCobroMes2Db = v
  }

  /* ⚠ UN SOLO DIA VA SIEMPRE EN EL PRIMERO.
   *
   * La pantalla deja rellenar «Segundo cobro» y dejar «Primer cobro» vacio, y
   * asi se guardaba: `diaCobroMes: null, diaCobroMes2: 15`. Un segundo dia sin
   * primero no significa nada, y el calendario lo ignoraba — el prestamo caia
   * al «entrega + 15 dias» y asignaba otra fecha.
   *
   * Reportado el 28 ago 2026: «yo le digo al sistema la primer cuota es tal dia
   * y el asigna otra». El calendario ya lo tolera —para los 5 prestamos que
   * quedaron guardados asi— pero de aqui en adelante no vuelve a entrar torcido.
   *
   * Y si vienen los dos, se ordenan: «cobro el 30 y el 15» es el mismo
   * calendario que «el 15 y el 30», y guardarlos al reves no cambia nada salvo
   * lo que se lee en la ficha. */
  if (freq === 'quincenal') {
    const dias = [diaCobroMesDb, diaCobroMes2Db].filter((d) => Number.isInteger(d)).sort((a, b) => a - b)
    diaCobroMesDb = dias[0] ?? null
    diaCobroMes2Db = dias[1] ?? null
  }

  /* UN SÁBADO SÍ Y OTRO NO (6 nov 2026). Quincenal con día de la semana: se guarda
     su primer cobro y desde ahí van 14 días exactos (`esSemanaPorMedio`). Lo elige
     el prestamista en el formulario; si no viene, el de siempre (`primerCobroElegido`). */
  const primerCobroSemana = freq === 'quincenal' && diaCobroSemanaDb != null && !diaCobroMesDb && !diaCobroMes2Db && fechaInicio
    ? primerCobroElegido(`${fechaInicio}T05:00:00.000Z`, diaCobroSemanaDb, primerCobroPedido)
    : null

  // Validaciones
  if (!clienteId)     return Response.json({ error: 'El cliente es requerido' },          { status: 400 })
  if (!montoPrestado) return Response.json({ error: 'El monto es requerido' },            { status: 400 })
  if (tasaInteres == null || tasaInteres === '') return Response.json({ error: 'La tasa de interés es requerida' }, { status: 400 })
  /* ⚠ EL PLAZO DEJA DE SER OBLIGATORIO EN UN ABIERTO, y solo ahí. Es el
     requisito que trajo el cliente nuevo —«probé GLOBO pero me exige un plazo y
     una fecha final, y mi modelo no funciona así»— y la razón de existir de
     todo esto. En los siete modos restantes se sigue exigiendo igual. */
  const pideAbierto = modoInteres === 'solo_interes' && !!sinPlazo
  if (!diasPlazo && !pideAbierto) return Response.json({ error: 'El plazo es requerido' }, { status: 400 })
  if (!fechaInicio)   return Response.json({ error: 'La fecha de inicio es requerida' },  { status: 400 })

  // Bloquear fechas futuras: si el cobrador se equivoca con la fecha el prestamo
  // no aparece en cobro hasta esa fecha (bug silencioso). Comparamos en zona horaria del usuario.
  const hoyLocal = getLocalDateStr(session.user.country ?? 'co')
  if (typeof fechaInicio === 'string' && fechaInicio > hoyLocal) {
    return Response.json({ error: 'La fecha de inicio no puede ser futura' }, { status: 400 })
  }

  if (Number(montoPrestado) <= 0) return Response.json({ error: 'El monto debe ser mayor a 0' }, { status: 400 })
  if (Number(tasaInteres)   < 0)  return Response.json({ error: 'La tasa no puede ser negativa' },  { status: 400 })
  if (Number(diasPlazo)     <= 0) return Response.json({ error: 'El plazo debe ser mayor a 0' }, { status: 400 })
  const abono = Number(yaAbonado) || 0
  if (abono < 0) return Response.json({ error: 'El abono no puede ser negativo' }, { status: 400 })

  /* ⚠ EL ENSAYO DE LUCAS (plan 2026-12-04-lucas-super-empleado, Task 7). Con
     `soloCalcular` esta misma ruta valida y calcula el préstamo y responde
     ANTES de escribir nada: la tarjeta de Lucas enseña las cifras que de verdad
     va a crear, no unas calculadas aparte. Si el cliente lo crea el mismo plan
     («@paso1»), todavía no existe: se ensaya con uno vacío, que el cálculo no
     lee (solo monto, tasa, plazo, fechas y modo). Nunca llega a escribirse. */
  const esClienteDeEnsayo = body.soloCalcular === true && typeof clienteId === 'string' && /^@paso\d+$/.test(clienteId)

  // Verificar que el cliente pertenece a la organización
  const cliente = esClienteDeEnsayo
    ? { id: clienteId, organizationId, rutaId: null, cedula: null, estado: 'activo', montoMaximoPrestamo: null }
    : await prisma.cliente.findFirst({
      where: { id: clienteId, organizationId },
    })
  if (!cliente) return Response.json({ error: 'Cliente no encontrado' }, { status: 404 })

  /* ⚠ EL REINTENTO DE LA CARGA DEL DUEÑO NO CREA EL MISMO PRÉSTAMO DOS VECES
     (piloto del 22 nov 2026). Solo con `idempotente: true`, y ANTES de escribir
     nada: ni capital, ni desembolso, ni abonos previos, ni la ruta del cliente.
     Ver lib/prestamos/ya-creado.js. */
  if (body.idempotente === true) {
    const yaCreado = await prestamoYaCreado(prisma, {
      organizationId, clienteId, montoPrestado,
      fechaInicio: new Date(`${fechaInicio}T05:00:00.000Z`), frecuencia: freq, cedula: cliente.cedula,
    })
    if (yaCreado) {
      return Response.json({ ...yaCreado, pendienteAprobacion: yaCreado.estado === 'pendiente_aprobacion', yaExistia: true }, { status: 200 })
    }
  }

  /* ⚠ CORREGIR UN PRÉSTAMO DE OTRO DÍA EN VEZ DE BORRARLO Y CREARLO (15 nov
     2026). El viejo se borra sin tocar sus asientos y este nace sin mover la
     bolsa: su plata ya se contó. Ver lib/dinero/corregir-prestamo.js. */
  const corrigeA = typeof body.corrigeA === 'string' && body.corrigeA ? body.corrigeA : null
  let correccion = null
  if (corrigeA) {
    if (rol !== 'owner') {
      return Response.json({ error: 'Solo el dueño puede corregir un préstamo.' }, { status: 403 })
    }
    correccion = await evaluarCorreccion(prisma, { id: corrigeA, organizationId, pais: session.user.country || 'co' })
    if (!correccion.puede) return Response.json({ error: correccion.motivo }, { status: 400 })
    if (correccion.prestamo.clienteId !== clienteId) {
      return Response.json({ error: 'El préstamo corregido tiene que ser del mismo cliente.' }, { status: 400 })
    }
    if (Math.round(abono) !== correccion.cobrado) {
      return Response.json({
        error: `De ese préstamo ya se cobraron $${correccion.cobrado.toLocaleString('es-CO')}: el corregido los lleva como «ya había pagado».`,
      }, { status: 400 })
    }
  }

  if (cliente.rutaId && !await rutaPermitida(organizationId, cliente.rutaId)) {
    return Response.json({ error: 'La ruta de este cliente excede el limite de tu plan. Mejora tu plan o desactiva rutas que no uses.' }, { status: 403 })
  }

  /* ⚠ CLIENTE CON UN PRÉSTAMO EN PERDIDOS (decisión del dueño, 17 oct 2026).
     Otros cobradores del mismo negocio le volvían a prestar porque nada lo
     marcaba. El dueño presta solo si lo confirma (`confirmarClienteEnPerdidos`).
     El COBRADOR, desde el 2 nov, pide permiso: lo frena `situacionParaPrestar`
     aquí abajo con `motivo: 'clavo'`. Cualquier otro rol sigue bloqueado.
     (DETALLES-PRESTAMOS #17.) */
  const enPerdidos = await perdidosDelCliente(prisma, { organizationId, clienteId })
  if (enPerdidos && rol !== 'cobrador') {
    const aviso = textoClienteEnPerdidos(enPerdidos)
    if (rol !== 'owner') {
      return Response.json({ error: `${aviso} Solo el dueño puede prestarle.`, clienteEnPerdidos: enPerdidos }, { status: 403 })
    }
    if (body.confirmarClienteEnPerdidos !== true) {
      return Response.json({ error: `${aviso} Confirma que quieres prestarle igual.`, clienteEnPerdidos: enPerdidos, requiereConfirmar: true }, { status: 409 })
    }
  }

  /* ⚠ OTRA CARTULINA A QUIEN YA DEBE, CON PERMISO (27 oct 2026). Al cobrador
     con `puedePrestarConPrestamoActivo` apagado no se le deja sin un permiso
     aprobado hoy por el dueño, y ese permiso sirve para UN préstamo: se gasta
     dentro de la transacción. La pantalla lo dice antes de llenar nada; esto
     es para la app vieja y la cola sin señal. Ver lib/dinero/permiso-prestamo.js. */
  let permisoAUsar = null
  if (rol === 'cobrador') {
    const situacion = await situacionParaPrestar(prisma, {
      organizationId, clienteId, userId: session.user.id, rol, country: session.user.country,
    })
    if (situacion.necesita) {
      if (situacion.permiso?.estado !== 'aprobado') {
        return Response.json({
          error: textoNecesitaPermiso(situacion),
          necesitaPermiso: { motivo: situacion.motivo, cantidad: situacion.cantidad, saldo: situacion.saldo, estado: situacion.permiso?.estado ?? null },
        }, { status: 403 })
      }
      permisoAUsar = situacion.permiso.id
    }
  }

  if (cliente.montoMaximoPrestamo && Number(montoPrestado) > cliente.montoMaximoPrestamo) {
    return Response.json({
      error: `El monto supera el tope de este cliente (${Math.round(cliente.montoMaximoPrestamo).toLocaleString('es-CO')})`,
    }, { status: 400 })
  }

  // El cobrador puede crear préstamos a clientes de cualquiera de sus rutas
  // asignadas (consistente con GET /api/prestamos que ya filtra por rutaIds[]).
  if (rol === 'cobrador') {
    const rutasAsignadas = await prisma.ruta.findMany({
      where: { organizationId, cobradorId: session.user.id, activo: true },
      select: { id: true },
    })

    if (rutasAsignadas.length === 0) {
      return Response.json({ error: 'No tienes una ruta activa asignada' }, { status: 400 })
    }

    const rutaIdsAsignadas = rutasAsignadas.map(r => r.id)
    if (!cliente.rutaId) {
      if (rutaIdsAsignadas.length === 1) {
        // Si esa persona ya tiene ficha en esa ruta, se le presta desde ella (lib/clientes/misma-persona.js).
        const chocan = await chocanEnLaRuta(prisma, { organizationId, clienteIds: [clienteId], rutaId: rutaIdsAsignadas[0] })
        if (chocan.length) {
          return Response.json({ error: 'Este cliente ya tiene ficha en tu ruta: préstale desde esa ficha.' }, { status: 400 })
        }
        await prisma.cliente.update({
          where: { id: clienteId },
          data: { rutaId: rutaIdsAsignadas[0] },
        })
        cliente.rutaId = rutaIdsAsignadas[0]
      } else {
        return Response.json({ error: 'Este cliente no tiene ruta asignada. Asignale una ruta antes de crear el préstamo.' }, { status: 400 })
      }
    } else if (!rutaIdsAsignadas.includes(cliente.rutaId)) {
      return Response.json({ error: 'Solo puedes crear préstamos para clientes de tus rutas asignadas' }, { status: 403 })
    }
  }

  // Ruta a la que se atribuyen los movimientos de capital (sub-bolsa por ruta).
  const rutaIdCapital = cliente.rutaId || null

  // Calcular valores del préstamo (cuotaManual opcional sobreescribe la cuota calculada)
  const cuotaManualNum = Number(cuotaManual) || 0
  if (cuotaManualNum < 0) {
    return Response.json({ error: 'La cuota manual no puede ser negativa' }, { status: 400 })
  }
  // Validar modo de interes; si viene cuotaManual el calculo lo trata como manual.
  const modoValido = ['fijo', 'unico', 'saldo', 'manual', 'lineal', 'solo_interes', 'lineal_dinamico'].includes(modoInteres) ? modoInteres : 'fijo'

  /* ══ PRÉSTAMO ABIERTO ══════════════════════════════════════════════════════
   * Solo en Globo. La bandera no se «cree» venga de donde venga: si llega en
   * cualquier otro modo se ignora, y así el radio de impacto de todo esto es un
   * modo y no la app. Es lo mismo que hace `calcularPrestamo`, y va en los dos
   * sitios a propósito: la pantalla no es una frontera de confianza. */
  const esAbierto = modoValido === 'solo_interes' && !!sinPlazo

  /* ⚠ QUINCENAL CON UN SOLO DÍA DEL MES = CADA 15 DÍAS DESDE ESE DÍA (20 nov 2026).
   * Guardado con un solo día, el calendario (`fechaDePeriodo`) solo cuenta ESE
   * día: cobraba una vez al mes, con el plazo y las cuotas de un mensual, mientras
   * la ficha decía «el 10 de cada mes, cada 15 días». Geovanny Arce (Leyder)
   * pagaba cada quincena y el sistema lo llevaba mes a mes. Se completa el
   * segundo día a 15 del primero (el 10 → 10 y 25; el 30 → 15 y 30). El abierto
   * no entra: ahí un solo día se rechaza más abajo, a propósito. Los 8 que ya
   * existían así se dejan: su plazo y su vencimiento salieron de ese calendario. */
  if (freq === 'quincenal' && !esAbierto && Number.isInteger(diaCobroMesDb) && !Number.isInteger(diaCobroMes2Db)) {
    const otro = diaCobroMesDb <= 15 ? diaCobroMesDb + 15 : diaCobroMesDb - 15
    ;[diaCobroMesDb, diaCobroMes2Db] = [Math.min(diaCobroMesDb, otro), Math.max(diaCobroMesDb, otro)]
  }

  /* ══ DE QUÉ FUE EL ABONO PREVIO ═══════════════════════════════════════════
   *
   * «El sistema no está preguntando si esos abonos son a intereses, si son a
   * capital o qué tipo de abonos es» (26 ago 2026). Hasta hoy se guardaba
   * siempre como 'completo' — 1.272 préstamos, $435.946.278 — y en un abierto
   * eso es la diferencia entre que el mes siguiente valga $120.000 o $200.000,
   * para siempre.
   *
   * ⚠ SOLO SE ADMITE DONDE LA RESPUESTA HACE LO QUE DICE. Ver la tabla medida
   * en lib/dinero/abono-previo.js: en `unico` marcar «capital» le regala un mes
   * al cliente y en `saldo`/`lineal` lo mete en 31 días de mora, porque
   * `periodosCubiertos` cuenta lo pagado entre la cuota y la cuota baja al
   * bajar el capital. El abierto es el único que sale limpio. En los demás
   * modos se RECHAZA en vez de degradar a 'completo' en silencio: un valor que
   * el servidor ignora es como se llega a que la pantalla prometa una cosa y la
   * base guarde otra. */
  const tipoAbono = tipoAbonoPrevio || 'completo'
  if (!TIPOS_ABONO_PREVIO.includes(tipoAbono)) {
    return Response.json({ error: 'Tipo de abono previo no válido' }, { status: 400 })
  }
  if (tipoAbono !== 'completo' && !sePreguntaElTipo({ modoInteres: modoValido, sinPlazo: esAbierto })) {
    return Response.json({
      error: 'Solo se puede decir a qué se abonó en un préstamo abierto (Globo sin fecha de vencimiento).',
    }, { status: 400 })
  }

  /* ⚠ SIN DÍA DE CORTE EN LOS ABIERTOS, DE MOMENTO. El día de corte prorratea
   * el primer período, y ese prorrateo todavía no está fijado por una prueba
   * para el devengo. Antes que dejarlo pasar y cobrar de más el primer mes, se
   * ignora: el primer período es un período entero desde que se entregó. */
  /* «MES COMPLETO» (Créditos pete, 10 nov 2026): con esa opción el abierto SÍ
   * lleva día de corte, sin prorrateo. El primer corte es el próximo día de corte
   * y cobra el mes entero (`primerCorteMesCompleto`): así presta él. Sin la
   * opción, este rechazo sigue igual para todos.
   *   · Mensual: un día; el primer corte se guarda en `primerCobro`.
   *   · Quincenal: LOS DOS días («los 5 y los 20»). El calendario de quincena con
   *     días del mes ya cae en el próximo de los dos aunque esté cerca, así que
   *     no hace falta guardar nada más; con un solo día cortaría una vez al mes. */
  const mesCompletoDb = esAbierto && interesMesCompleto === true
  const corteMensualMC = mesCompletoDb && freq === 'mensual' && Number.isInteger(diaCobroMesDb) && !diaCobroMes2Db
  const corteQuincenalMC = mesCompletoDb && freq === 'quincenal' && Number.isInteger(diaCobroMesDb) && Number.isInteger(diaCobroMes2Db)
  const corteMesCompleto = corteMensualMC || corteQuincenalMC
  const primerCorteAbierto = corteMensualMC
    ? primerCorteMesCompleto(new Date(`${fechaInicio}T05:00:00.000Z`), diaCobroMesDb)
    : null
  /* EL PRIMER COBRO LO PONE ÉL (quincenal «Mes completo», 10 nov 2026). «Le
     presté el 2 y le cobro desde el 20»: con días 5 y 20 el calendario caía el
     5, a tres días. Si lo elige, ese es el primero (`fechaDePeriodo`). Entre el
     día siguiente a prestar y dos meses después. */
  const diaPedido = typeof primerCobroPedido === 'string' ? primerCobroPedido.slice(0, 10) : ''
  const primerCobroQuincenalMC = mesCompletoDb && freq === 'quincenal' && /^\d{4}-\d{2}-\d{2}$/.test(diaPedido)
    ? new Date(`${diaPedido}T05:00:00.000Z`)
    : null
  if (primerCobroQuincenalMC) {
    const dias = Math.round((primerCobroQuincenalMC - new Date(`${fechaInicio}T05:00:00.000Z`)) / 86400000)
    if (!(dias >= 1 && dias <= 62)) {
      return Response.json({ error: 'El primer cobro tiene que caer después del día en que prestas y dentro de los dos meses siguientes.' }, { status: 400 })
    }
  }
  const primerCobroAbierto = primerCorteAbierto ?? primerCobroQuincenalMC
  if (mesCompletoDb && freq === 'quincenal' && (Number.isInteger(diaCobroMesDb) !== Number.isInteger(diaCobroMes2Db))) {
    return Response.json({
      error: 'En quincenal pon los dos días de cobro (por ejemplo el 5 y el 20), o ninguno.',
    }, { status: 400 })
  }
  if (esAbierto && (diaCobroMes || diaCobroMes2) && !corteMesCompleto) {
    return Response.json({
      error: 'Un préstamo abierto todavía no admite día de corte fijo. Quita el día de corte o ponle un plazo.',
    }, { status: 400 })
  }

  // Solo Decreciente quincenal; en cualquier otro modo el % ya significa otra cosa.
  /* Y el abierto quincenal escrito «Al mes» (10 nov 2026): el interés del mes
     sobre el capital al empezar el mes, en dos mitades (`capitalAlEmpezarElPeriodo`).
     La cuenta general no lo usa en el abierto: no tiene tabla. */
  const interesPorMesDb = interesPorMes === true && freq === 'quincenal' && (modoValido === 'lineal' || esAbierto)
  /* EL PRIMER COBRO EN QUINCENAL POR DÍAS DEL MES (13 nov 2026). «Hoy es 13
     de noviembre […] su primer cuota queda para el 30» y con días 15 y 30 el
     calendario caía el 15, a dos días. El formulario deja elegir entre el
     primer corte y el siguiente; aquí se valida contra el mismo calendario
     (`fechaDePeriodo`). El primero es el de siempre: no se guarda nada. */
  let primerCobroQuincenaMes = null
  if (diaPedido && freq === 'quincenal' && !esAbierto && !mesCompletoDb && diaCobroSemanaDb == null
      && Number.isInteger(diaCobroMesDb) && Number.isInteger(diaCobroMes2Db) && fechaInicio) {
    const args = { fechaInicio: new Date(`${fechaInicio}T05:00:00.000Z`), freq, diasPeriodo: 15, diaCobroMes: diaCobroMesDb, diaCobroMes2: diaCobroMes2Db }
    const [c1, c2] = [1, 2].map((n) => fechaDePeriodo(n, args))
    const iso = (f) => f.toISOString().slice(0, 10)
    if (diaPedido === iso(c2)) primerCobroQuincenaMes = c2
    else if (diaPedido !== iso(c1)) {
      return Response.json({ error: `El primer cobro tiene que ser el ${iso(c1)} o el ${iso(c2)}.` }, { status: 400 })
    }
  }

  const calc = calcularPrestamo({
    ...(esAbierto && { sinPlazo: true }),
    montoPrestado, tasaInteres, diasPlazo, fechaInicio, frecuencia: freq, modoInteres: modoValido,
    ...(cuotaManualNum > 0 && { cuotaManual: cuotaManualNum }),
    interesAdelantado: modoValido === 'solo_interes' && !!interesAdelantado,
    ...(Array.isArray(capitalExtra) && capitalExtra.length > 0 && { capitalExtra }),
    // En el abierto «mes completo» el primer corte lo pone `primerCorteAbierto`:
    // pasarle el día a la cuenta general lo correría con su medio período mínimo.
    diaCobroMes: corteMesCompleto ? null : diaCobroMesDb,
    diaCobroMes2: corteMesCompleto ? null : diaCobroMes2Db,
    /* ⚠ El abierto no: cobra interés POR PERÍODO, y con períodos de 14 días serían
       26 intereses al año en vez de 24. Sigue con su quincena. */
    ...(primerCobroSemana && !esAbierto && { diaCobroSemana: diaCobroSemanaDb, primerCobro: primerCobroSemana }),
    ...(primerCobroQuincenaMes && { primerCobro: primerCobroQuincenaMes }),
    interesPorMes: interesPorMesDb && !esAbierto,
  })
  // Sobre saldo con una cuota que no cubre ni el interes del primer periodo: el
  // prestamo no amortiza nunca y la tabla degenera en un globo gigante. Se corta
  // aca con los numeros que el prestamista necesita para corregir.
  if (calc.cuotaInsuficiente) {
    return Response.json({
      error: `Esa cuota no alcanza a cubrir el interés. El primer período genera $${calc.interesPrimerPeriodo.toLocaleString('es-CO')} de interés, así que con una cuota menor la deuda nunca baja. Cuota mínima: $${calc.cuotaMinima.toLocaleString('es-CO')}. Para terminar de pagar en el plazo elegido: $${calc.cuotaSugerida.toLocaleString('es-CO')}.`,
      cuotaInsuficiente: true,
      interesPrimerPeriodo: calc.interesPrimerPeriodo,
      cuotaMinima: calc.cuotaMinima,
      cuotaSugerida: calc.cuotaSugerida,
    }, { status: 400 })
  }

  if (prestamoDevuelveMenosDeLoPrestado({ totalAPagar: calc.totalAPagar, montoPrestado })) {
    return Response.json({
      error: mensajePrestamoConPerdida({
        totalAPagar: calc.totalAPagar, montoPrestado,
        numPeriodos: calc.numPeriodos, frecuencia,
      }),
      prestamoConPerdida: true,
      totalAPagar: calc.totalAPagar,
      montoPrestado,
      numPeriodos: calc.numPeriodos,
    }, { status: 400 })
  }

  const { totalAPagar, cuotaDiaria, fechaFin: fechaFinCalc } = calc
  /* En un abierto, el «fin» es el primer corte de interés. Ver la nota de
     `diasPlazo` más abajo. */
  const fechaFin = primerCobroAbierto
    ? primerCobroAbierto
    : esAbierto
    ? fechaDePeriodo(1, {
        fechaInicio: new Date(`${fechaInicio}T05:00:00.000Z`),
        freq, diasPeriodo: calc.diasPeriodo,
        // El quincenal «Mes completo» corta en sus dos días (ver arriba).
        ...(corteQuincenalMC && { diaCobroMes: diaCobroMesDb, diaCobroMes2: diaCobroMes2Db }),
      })
    : fechaFinCalc
  const modoInteresFinal = calc.modoInteres  // 'manual' si hubo cuotaManual

  // Validar abono vs total
  if (abono > totalAPagar) {
    return Response.json({ error: 'El abono no puede ser mayor al total a pagar' }, { status: 400 })
  }

  /* ══ CADA TIPO DE ABONO TIENE SU PROPIO TECHO ═════════════════════════════
   *
   * En un abierto la deuda arranca siendo SOLO EL CAPITAL: el interés nace
   * cuando cada período cierra. Así que el tope de arriba —el total a pagar— no
   * dice nada útil aquí, y sin estos dos el préstamo puede nacer debiendo menos
   * de lo que se prestó, que es la señal de que las cuentas ya no cuadran.
   *
   *   · a CAPITAL: no se puede abonar más capital del que hay.
   *   · a INTERÉS: no se puede haber pagado más interés del que ha corrido.
   *     Lo que ha corrido se pregunta a `devengosPendientes`, que es la misma
   *     función que va a asentar esos períodos un momento después
   *     (`devengarAlCrear`), así que la guardia y el hecho no pueden discrepar. */
  let abonoPagaElPeriodoEnCurso = false
  // Lo que puso como interés por encima del calendario: ver `NOTA_INTERES_YA_COBRADO`.
  let interesYaCobrado = 0
  /* ⚠ PARTIDO, COMO EN LA TARJETA (10 nov 2026). «El 31 me pagó 15 mil de
     interés y 160 de capital» (Créditos pete). Un solo pago «Cuotas» dejaba al
     sistema adivinar el reparto —y adivinaba otro— y su capital no bajaba el
     interés de los meses siguientes. Así se guardan dos pagos: uno de interés y
     otro de capital con la fecha en que llegó. */
  const separado = tipoAbono === 'separado'
  const abonoInteres = separado ? Math.round(Number(abonoPrevioInteres) || 0) : (tipoAbono === 'intereses' ? abono : 0)
  const abonoCapital = separado ? Math.round(Number(abonoPrevioCapital) || 0) : 0
  const diaCapital = typeof fechaAbonoCapital === 'string' ? fechaAbonoCapital.slice(0, 10) : ''
  /* Los pagos que deja el abono previo. UNA lista para las DOS ramas de creación
     (la normal y la que espera aprobación): partido, el interés con la fecha del
     préstamo y el capital con la suya; si no, un solo pago del tipo elegido. Las
     dos llevan la nota de abono previo, que es lo que lo marca como migrado. */
  /* El recargo que sube la deuda en el interés de más (ver `interesYaCobrado`).
     El mismo movimiento que un recargo de la hoja de pago: fila `recargo` y
     `totalAPagar` arriba. Con fecha del préstamo: no es de ningún día de caja. */
  const apuntarInteresYaCobrado = async (tx, prestamoId) => {
    if (!(interesYaCobrado > 0)) return
    await tx.pago.create({
      data: {
        prestamoId, organizationId, cobradorId: session.user.id,
        montoPagado: interesYaCobrado, tipo: 'recargo',
        fechaPago: new Date(`${fechaInicio}T05:00:00.000Z`),
        nota: NOTA_INTERES_YA_COBRADO,
      },
    })
    await tx.prestamo.update({ where: { id: prestamoId }, data: { totalAPagar: { increment: interesYaCobrado } } })
  }
  const partesDelAbono = separado
    ? [
        { monto: abonoInteres, tipo: 'intereses', fecha: fechaInicio },
        { monto: abonoCapital, tipo: 'capital', fecha: diaCapital },
      ].filter((x) => x.monto > 0)
    : [{ monto: abono, tipo: tipoAbono, fecha: fechaInicio }]
  if (separado) {
    /* «Ambos» con el interés vacío lo mandaba todo a capital sin decir nada
       (Federico, Créditos pete, 10 nov 2026). Si todo fue a capital, es «Capital». */
    if (abono > 0 && !(abonoInteres > 0)) {
      return Response.json({ error: 'Pon cuánto fue de interés. Si todo fue a capital, elige «Capital».' }, { status: 400 })
    }
    if (abonoInteres < 0 || abonoCapital < 0 || abonoInteres + abonoCapital !== Math.round(abono)) {
      return Response.json({ error: 'Lo de interés más lo de capital tiene que dar el abono completo.' }, { status: 400 })
    }
    if (abonoCapital > 0) {
      const hoyCol = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(diaCapital) || diaCapital < fechaInicio || diaCapital > hoyCol) {
        return Response.json({ error: 'Pon la fecha en que le abonó el capital: entre el día del préstamo y hoy.' }, { status: 400 })
      }
    }
  }
  if (esAbierto && abono > 0 && tipoAbono !== 'completo') {
    const capital = Number(montoPrestado)
    if (separado && abonoCapital > capital) {
      return Response.json({
        error: `Como abono a capital no puede pasar de $${Math.round(capital).toLocaleString('es-CO')}, que es lo que prestaste.`,
      }, { status: 400 })
    }
    if (tipoAbono === 'capital' && abono > capital) {
      return Response.json({
        error: `Como abono a capital no puede pasar de $${Math.round(capital).toLocaleString('es-CO')}, que es lo que prestaste.`,
      }, { status: 400 })
    }
    if (abonoInteres > 0) {
      // Como va a quedar guardado: con el capital partido en su fecha y la regla del mes.
      const pagosDelAbono = abonoCapital > 0
        ? [{ tipo: 'capital', montoPagado: abonoCapital, fechaPago: `${diaCapital}T05:00:00.000Z` }]
        : []
      const corridos = devengosPendientes({
        modoInteres: 'solo_interes', sinPlazo: true, interesPorMes: interesPorMesDb,
        montoPrestado: capital, tasaInteres: Number(tasaInteres),
        frecuencia: freq, fechaInicio,
        diaCobroMes: diaCobroMesDb, diaCobroMes2: diaCobroMes2Db,
        diaCobroSemana: diaCobroSemanaDb,
        primerCobro: primerCobroAbierto ?? calc.primerCobro ?? null,
        pagos: pagosDelAbono, devengos: [], cuotasAmortizacion: [],
      })
      const cerrado = corridos.reduce((a, d) => a + (Number(d.interes) || 0), 0)
      /* ⚠ Y EL PERÍODO QUE CORRE, SI YA LO PAGÓ POR ADELANTADO (10 nov 2026).
         «El 5 me abonó el total de los intereses, para dar la quincena del 20»
         (Créditos pete). La hoja de pago ya lo acepta y asienta ese período;
         al pasar el préstamo se rechazaba. Se admite UN período por delante,
         entero, y se asienta después de crear (`asentarPeriodoPagadoAlCrear`). */
      const enCurso = periodoEnCursoAbierto({
        modoInteres: 'solo_interes', sinPlazo: true, interesPorMes: interesPorMesDb,
        montoPrestado: capital, tasaInteres: Number(tasaInteres),
        frecuencia: freq, fechaInicio,
        diaCobroMes: diaCobroMesDb, diaCobroMes2: diaCobroMes2Db,
        diaCobroSemana: diaCobroSemanaDb,
        primerCobro: primerCobroAbierto ?? calc.primerCobro ?? null,
        pagos: pagosDelAbono, devengos: corridos.map((d) => ({ periodo: d.periodo, interes: d.interes })), cuotasAmortizacion: [],
      })
      const techo = cerrado + (enCurso?.interesPeriodo ?? 0)
      /* ⚠ ÉL DICE CUÁNTO FUE INTERÉS (11 nov 2026). Aquí se rechazaba lo que
         pasara del calendario («De interés solo cabe…»), y el prestamista tenía
         que mandar la diferencia a capital: el capital le quedaba más bajo que
         en su tarjeta. «Que yo ponga mi vaina: tanto interés y tanto capital»
         (Créditos pete). Lo de más se apunta como interés ya cobrado: sube la
         deuda en lo mismo que la paga, y el capital queda como lo escribió. */
      if (abonoInteres > techo) interesYaCobrado = Math.round(abonoInteres - techo)
      abonoPagaElPeriodoEnCurso = (enCurso?.interesPeriodo ?? 0) > 0 && abonoInteres > cerrado
    }
  }

  /* ⚠ EL MISMO PERMISO QUE EN LA HOJA DE PAGO. Registrar un pago de solo
     interés en un préstamo sin tabla SUBE la deuda de un cliente real, y por eso
     `app/api/prestamos/[id]/pagos/route.js` se lo prohíbe al cobrador que no
     tiene el permiso de gestionar préstamos. La creación la puede hacer un
     cobrador, así que sin esto el selector le abría por la puerta de atrás lo
     que el flujo normal le cierra por delante. */
  if (esAbierto && abonoInteres > 0 && rol === 'cobrador') {
    const quien = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { puedeGestionarPrestamos: true },
    })
    if (!quien?.puedeGestionarPrestamos) {
      return Response.json({
        error: 'No tienes permiso para registrar abonos de solo interés.',
      }, { status: 403 })
    }
  }

  // Leer config de modo estricto de la organización
  const orgConfig = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { capitalEstricto: true, requiereAprobacionPrestamos: true, seguroSeDescuenta: true },
  })
  const modoEstricto = !!orgConfig?.capitalEstricto
  const esPendiente = rol === 'cobrador' && !!orgConfig?.requiereAprobacionPrestamos
  /* ⚠ EL QUE REEMPLAZA A UNO BORRADO (14 dic 2026). Borrar un préstamo de un
     día cerrado no devuelve su desembolso; crearlo otra vez lo sacaba DOS
     veces (Prestamos juan: 19 casos, $24.096.600). Si el formulario dice que
     este reemplaza al borrado, nace como un corregido: su plata ya se contó.
     Ver lib/dinero/reemplazo-borrado.js. */
  const reemplazaBorrado = !corrigeA && typeof body.reemplazaBorrado === 'string' && body.reemplazaBorrado ? body.reemplazaBorrado : null
  if (reemplazaBorrado) {
    const [borrado] = await borradosParaReemplazar(prisma, { organizationId, clienteNombre: cliente.nombre, id: reemplazaBorrado })
    if (!borrado) {
      return Response.json({ error: 'Ese préstamo borrado ya no se puede reemplazar. Crea este como uno nuevo.' }, { status: 400 })
    }
    if (esPendiente || (rol !== 'owner' && borrado.borradoPor !== session.user.id)) {
      return Response.json({ error: 'Solo el dueño o quien lo borró puede decir que este lo reemplaza.' }, { status: 403 })
    }
    correccion = { salio: borrado.salio, cobrado: borrado.cobrado, reemplazo: true }
  }
  const idReemplazado = corrigeA || reemplazaBorrado
  /* ⚠ «ANTES DE ESTE PRÉSTAMO, ¿CUÁNTA PLATA TENÍAS?» (Carlos, 4 dic 2026).
     El capital ya no se pregunta al abrir la cuenta sino al entregar el primer
     préstamo nuevo: lo que pasó antes —el cuaderno entero— queda dentro de la
     cifra, y este préstamo resta de ella. Solo el dueño la dice; un cobrador
     que la mande se ignora. Plan 2026-12-04-capital-correcto. */
  const asentarPlata = rol === 'owner' && !esPendiente && !correccion && body.yaEstabaEnLaCalle !== true && Array.isArray(body.plataDeHoy?.cuentas)
  if (asentarPlata && !(await cuentasDeLaPlataSonDelNegocio(prisma, organizationId, body.plataDeHoy.cuentas))) {
    return Response.json({ error: 'Revisa cuánta plata tenías' }, { status: 400 })
  }
  /* Lo que se descuenta del desembolso por el seguro (lib/dinero/seguro.js). Ni
     la carga masiva ni una corrección entregan plata: no se descuenta nada. */
  const seguroDescontado = correccion || body.yaEstabaEnLaCalle === true
    ? 0
    : seguroADescontar({ seguroSeDescuenta: orgConfig?.seguroSeDescuenta, seguro, montoSeguro })
  if (seguroDescontado > 0 && seguroDescontado >= Number(montoPrestado)) {
    return Response.json({ error: ERROR_SEGURO_EXCEDE }, { status: 400 })
  }

  // Normalizar inyección previa (si viene del frontend al elegir "inyectar y continuar")
  const inyeccionMonto = Number(inyeccionPrevia?.monto) || 0
  const inyeccionDescripcion = typeof inyeccionPrevia?.descripcion === 'string'
    ? inyeccionPrevia.descripcion.trim()
    : ''

  let socioPorcentajeDb = null
  if (socioId) {
    const socioValido = await prisma.socio.findFirst({
      where: { id: socioId, organizationId },
      select: { id: true, porcentajeDefault: true },
    })
    if (!socioValido) {
      return Response.json({ error: 'Socio no encontrado' }, { status: 400 })
    }
    socioPorcentajeDb = socioPorcentaje !== undefined
      ? normalizarPorcentajeSocio(socioPorcentaje)
      : (socioValido.porcentajeDefault ?? null)
  }

  // El ensayo de Lucas termina aquí: todo validado y calculado, nada escrito.
  if (body.soloCalcular === true) {
    return Response.json({
      soloCalculo: true, totalAPagar, cuotaDiaria, numPeriodos: calc.numPeriodos, fechaFin,
      modoInteres: modoInteresFinal, frecuencia: freq, seguroDescontado, pendienteAprobacion: esPendiente,
    })
  }

  // Crear préstamo y actualizar estado del cliente en transacción
  // La fila del capital antes de la transacción: dentro, dos a la vez se traban (`asegurarCapital`).
  if (!esPendiente) await asegurarCapital(prisma, organizationId)
  const prestamo = await prisma.$transaction(async (tx) => {
    if (!esPendiente) {
      // Lock + lectura del capital actual
      const capRow = await tx.$queryRaw`
        SELECT id, saldo FROM Capital WHERE organizationId = ${organizationId} FOR UPDATE
      `
      const tieneCapital = Array.isArray(capRow) && capRow.length > 0
      let saldoCap = tieneCapital ? Number(capRow[0].saldo || 0) : 0

      // La foto va primero y DESPUÉS del candado: dos préstamos a la vez no la
      // asientan dos veces (el segundo ya la ve dicha).
      // Y solo en el primer préstamo nuevo: a quien ya prestó no se le rehace la caja.
      if (asentarPlata && !(await yaDijoSuPlata(tx, organizationId)) && !(await yaPrestoNuevo(tx, organizationId))) {
        const foto = await anotarPlataDeHoyPorCuenta(tx, {
          organizationId, dice: body.plataDeHoy.cuentas, usuarioId: session.user.id, fecha: fechaCorta(session.user.country),
        })
        saldoCap = foto.despues
      }

      if (inyeccionMonto > 0 && tieneCapital) {
        await registrarMovimientoCapital(tx, {
          organizationId,
          tipo: 'inyeccion',
          monto: inyeccionMonto,
          descripcion: inyeccionDescripcion || `Inyección al crear préstamo - ${cliente.nombre}`,
          referenciaTipo: 'caja_capital_manual',
          rutaId: rutaIdCapital,
          creadoPorId: session.user.id,
        })
        saldoCap += inyeccionMonto
      }

      // Al corregir no sale plata: la del préstamo viejo ya salió en su día.
      if (modoEstricto && tieneCapital && !correccion) {
        const neto = Number(montoPrestado) - abono - seguroDescontado
        if (saldoCap < neto) {
          faltanteCapital = neto - saldoCap
          saldoCapitalActual = saldoCap
          throw new Error('CAPITAL_INSUFICIENTE')
        }
      }
    }

    const nuevo = await tx.prestamo.create({
      data: {
        clienteId,
        organizationId,
        creadoPorId: session.user.id,
        montoPrestado: Number(montoPrestado),
        tasaInteres:   Number(tasaInteres),
        totalAPagar,
        cuotaDiaria,
        frecuencia:    freq,
        modoInteres:   modoInteresFinal,
        interesPorMes: interesPorMesDb,
        interesMesCompleto: mesCompletoDb,
        interesAdelantado: modoInteresFinal === 'solo_interes' && !!interesAdelantado && !esAbierto,
        sinPlazo: esAbierto,
        ...(typeof nombreProducto === 'string' && nombreProducto.trim() && { nombreProducto: nombreProducto.trim().slice(0, 100) }),
        // Lo pactado que no cabe en los números (15 nov 2026). Ver `Prestamo.nota`.
        ...(limpiarNota(body.nota) && { nota: limpiarNota(body.nota) }),
        diaCobroSemana: diaCobroSemanaDb,
        diaCobroMes:    diaCobroMesDb,
        diaCobroMes2:   diaCobroMes2Db,
        // La fecha del primer cobro se guarda con el prestamo. Sin ella, al leer
        // se volveria a derivar el calendario viejo —un mes entero desde que se
        // entrego el dinero, y despues anclado al dia de corte— y el prestamo
        // tendria dos verdades: una en su tabla y otra en «proximo cobro».
        ...(calc.primerCobro ? { primerCobro: calc.primerCobro } : {}),
        ...(primerCobroAbierto ? { primerCobro: primerCobroAbierto } : {}),
        ...(socioId && { socioId, ...(socioPorcentajeDb != null && { socioPorcentaje: socioPorcentajeDb }) }),
        ...(Array.isArray(calc.capitalExtra) && calc.capitalExtra.length > 0 && { capitalExtra: calc.capitalExtra }),
        /* ⚠ EN UN ABIERTO, `diasPlazo` Y `fechaFin` SON EL PRIMER PERÍODO, no
           un vencimiento. Las dos columnas son NOT NULL y las leen 79
           archivos: hacerlas nulas era el cambio grande que este diseño evita.
           Guardan el primer corte de interés, que es cierto, y la pantalla
           enseña «Abierto» en vez de una fecha. Sin esto, un abierto sin plazo
           en el cuerpo grababa `NaN` y la fila no entraba. */
        diasPlazo:     esAbierto ? calc.diasPeriodo : calc.numPeriodos * calc.diasPeriodo,
        fechaInicio:   new Date(`${fechaInicio}T05:00:00.000Z`),
        fechaFin,
        seguro:        !!seguro,
        ...(seguro && montoSeguro > 0 && { montoSeguro: Number(montoSeguro) }),
        ...(esPendiente && { estado: 'pendiente_aprobacion', cuentaDesembolso, cuentaDesembolsoId }),
      },
    })

    // El permiso se gasta con el préstamo, o no se gasta: dos guardados a la
    // vez con el mismo permiso no hacen dos cartulinas.
    if (permisoAUsar) {
      const { count } = await tx.permisoPrestamo.updateMany({
        where: { id: permisoAUsar, estado: 'aprobado' },
        data: { estado: 'usado', usadoEn: new Date(), prestamoId: nuevo.id },
      })
      if (count === 0) throw new Error('PERMISO_USADO')
    }

    if (Array.isArray(calc.tablaAmortizacion) && calc.tablaAmortizacion.length > 0) {
      await tx.cuotaAmortizacion.createMany({
        data: calc.tablaAmortizacion.map((p) => ({
          prestamoId: nuevo.id,
          numeroPeriodo: p.numeroPeriodo,
          capital: p.capital,
          interes: p.interes,
          cuotaTotal: p.cuotaTotal,
          saldoRestante: p.saldoRestante,
          fechaEsperada: p.fechaEsperada,
          pagado: 0,
        })),
      })
    }

    if (!esPendiente) {
      await tx.cliente.update({
        where: { id: clienteId },
        data:  { estado: 'activo' },
      })

      /* ⚠ EL SEGURO NO TOCA LA PLATA (decisión del dueño, 17 oct 2026, noche).
         Del 17 oct a las 3:41 p. m. a las 8 p. m. se descontó de lo entregado
         (#51) y PRESTA MIL —que lo usa en más de la mitad de sus préstamos y lo
         separa como ganancia aparte— dejó de cuadrar la caja: «renovamos por
         400 mil y acá dice 104». Volvió la regla de siempre: sale el monto
         completo, el seguro se guarda en su campo y la caja solo lo informa.
         ⚠ SALVO el negocio que lo descuenta de lo que entrega (30 nov 2026,
         Inversiones fénix): ahí sale el monto MENOS el seguro, con su marca. */
      await registrarMovimientoCapital(tx, {
        organizationId,
        tipo: 'desembolso',
        monto: Number(montoPrestado) - seguroDescontado,
        /* ⚠ EL PRÉSTAMO QUE YA ESTABA EN LA CALLE LLEVA SU MARCA (DETALLES-CARTERA
           #2). Pasar el cuaderno crea préstamos que no salieron hoy de la caja;
           sin abono previo no había cómo reconocerlos y el Inicio decía «3
           préstamos entregados $700.000». «(carga masiva)» es la marca que ya
           leen `prestamosMigrados` y `esAsientoDeMigracion` (abono-previo.js),
           la misma de la importación de Excel. */
        descripcion: correccion
          ? `Desembolso ${MARCA_CORREGIDO} - ${cliente.nombre}`
          : body.yaEstabaEnLaCalle === true
          ? `Desembolso (carga masiva) - ${cliente.nombre}`
          : `Desembolso préstamo a ${cliente.nombre}${marcaSeguroDescontado(seguroDescontado)}`,
        referenciaId: nuevo.id,
        referenciaTipo: 'prestamo',
        rutaId: rutaIdCapital,
        creadoPorId: session.user.id,
        metodoPago: cuentaDesembolso,
        metodoPagoId: cuentaDesembolsoId,
        // Corregido: esa plata salió con el préstamo viejo y sigue contada.
        noMueveCapital: !!correccion,
      })

      if (correccion) {
        /* Solo la diferencia de monto mueve la bolsa, y no el fajo: salió (o
           no salió) el día del préstamo viejo. `CORRIGEN_EL_LIBRO` la reconoce
           por el prefijo. */
        /* El reemplazo puede traer otro «ya pagó» que lo cobrado del borrado:
           esa diferencia también va aquí (en la corrección son iguales). */
        const ajuste = ajusteDelReemplazo({ salio: correccion.salio, cobrado: correccion.cobrado, monto: Number(montoPrestado), abono })
        if (ajuste !== 0) {
          await registrarMovimientoCapital(tx, {
            organizationId,
            tipo: 'ajuste',
            monto: Math.abs(ajuste),
            direccion: ajuste > 0 ? 'ingreso' : 'egreso',
            descripcion: correccion.reemplazo
              ? `${PREFIJO_CORRECCION} - ${cliente.nombre}: reemplaza al borrado, que era de $${correccion.salio.toLocaleString('es-CO')}${correccion.cobrado ? ` con $${correccion.cobrado.toLocaleString('es-CO')} cobrados` : ''}`
              : `${PREFIJO_CORRECCION} - ${cliente.nombre}: era de $${correccion.salio.toLocaleString('es-CO')} y es de $${Math.round(Number(montoPrestado)).toLocaleString('es-CO')}`,
            referenciaId: nuevo.id,
            referenciaTipo: 'prestamo_corregido',
            rutaId: rutaIdCapital,
            creadoPorId: session.user.id,
            metodoPago: cuentaDesembolso,
            metodoPagoId: cuentaDesembolsoId,
          })
        }
        // El viejo se va SIN reversos: sus asientos se quedan en su día.
        if (corrigeA) {
          await tx.pago.deleteMany({ where: { prestamoId: corrigeA } })
          await tx.prestamo.delete({ where: { id: corrigeA } })
        }
      }

      if (abono > 0) {
        for (const parte of partesDelAbono) {
          await tx.pago.create({
            data: {
              prestamoId:     nuevo.id,
              organizationId,
              cobradorId:     session.user.id,
              montoPagado:    parte.monto,
              /* Lo que dijo el prestamista que fue ese abono. Siempre 'completo'
                 fuera de un préstamo abierto — ver la validación de más arriba. */
              tipo:           parte.tipo,
              fechaPago:      new Date(`${parte.fecha}T05:00:00.000Z`),
              nota:           NOTA_ABONO_PREVIO_MANUAL,
            },
          })
        }
        await apuntarInteresYaCobrado(tx, nuevo.id)
        await refrescarTotalesPrestamo(tx, nuevo.id)
        await registrarMovimientoCapital(tx, {
          organizationId,
          tipo: 'recaudo',
          monto: abono,
          descripcion: `Abono previo préstamo en curso - ${cliente.nombre}`,
          referenciaId: nuevo.id,
          referenciaTipo: 'prestamo',
          // Es un recaudo de un cliente que SÍ tiene ruta: sin esto entra al
          // capital global y no a su sub-bolsa, y la ruta queda desviada. El
          // mismo olvido que dejó las 9 rutas de PRESTA MIL sin cuadrar.
          rutaId: cliente?.rutaId || null,
          creadoPorId: session.user.id,
          /* ⚠ LA MISMA CUENTA QUE EL DESEMBOLSO DE ESTA MISMA CREACIÓN.
           *
           * Sin esto el movimiento nacía con `metodoPago` en NULL, y
           * `resolverKey` (lib/capital.js) manda lo desconocido al cubo «Sin
           * registrar». O sea: las DOS MITADES DEL MISMO ACTO iban a cubos
           * distintos —el desembolso a la cuenta que eligió el prestamista, el
           * abono a ninguna—, que es el patrón exacto del que salieron las dos
           * pantallas diciendo $66.000 y $119.000.
           *
           * Medido en el espejo el 26 ago 2026: 1.269 movimientos,
           * $450.724.723, TODOS con la cuenta en NULL. A un negocio le cayeron
           * $33.495.100 en «Sin registrar» el día que migró su cartera.
           *
           * Va la del desembolso y no una pregunta nueva porque es el mismo
           * hecho: si dice que entregó el préstamo en efectivo, el abono que ya
           * le habían pagado también lo tiene en efectivo. */
          metodoPago: cuentaDesembolso,
          metodoPagoId: cuentaDesembolsoId,
          // Corregido: esos cobros ya entraron con el préstamo viejo.
          noMueveCapital: !!correccion,
        })
      }
    } else if (abono > 0) {
      // Guardar el abono previo pero sin movimiento de capital (se registra al aprobar)
      for (const parte of partesDelAbono) {
        await tx.pago.create({
          data: {
            prestamoId:     nuevo.id,
            organizationId,
            cobradorId:     session.user.id,
            montoPagado:    parte.monto,
            /* Lo que dijo el prestamista que fue ese abono. Siempre 'completo'
               fuera de un préstamo abierto — ver la validación de más arriba. */
            tipo:           parte.tipo,
            fechaPago:      new Date(`${parte.fecha}T05:00:00.000Z`),
            nota:           NOTA_ABONO_PREVIO_MANUAL,
          },
        })
      }
      await apuntarInteresYaCobrado(tx, nuevo.id)
      await refrescarTotalesPrestamo(tx, nuevo.id)
    }

    /* ⚠ EL ABONO PREVIO POR EL TOTAL CIERRA EL PRÉSTAMO (DETALLES-PRESTAMOS #70).
       Migrar un préstamo que ya terminó de pagar dejaba uno «activo» con saldo
       $0: el cliente no pasaba a «Listos para prestarles» y la ruta lo contaba
       como préstamo vivo. Igual que el último pago de un cobro: saldo cero,
       completado. (La solicitud pendiente no: se decide al aprobarla.) */
    if (!esPendiente && abono > 0) {
      const fresco = await tx.prestamo.findUnique({ where: { id: nuevo.id }, select: { totalAPagar: true, totalPagado: true } })
      if (fresco && Math.round((fresco.totalAPagar || 0) - (fresco.totalPagado || 0)) <= 0) {
        await tx.prestamo.update({ where: { id: nuevo.id }, data: { estado: 'completado' } })
        nuevo.estado = 'completado'
      }
    }

    return nuevo
  }, {
    /* El límite de la transacción, como el cobro (ver prestamos/[id]/pagos). En
       producción no se define y se queda en los 5 s de Prisma; en el espejo, con
       la base al otro lado de un túnel, crear con abono previo pasaba de 5 s y
       daba «Error interno» (DETALLES-PRESTAMOS #70). */
    timeout: Number(process.env.PRISMA_TX_TIMEOUT_MS) || 5000,
  })

  /* ── EL ABIERTO CON FECHA HACIA ATRÁS DEVENGA YA, NO AL AMANECER ──────────
   *
   * Reportado por Rhoders (FACIL) el 19 ago 2026, con la captura tomada un
   * minuto después de crear el préstamo: «debería salir en mora los intereses
   * que se deben […] y no al día, porque aún no ha pagado los intereses».
   *
   * Prestó $690.000 al 10% con fecha de inicio del 1 de julio, así que el
   * período que cerró el 1 de agosto ya se debía. El cron del devengo funciona
   * —corrió ese día a las 00:05 y no había nada que asentar— pero **el préstamo
   * se creó diez horas después**. Hasta el amanecer siguiente enseñaba una
   * deuda que no era y un «al día» que era mentira.
   *
   * No revienta la creación si falla: el préstamo ya está guardado y el cron lo
   * recoge esa noche. Ver lib/dinero/devengar.js. */
  if (esAbierto && !esPendiente) await devengarAlCrear(prisma, prestamo.id)
  // El abono previo ya pagó el período que corre: se asienta como en la hoja de pago.
  if (esAbierto && !esPendiente && abonoPagaElPeriodoEnCurso) {
    try { await asentarPeriodoPagadoAlCrear(prisma, prestamo.id) } catch (e) { console.error('[devengo] período pagado al crear ' + prestamo.id + ':', e?.message) }
  }

  logActividad({ session, accion: esPendiente ? 'solicitar_prestamo' : 'crear_prestamo', entidadTipo: 'prestamo', entidadId: prestamo.id, detalle: `${esPendiente ? 'Solicitud de préstamo' : 'Préstamo'} $${Number(montoPrestado).toLocaleString('es-CO')} a ${cliente.nombre}${abono > 0 ? ` (en curso, abono previo $${abono.toLocaleString('es-CO')})` : ''}`, ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() })
  if (correccion) {
    logActividad({ session, accion: 'eliminar_prestamo', entidadTipo: 'prestamo', entidadId: idReemplazado, detalle: `Préstamo de ${cliente.nombre} ${TEXTO_REEMPLAZADO} ${prestamo.id}. Su plata no se vuelve a contar`, ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() })
  }
  trackEvent({ organizationId, userId: session.user.id, evento: esPendiente ? 'solicitar_prestamo' : 'crear_prestamo', metadata: { monto: Number(montoPrestado) } })

  if (esPendiente) {
    /* Campana Y teléfono, por la misma puerta. ⚠ CON `href`: sin él la campana
       llevaba a la ficha del CLIENTE —que es a donde cae toda fila que trae
       `clienteId`— y no al préstamo que hay que aprobar. Además ahora la
       solicitud sale arriba del todo en la campana, con su botón de aprobar
       (`/api/notificaciones/pendientes`). */
    notificar({
      organizationId, para: 'owners', tipo: 'solicitud_prestamo',
      titulo: 'Préstamo por aprobar',
      mensaje: `${session.user.nombre} quiere prestarle ${plata(montoPrestado)} a ${cliente.nombre}.`,
      href: `/prestamos/${prestamo.id}`,
      datos: { prestamoId: prestamo.id, clienteId, monto: Number(montoPrestado), cobrador: session.user.nombre },
    })
  }

  return Response.json({ ...prestamo, pendienteAprobacion: esPendiente }, { status: 201 })
  } catch (err) {
    if (err?.message === 'CAPITAL_INSUFICIENTE') {
      return Response.json({
        error: 'Capital insuficiente para desembolsar este préstamo',
        capitalInsuficiente: true,
        faltante: Math.round(faltanteCapital),
        saldoActual: Math.round(saldoCapitalActual),
      }, { status: 400 })
    }
    if (err?.message === 'MONTO_INVALIDO') {
      return Response.json({ error: 'Revisa cuánta plata tenías' }, { status: 400 })
    }
    if (err?.message === 'PERMISO_USADO') {
      return Response.json({
        error: 'Ese permiso ya se usó en otro préstamo. Pídele otro al administrador.',
        necesitaPermiso: { estado: 'usado' },
      }, { status: 403 })
    }
    console.error('[POST /api/prestamos]', err)
    return Response.json({ error: 'Error interno del servidor' }, { status: 500 })
  }
}
