// app/api/prestamos/[id]/renovar/route.js
// Renueva un préstamo activo: liquida el saldo pendiente y crea uno nuevo.
// El cliente recibe en mano la diferencia (nuevoMonto - saldoPendiente).

import { getServerSession } from 'next-auth'
import { authOptions }      from '@/lib/auth'
import { prisma }           from '@/lib/prisma'
import { primerCobroElegido } from '@/lib/dinero/calendario'
import {
  calcularPrestamo, calcularSaldoPendiente, minimoParaRenovar,
  prestamoDevuelveMenosDeLoPrestado, mensajePrestamoConPerdida,
} from '@/lib/calculos'
import { registrarMovimientoCapital, asegurarCapital } from '@/lib/capital'
import { logActividad } from '@/lib/activity-log'
import { trackEvent }   from '@/lib/analytics'
import { refrescarTotalesPrestamo } from '@/lib/prisma-pago-helpers'
import { bloquearSiSuscripcionVencida } from '@/lib/suscripcion'
import { tasaDeFinanciar, MODO_FINANCIAR, DIAS_POR_PERIODO } from '@/lib/financiar'
import { efectivoDeLaRenovacion } from '@/lib/dinero/efectivo-renovacion'
import { seguroADescontar, marcaSeguroDescontado } from '@/lib/dinero/seguro'
import { perdidosDelCliente, textoClienteEnPerdidos } from '@/lib/dinero/cliente-en-perdidos'
import { capitalEnCalle } from '@/lib/dinero/reparto'
import { getLocalDateStr } from '@/lib/i18n'

async function cobradorPuedeGestionarPrestamos(userId) {
  const cobrador = await prisma.user.findUnique({
    where: { id: userId },
    select: { puedeGestionarPrestamos: true, puedeCrearPrestamos: true },
  })
  return Boolean(cobrador?.puedeGestionarPrestamos ?? cobrador?.puedeCrearPrestamos)
}

export async function POST(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  const bloqueoSub = await bloquearSiSuscripcionVencida(session)
  if (bloqueoSub) return bloqueoSub

  const puedeGestionar = session.user.rol === 'owner'
    ? true
    : (session.user.rol === 'cobrador' && await cobradorPuedeGestionarPrestamos(session.user.id))

  const { organizationId, id: userId } = session.user
  const { id: prestamoId } = await params

  const body = await request.json()
  /* ══ FINANCIAR EL SALDO ═══════════════════════════════════════════════════
     Es esta misma renovación sin entregar plata: se cierra el préstamo por lo
     que debe y se abre uno nuevo desde HOY con esa deuda más el interés que se
     pactó. Ver `lib/financiar.js`, con la cita de PRESTA MIL.

     ⚠ LAS TRES CIFRAS LAS DECIDE EL SERVIDOR, NO LA PANTALLA:
       · la deuda, en el momento de guardar. Si entra un pago entre que se abre
         la hoja y se confirma, con la cifra de la pantalla «sobraría» algo y
         esta ruta lo mandaría a entregar en efectivo: plata que no existe
         saliendo del fajo del cobrador;
       · la tasa, desde el interés en pesos —que es como se pacta en la puerta—;
       · la fecha de inicio: hoy, en el país del negocio. */
  const financiar = body.financiar === true

  if (!puedeGestionar) {
    return Response.json({
      error: financiar ? 'No tienes permiso para financiar préstamos' : 'No tienes permiso para renovar préstamos',
    }, { status: 403 })
  }

  const { montoPrestado, tasaInteres, diasPlazo, fechaInicio, frecuencia, modoInteres, seguro, montoSeguro, cuotaManual,
    metodoPago: metodoPagoDesembolso, metodoPagoId: metodoPagoIdDesembolso } = body

  /* ⚠ POR DÓNDE SALE LA DIFERENCIA QUE SE ENTREGA.
     La renovación ni leía este campo, así que su desembolso quedaba siempre sin
     método y se leía como efectivo. Si el prestamista renovaba pagando por
     Nequi, la cuenta del día le pedía al cobrador un fajo que nunca tuvo — el
     mismo fallo que ya se corrigió en la tarjeta «lo que prestó hoy», pero en
     el otro extremo.

     Mismo criterio que al crear un préstamo (`app/api/prestamos/route.js:319`):
     sin método se asume efectivo, que es el caso normal en gota a gota. */
  const cuentaDesembolso = metodoPagoDesembolso === 'transferencia' ? 'transferencia' : 'efectivo'
  const cuentaDesembolsoId = cuentaDesembolso === 'transferencia' ? (metodoPagoIdDesembolso || null) : null

  const freq = frecuencia || 'diario'
  // Modo de interes para la renovacion. Default 'fijo' (el modelo nuevo);
  // si el front lo manda explicito, se respeta.
  const modoRenovacion = ['fijo', 'unico', 'saldo', 'manual', 'solo_interes', 'lineal', 'lineal_dinamico'].includes(modoInteres) ? modoInteres : 'fijo'
  if (!['diario', 'semanal', 'quincenal', 'mensual'].includes(freq)) {
    return Response.json({ error: 'Frecuencia no válida' }, { status: 400 })
  }
  const interesFinanciado = financiar ? Math.round(Number(body.interes)) : null
  if (financiar) {
    if (!Number.isFinite(interesFinanciado) || interesFinanciado < 0) {
      return Response.json({ error: 'Di cuánto le cobras por financiar (puede ser $0).' }, { status: 400 })
    }
  } else {
    if (!montoPrestado || Number(montoPrestado) <= 0) {
      return Response.json({ error: 'El monto debe ser mayor a 0' }, { status: 400 })
    }
    if (tasaInteres == null || tasaInteres === '' || Number(tasaInteres) < 0) {
      return Response.json({ error: 'La tasa de interés no es válida' }, { status: 400 })
    }
  }
  if (!diasPlazo || Number(diasPlazo) <= 0) {
    return Response.json({ error: 'El plazo debe ser mayor a 0' }, { status: 400 })
  }
  if (!fechaInicio && !financiar) {
    return Response.json({ error: 'La fecha de inicio es requerida' }, { status: 400 })
  }

  // Cargar préstamo original
  const original = await prisma.prestamo.findFirst({
    where: { id: prestamoId, organizationId },
    include: {
      cliente: { select: { id: true, nombre: true, rutaId: true, montoMaximoPrestamo: true } },
      pagos:   { select: { id: true, montoPagado: true, fechaPago: true, tipo: true } },
      /* ⚠ SIN ESTO UN PRÉSTAMO ABIERTO SALE «AL DÍA» SIEMPRE: su mora es el
         interés devengado sin pagar, y un campo que no se pide vale `undefined`
         —no da error, decide en silencio—. Ver lib/dinero/devengar.js. */
      devengos: { select: { periodo: true, interes: true } },
      /* ⚠ `fechaEsperada` HACE FALTA: `minimoParaRenovar` suma el interés de
         las cuotas VENCIDAS (#18). Sin la fecha, el servidor no veía ninguna
         vencida y liquidaba menos que la ficha: la diferencia salía en billetes
         (medido en el espejo, $70.000 de un préstamo de $400.000). */
      cuotasAmortizacion: { select: { numeroPeriodo: true, capital: true, interes: true, cuotaTotal: true, pagado: true, interesPagado: true, fechaEsperada: true }, orderBy: { numeroPeriodo: 'asc' } },
    },
  })

  if (!original) return Response.json({ error: 'Préstamo no encontrado' }, { status: 404 })
  if (session.user.rol === 'cobrador' && !(session.user.rutaIds ?? []).includes(original.cliente.rutaId)) {
    return Response.json({ error: 'No tienes acceso a este préstamo' }, { status: 403 })
  }
  if (original.estado !== 'activo') {
    return Response.json({ error: 'Solo se pueden renovar préstamos activos' }, { status: 400 })
  }

  /* Cliente con un préstamo en perdidos —incluido el que se renueva—: el
     cobrador no le renueva, el dueño confirma (DETALLES-PRESTAMOS #17). */
  const enPerdidos = await perdidosDelCliente(prisma, { organizationId: session.user.organizationId, clienteId: original.clienteId })
  if (enPerdidos) {
    const aviso = textoClienteEnPerdidos(enPerdidos)
    if (session.user.rol !== 'owner') {
      return Response.json({ error: `${aviso} Solo el dueño puede renovarle.`, clienteEnPerdidos: enPerdidos }, { status: 403 })
    }
    if (body.confirmarClienteEnPerdidos !== true) {
      return Response.json({ error: `${aviso} Confirma que quieres renovarle igual.`, clienteEnPerdidos: enPerdidos, requiereConfirmar: true }, { status: 409 })
    }
  }

  const saldoPendiente = calcularSaldoPendiente(original)

  /* ══ LO QUE SE LIQUIDA AL RENOVAR: LO QUE EL CLIENTE DEBE ═══════════════════
   *
   * ⚠ AQUÍ SE USABA `calcularCapitalRestante` PARA TODOS, y en los modos sin
   * tabla eso entrega de más. Lo reportó el dueño de PRESTA MIL con dos casos
   * del mismo día:
   *
   *   «acabo de hacer una renovación de cien mil, pero el cliente me debía
   *    cincuenta mil. Acá me está mostrando cincuenta y ocho cuatrocientos,
   *    cuando en realidad debería decir cincuenta»
   *
   * MARIA GÓMEZ, reconstruido de la base: le prestaron $150.000 a devolver
   * $180.000 (cuota $6.000 × 30 días). Pagó $130.000, así que le faltan
   * $50.000 — y eso es lo que el cobrador tiene en la cabeza y en la cartulina.
   *
   * El sistema repartía esos $130.000 proporcionalmente —16,67% a interés— y
   * concluía que el capital pendiente eran $41.667. Con eso, al renovar por
   * $100.000 le entregaba $58.333 en vez de $50.000: $8.333 de más POR CADA
   * renovación, en efectivo, de la caja del cobrador.
   *
   * El reparto proporcional NO está mal —es correcto para saber cuánta plata
   * propia sigue en la calle— pero responde otra pregunta. Al renovar, lo que
   * se liquida es LA DEUDA: lo que el cliente pactó devolver y todavía no ha
   * devuelto.
   *
   * CON TABLA sí manda el capital: ahí el interés futuro no está devengado y
   * cobrarlo al renovar sería cobrar un interés que nunca corrió. Son el 6% de
   * la cartera y el comentario original hablaba de ellos.
   *
   * ⚠ Y LA CUENTA VIVE EN `minimoParaRenovar`, NO AQUÍ. Estaba escrita a mano
   * en este archivo y otra vez en la pantalla, y las dos se separaron: el
   * servidor se arregló y la pantalla no, así que enseñaba una entrega que
   * luego no se registraba. Si hay que cambiar la regla, se cambia allí. */
  const minimoRenovacion = minimoParaRenovar(original)

  /* El capital que de verdad seguía en la calle, medido con el reparto ANTES de
     cerrar el viejo (con su total pactado intacto). Ver `interesArrastrado` abajo. */
  const capitalQueSigueAfuera = capitalEnCalle(original)

  if (financiar && !(minimoRenovacion > 0)) {
    return Response.json({ error: 'Este préstamo no debe nada: no hay saldo que financiar.' }, { status: 400 })
  }
  /* Las cifras con las que se guarda. Al financiar: la deuda de AHORA, la tasa
     que reproduce el interés en pesos, cuota fija y desde hoy. */
  const montoFinal = financiar ? minimoRenovacion : Number(montoPrestado)
  /* La tasa MENSUAL que cobra ese interés en ese plazo: en `fijo` la tasa es por
     mes, y sin repartirla un plazo de 8 semanas cobraba el interés dos veces.
     Las cuotas se cuentan como `calcularPrestamo`. Ver `tasaDeFinanciar`. */
  const tasaFinal = financiar
    ? tasaDeFinanciar(minimoRenovacion, interesFinanciado, {
      periodos: Math.ceil(Number(diasPlazo) / (DIAS_POR_PERIODO[freq] ?? 1)), frecuencia: freq,
    })
    : Number(tasaInteres)
  const modoFinal = financiar ? MODO_FINANCIAR : modoRenovacion
  const fechaInicioFinal = financiar ? getLocalDateStr(session.user.country ?? 'co') : fechaInicio

  // Al financiar no sale plata nueva: el tope del cliente mide lo que se le presta, no lo que ya debe.
  if (!financiar && original.cliente.montoMaximoPrestamo && montoFinal > original.cliente.montoMaximoPrestamo) {
    return Response.json({
      error: `El monto supera el tope de este cliente (${Math.round(original.cliente.montoMaximoPrestamo).toLocaleString('es-CO')})`,
    }, { status: 400 })
  }

  // El nuevo monto debe cubrir al menos el capital adeudado
  if (montoFinal < minimoRenovacion) {
    return Response.json({
      error: `El nuevo monto debe ser al menos $${Math.round(minimoRenovacion).toLocaleString('es-CO')} (capital adeudado)`,
    }, { status: 400 })
  }

  // Seguro opcional en la renovacion (mismo comportamiento que crear: se suma al total)
  const conSeguro = !!seguro
  const montoSeguroNum = conSeguro ? Number(montoSeguro) || 0 : 0
  if (montoSeguroNum < 0) {
    return Response.json({ error: 'El monto del seguro no puede ser negativo' }, { status: 400 })
  }

  // Calcular valores del préstamo nuevo.
  // IMPORTANTE: el seguro NO se suma a totalAPagar (igual que en crear normal);
  // se guarda en su campo `montoSeguro` aparte. Asi el saldo pendiente y el
  // cierre del prestamo se comportan identico a los prestamos normales.
  /* ══ EL DÍA DE COBRO SE HEREDA ═════════════════════════════════════════════
   *
   * Renovar no lo pasaba nunca, así que el préstamo nuevo nacía SIN día de
   * corte: un prestamista que tiene a todos sus clientes cerrados el 30 renovaba
   * y ese cliente se le iba al día que cayera la renovación. Justo lo que la
   * pantalla de renovar promete que no pasa —«los datos del préstamo siguen
   * enteros»— y lo único que no seguía.
   *
   * Solo si la frecuencia no cambia: un ancla del día 30 no significa nada en un
   * préstamo diario. La pantalla no ofrece cambiarlo, igual que no ofrece cambiar
   * la ruta: se hereda y ya.
   */
  /* ⚠ AL FINANCIAR NO SE HEREDA: «la fecha desde el día que financio y la final
     cuando se cumplan los 30 días» (PRESTA MIL). Heredado, el total no cambia
     pero la fecha final sí —a 30 días con corte el 5, el 5 del mes siguiente—, y
     la hoja ya le había prometido otra. */
  const mismaFrecuencia = freq === original.frecuencia && !financiar
  const diaCobroMesDb = mismaFrecuencia && (freq === 'mensual' || freq === 'quincenal')
    ? original.diaCobroMes : null
  const diaCobroMes2Db = mismaFrecuencia && freq === 'quincenal'
    ? original.diaCobroMes2 : null
  const diaCobroSemanaDb = mismaFrecuencia && (freq === 'semanal' || freq === 'quincenal')
    ? original.diaCobroSemana : null

  /* Un sábado sí y otro no: el préstamo nuevo arranca su ciclo de 14 días. El
     primer cobro lo puede mandar la pantalla; si no, el de siempre. */
  const primerCobroSemana = freq === 'quincenal' && Number.isInteger(diaCobroSemanaDb)
    && !Number.isInteger(diaCobroMesDb) && !Number.isInteger(diaCobroMes2Db)
    ? primerCobroElegido(`${String(fechaInicioFinal).slice(0, 10)}T05:00:00.000Z`, diaCobroSemanaDb, body.primerCobro)
    : null

  const cuotaManualNum = cuotaManual ? Number(cuotaManual) : undefined
  // Lo manda la pantalla, que lo hereda del préstamo anterior si sigue igual.
  const interesPorMesDb = body.interesPorMes === true && modoFinal === 'lineal' && freq === 'quincenal'
  const calc = calcularPrestamo({
    montoPrestado: montoFinal, tasaInteres: tasaFinal, diasPlazo, fechaInicio: fechaInicioFinal, frecuencia: freq, modoInteres: modoFinal,
    ...(cuotaManualNum > 0 && { cuotaManual: cuotaManualNum }),
    ...(modoFinal === 'solo_interes' && { interesAdelantado: !!body.interesAdelantado }),
    ...(Number.isInteger(diaCobroMesDb) && { diaCobroMes: diaCobroMesDb }),
    ...(Number.isInteger(diaCobroMes2Db) && { diaCobroMes2: diaCobroMes2Db }),
    ...(primerCobroSemana && { diaCobroSemana: diaCobroSemanaDb, primerCobro: primerCobroSemana }),
    interesPorMes: interesPorMesDb,
  })
  // Ver la guardia equivalente en POST /api/prestamos: una cuota que no cubre el
  // interes del primer periodo hace que el prestamo nunca amortice.
  if (calc.cuotaInsuficiente) {
    return Response.json({
      error: `Esa cuota no alcanza a cubrir el interés. El primer período genera $${calc.interesPrimerPeriodo.toLocaleString('es-CO')} de interés, así que con una cuota menor la deuda nunca baja. Cuota mínima: $${calc.cuotaMinima.toLocaleString('es-CO')}. Para terminar de pagar en el plazo elegido: $${calc.cuotaSugerida.toLocaleString('es-CO')}.`,
      cuotaInsuficiente: true,
    }, { status: 400 })
  }

  if (prestamoDevuelveMenosDeLoPrestado({ totalAPagar: calc.totalAPagar, montoPrestado: montoFinal })) {
    return Response.json({
      error: mensajePrestamoConPerdida({
        totalAPagar: calc.totalAPagar, montoPrestado: montoFinal,
        numPeriodos: calc.numPeriodos, frecuencia,
      }),
      prestamoConPerdida: true,
      totalAPagar: calc.totalAPagar,
      montoPrestado: montoFinal,
      numPeriodos: calc.numPeriodos,
    }, { status: 400 })
  }

  const { cuotaDiaria, fechaFin } = calc
  /* ⚠ SIN INTERÉS ES SIN INTERÉS. La cuota se redondea a la unidad del país y
     `cuota × cuotas` pasaba la deuda: extender $500.000 en 30 cuotas dejaba
     $501.000 (medido en el espejo, 17 oct 2026). Con $0 de interés —que es
     extender el plazo— la deuda queda exacta y la última cuota es la menor: un
     préstamo sin tabla se cobra hasta saldar (ver `plazo_no_es_tope`). */
  const totalAPagar = financiar && interesFinanciado === 0 ? Math.round(montoFinal) : calc.totalAPagar
  const modoInteresFinal = calc.modoInteres

  /* ══ LO QUE RECIBE EN MANO, EN BILLETES ══════════════════════════════════
   *
   * `minimoRenovacion` sale del reparto PROPORCIONAL: cada peso pagado lleva su
   * parte de capital y de interés, así que el capital que aún debe casi nunca
   * es redondo. Con un préstamo de $200.000 a 31 cuotas, el interés de $48.000
   * es el 19,3548…% del total y el capital pendiente queda en $80.645.
   *
   * El cálculo está BIEN —comprobado contra producción, reproduce al peso las
   * cifras guardadas— pero la consecuencia era que el cobrador tenía que
   * entregar $119.355 en la calle. El dueño: «deberían de cerrar exacto sin
   * esos dígitos».
   *
   * Se redondea al CENTENAR y hacia arriba: el cliente recibe un poco más, no
   * menos. Sobre $119.355 son $45 de diferencia.
   *
   * ⚠ SOLO SE REDONDEA EL EFECTIVO. La deuda del cliente —`totalAPagar`, la
   * cuota, el plazo— sale de `calc` y no se toca aquí: sigue siendo la del
   * monto que pactaron. Lo único que cambia es cuántos billetes salen de la
   * caja, y esa diferencia queda registrada en el capital de la ruta como
   * cualquier otro desembolso.
   */
  // La misma cuenta que la pantalla (ver `efectivoDeLaRenovacion`).
  const orgConfig = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { capitalEstricto: true, seguroSeDescuenta: true },
  })
  /* El seguro va aparte (17 oct 2026), salvo en el negocio que lo descuenta de
     lo que entrega (30 nov 2026, lib/dinero/seguro.js): ahí sale de los billetes. */
  // Financiar o cambiar el modo no entrega billetes: no hay de dónde descontarlo.
  const seguroRenovacion = financiar || body.soloCambioDeModo === true
    ? 0
    : seguroADescontar({ seguroSeDescuenta: orgConfig?.seguroSeDescuenta, seguro: conSeguro, montoSeguro: montoSeguroNum })
  const efectivo = efectivoDeLaRenovacion({ monto: montoFinal, deuda: minimoRenovacion, seguro: seguroRenovacion })
  const diferenciaExacta = efectivo.exacta
  const diferenciaBruta = efectivo.bruto
  if (efectivo.seguroExcede) {
    return Response.json({
      error: `El seguro (${seguroRenovacion.toLocaleString('es-CO')}) se descuenta de lo que le entregas, y le entregas ${Math.max(0, diferenciaBruta).toLocaleString('es-CO')}. Bájalo o súbele el monto.`,
    }, { status: 400 })
  }
  const diferencia = diferenciaBruta > 0 ? efectivo.entrega : diferenciaBruta
  /* ⚠ CAMBIAR EL MODO NO ENTREGA PLATA (DETALLES-PRESTAMOS #19). La hoja dice
     «No sale ni entra dinero», y con el total editable salían billetes con un
     botón simple, sin deslizar y sin pantalla de éxito. Para prestar más está
     «Renovar». */
  if (body.soloCambioDeModo === true && diferenciaBruta > 0) {
    return Response.json({
      error: `Al cambiar el modo de cobro el capital no sube: pasa lo que debe (${Math.round(minimoRenovacion).toLocaleString('es-CO')}). Para prestarle más, usa «Renovar».`,
    }, { status: 400 })
  }

  /* ══ CUÁNTO DE LO QUE PASA AL NUEVO ES INTERÉS ════════════════════════════
     La deuda vieja entra ENTERA al préstamo nuevo —es lo que el cliente debe y
     sobre eso se le cobra—, pero una parte de ella es interés que no se cobró.
     Si no se apunta, el nuevo lo trata como capital y esa ganancia no aparece
     nunca: en PRESTA MIL, $12.035.416 en 635 renovaciones (21 sep 2026).

     Es lo que el nuevo presta SIN contar el efectivo que sale hoy, menos el
     capital que de verdad seguía afuera. Con el efectivo REDONDEADO, no con la
     resta exacta: los pesos de más que se entregan son capital que salió, y si
     no se descuentan de aquí la cadena reconoce una ganancia que no entró.
     Solo sirve para REPARTIR la ganancia: la deuda del nuevo no cambia. Ver
     `capitalDelPrestamo` en lib/dinero/capital-base.js. */
  // Con el efectivo NETO: el seguro que se descuenta no salió de la caja, se
  // queda como ganancia del negocio (#51).
  const interesArrastrado = Math.max(0, Math.round(montoFinal - Math.max(0, diferencia) - capitalQueSigueAfuera))

  const modoEstricto = !!orgConfig?.capitalEstricto

  let faltanteCapital = 0
  let saldoCapitalActual = 0

  try {
  // La fila del capital antes de la transacción: dentro, dos a la vez se traban (`asegurarCapital`).
  await asegurarCapital(prisma, organizationId)
  const nuevoPrestamo = await prisma.$transaction(async (tx) => {
    // Lock del capital ANTES de cualquier modificacion
    const capRow = await tx.$queryRaw`
      SELECT id, saldo FROM Capital WHERE organizationId = ${organizationId} FOR UPDATE
    `
    const tieneCapital = Array.isArray(capRow) && capRow.length > 0
    const saldoCap = tieneCapital ? Number(capRow[0].saldo || 0) : 0

    // En modo estricto, validar que al liquidar + desembolsar no queda negativo.
    // Neto = diferencia entregada (montoNuevo - saldoLiquidado). El recaudo de
    // la liquidacion entra primero, pero validamos contra el neto real.
    if (modoEstricto && tieneCapital) {
      if (saldoCap < diferencia) {
        faltanteCapital = diferencia - saldoCap
        saldoCapitalActual = saldoCap
        throw new Error('CAPITAL_INSUFICIENTE')
      }
    }

    // 1. Saldar el préstamo viejo SIN registrar un "pago" de dinero.
    // IMPORTANTE: el saldo viejo NO es efectivo que recoja el cobrador (es un
    // "abono falso" si se contara). Por eso NO creamos un pago tipo 'completo'
    // (que inflaria el recaudado del dia y el cierre de caja). En su lugar
    // ajustamos totalAPagar del viejo = lo realmente pagado, para que su saldo
    // quede en 0, y lo marcamos completado. El saldo viejo se "absorbe" en el
    // prestamo nuevo (que se desembolsa por el monto total).
    if (saldoPendiente > 0) {
      const totalPagadoViejo = original.pagos
        .filter(p => !['recargo', 'descuento'].includes(p.tipo))
        .reduce((a, p) => a + p.montoPagado, 0)
      /* ⚠ `totalAPagarPrevio` GUARDA EL NÚMERO QUE ESTA LÍNEA PISA.
         Sin él, quitar después esta renovación (cobrador que renovó la cartulina
         equivocada) borraba la deuda vieja para siempre: medido, 40 casos y
         $23.054.900 en 10 negocios. Ver lib/dinero/revertir-renovacion.js. */
      await tx.prestamo.update({
        where: { id: prestamoId },
        data: {
          totalAPagarPrevio: original.totalAPagar,
          totalAPagar: Math.round(totalPagadoViejo),
          estado: 'completado',
        },
      })
    } else {
      await tx.prestamo.update({
        where: { id: prestamoId },
        data: { estado: 'completado' },
      })
    }

    // 4. Crear el préstamo nuevo
    const nuevo = await tx.prestamo.create({
      data: {
        clienteId:     original.clienteId,
        organizationId,
        creadoPorId:   session.user.id,
        montoPrestado: montoFinal,
        tasaInteres:   tasaFinal,
        totalAPagar,
        cuotaDiaria,
        frecuencia:    freq,
        modoInteres:   modoInteresFinal,
        interesPorMes: interesPorMesDb,
        interesAdelantado: modoInteresFinal === 'solo_interes' && !!body.interesAdelantado,
        diaCobroSemana: diaCobroSemanaDb,
        diaCobroMes:    diaCobroMesDb,
        diaCobroMes2:   diaCobroMes2Db,
        ...(calc.primerCobro ? { primerCobro: calc.primerCobro } : {}),
        // El plazo REAL sale del calculo, no del formulario. Con cuota manual el
        // plazo se auto-extiende (ver calcularPrestamo) y guardar el valor pedido
        // dejaba el prestamo contradiciendose: un caso real quedo con "180 dias"
        // (12 cobros) y un total que exige 22. calcularProximoCobro usa el plazo
        // como tope, asi que al pagar la cuota 12 el prestamo desaparecia de los
        // cobros debiendo todavia $3.000.000. Crear siempre lo guardo asi; renovar,
        // editar y carga masiva se habian quedado atras.
        diasPlazo:     calc.numPeriodos * calc.diasPeriodo,
        // Fijar mediodia Colombia (T05:00Z) igual que la creacion normal. Con
        // new Date('YYYY-MM-DD') (medianoche UTC) inicioDiaColombia lo corria al
        // dia anterior -> el calendario/mora quedaba 1 dia adelantado.
        fechaInicio:   new Date(`${String(fechaInicioFinal).slice(0, 10)}T05:00:00.000Z`),
        fechaFin,
        seguro:        conSeguro,
        renovadoDeId:  prestamoId,
        ...(interesArrastrado > 0 ? { interesArrastrado } : {}),
        /* La marca de que esto es FINANCIAR y no renovar: la caja no lo cuenta
           como préstamo del día y lo enseña aparte con su interés. PRESTA MIL,
           22 sep 2026: financió un saldo de $1.181.000 y su «Total prestado»
           subió eso, cuando ese día no prestó un peso más. */
        // Lo que de verdad subió la deuda: el interés pactado más el redondeo de
        // la cuota a la centena, que también lo paga el cliente.
        ...(financiar ? { interesFinanciado: Math.max(0, Math.round(totalAPagar - montoFinal)) } : {}),
        ...(conSeguro && montoSeguroNum > 0 && { montoSeguro: montoSeguroNum }),
      },
    })

    // Persistir la tabla si el calculo la genero — vale para lineal, solo_interes,
    // lineal_dinamico Y saldo (frances). La lista hardcodeada omitia 'saldo', asi
    // que un saldo renovado quedaba sin tabla y degradaba a comportamiento plano.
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

    // 5. Registrar en capital SOLO el efectivo real que sale: la diferencia
    // entregada en mano (monto nuevo - saldo viejo absorbido). El saldo viejo
    // no volvio a la caja ni salio, asi que NO se registra recaudo ni se
    // desembolsa el total. Esto mantiene el control de caja exacto (sin abono
    // falso).
    //
    // El movimiento se registra SIEMPRE, incluso con diferencia = 0 (renovacion
    // por el mismo monto que debia: no entrego efectivo). Antes se saltaba con
    // `if (diferencia > 0)` y entonces la caja no encontraba movimiento y caia al
    // fallback `p.montoPrestado`, mostrando como salida de caja TODO el monto
    // renovado (ej: renovar 160k por 160k mostraba -160.000 sin que saliera un
    // peso). Con el movimiento en 0 el ledger queda completo y la caja no adivina.
    await registrarMovimientoCapital(tx, {
      organizationId,
      tipo: 'desembolso',
      monto: diferencia,
      descripcion: diferencia > 0
        ? `Desembolso por renovación - ${original.cliente.nombre}${marcaSeguroDescontado(seguroRenovacion)}`
        : financiar
          ? `Financiación del saldo, sin efectivo entregado - ${original.cliente.nombre}`
          : `Renovación sin efectivo entregado - ${original.cliente.nombre}`,
      referenciaId: nuevo.id,
      referenciaTipo: 'prestamo',
      rutaId: original.cliente?.rutaId || null,
      creadoPorId: userId,
      // Sin esto el movimiento quedaba con método `null`, que la caja lee como
      // efectivo: ver el comentario largo de arriba.
      metodoPago: cuentaDesembolso,
      metodoPagoId: cuentaDesembolsoId,
    })

    // 6. Asegurar que el cliente queda activo
    await tx.cliente.update({
      where: { id: original.clienteId },
      data:  { estado: 'activo' },
    })

    return nuevo
  })

  const pesos = (n) => `$${Math.round(n).toLocaleString('es-CO')}`
  logActividad({
    session,
    accion: financiar ? 'financiar_prestamo' : 'renovar_prestamo',
    entidadTipo: 'prestamo',
    entidadId: nuevoPrestamo.id,
    detalle: financiar
      ? `Financió el saldo: debía ${pesos(minimoRenovacion)}, interés ${pesos(interesFinanciado)}, nuevo total ${pesos(totalAPagar)} en ${calc.numPeriodos} cuotas desde hoy - ${original.cliente.nombre}`
      : `Renovación: liquidó ${pesos(saldoPendiente)}, nuevo préstamo ${pesos(montoFinal)}, entregó ${pesos(diferencia)} - ${original.cliente.nombre}`,
    ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
  })
  trackEvent({
    organizationId,
    userId,
    evento: financiar ? 'financiar_prestamo' : 'renovar_prestamo',
    metadata: { montoNuevo: montoFinal, saldoLiquidado: saldoPendiente, diferencia, ...(financiar ? { interes: interesFinanciado } : {}) },
  })

  /* QUÉ RENOVACIÓN ES ESTA. La cadena ya existe en `renovadoDeId`: el nuevo
     apunta al original, y el original, si fue renovación, a su anterior. La
     pantalla lo enseña como «Renovación n.º 3 · cliente fiel». Solo lectura,
     después de guardar y con tope: un fallo aquí no puede tumbar la renovación. */
  let renovacionNumero = 1
  try {
    let cursor = original.renovadoDeId
    for (let k = 0; cursor && k < 60; k++) {
      renovacionNumero += 1
      const anterior = await prisma.prestamo.findFirst({ where: { id: cursor, organizationId }, select: { renovadoDeId: true } })
      cursor = anterior?.renovadoDeId ?? null
    }
  } catch { /* sin número: la pantalla no pinta el sello */ }

  return Response.json({
    id: nuevoPrestamo.id,
    saldoLiquidado: saldoPendiente,
    diferenciaEntregada: diferencia,
    // Lo que se descontó de los billetes por el seguro (0 si va aparte).
    seguroDescontado: diferenciaBruta > 0 ? seguroRenovacion : 0,
    // La deuda que de verdad se liquidó (`minimoParaRenovar`), que no siempre es
    // `saldoLiquidado`. Con ésta y lo entregado la pantalla dice cómo se formó el
    // crédito; el efectivo va redondeado al centenar, así que la suma puede no
    // ser exacta y la pantalla lo dice en vez de esconderlo.
    deudaLiquidada: minimoRenovacion,
    efectivoRedondeado: diferenciaBruta !== diferenciaExacta,
    renovacionNumero,
    ...(financiar ? { financiado: { deuda: minimoRenovacion, interes: interesFinanciado, total: totalAPagar, cuota: cuotaDiaria, cuotas: calc.numPeriodos, fechaFin } } : {}),
  }, { status: 201 })
  } catch (err) {
    if (err?.message === 'CAPITAL_INSUFICIENTE') {
      return Response.json({
        error: 'Capital insuficiente para renovar este préstamo',
        capitalInsuficiente: true,
        faltante: Math.round(faltanteCapital),
        saldoActual: Math.round(saldoCapitalActual),
      }, { status: 400 })
    }
    console.error('[POST /api/prestamos/[id]/renovar]', err)
    return Response.json({ error: 'Error interno del servidor' }, { status: 500 })
  }
}
