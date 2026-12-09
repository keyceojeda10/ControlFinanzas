// lib/whatsapp-plantillas.js
// Definicion centralizada de plantillas WhatsApp con secciones personalizables.
// Usado por ModalWhatsAppTemplates, BotonWhatsApp y RegistrarPago.

import { formatMoney, formatFechaCorta, formatFechaHora } from '@/lib/i18n'
import { pagosEnOrden } from '@/lib/dinero/orden-de-pagos'
import { proximoCobroDe, cuotaProximoCobro, obtenerCuotaPeriodoActual, calcularMontoEnMora, calcularDiasMora, esAbiertoConDevengo } from '@/lib/calculos'
import { generarCronogramaCobros } from '@/lib/whatsapp'
import { numeroCuotaDe, porcentajeDe, cuotasRestantesDe, saldoAntesDeEstePago } from '@/lib/recibo-derivados'
import { referenciaDelCredito } from '@/lib/prestamos/referencia'
import { esFinanciacion } from '@/lib/financiar'
import { etiquetaDelPago } from '@/lib/dinero/cuota-de-referencia'

// ─── Helpers ───────────────────────────────────────────────────

/* LO QUE DEBE ATRASADO, PARA LAS PLANTILLAS QUE RESUMEN EL CRÉDITO.
 *
 * «En el recuadro le recuerda la cuota de la semana, mas no la cuota que tiene
 * atrasada.» Y en efecto: el resumen decía «Cuota semanal: $267.000» a un
 * cliente que llevaba $534.000 vencidos. La cifra que el cobrador va a pedir
 * de verdad no salía por ningún lado.
 *
 * ⚠ SE CALCULA AQUÍ, NO SE ESPERA DE QUIEN ABRA LA HOJA. `HojaWhatsApp` se
 * abre desde CINCO pantallas y cada una arma su préstamo por su cuenta; fiarse
 * de que todas traigan `montoEnMora` es como se arreglan las cosas a medias en
 * este repo. Si el campo viene, manda —es el mismo que pinta la ficha—; si no,
 * se calcula con la función de siempre. */
function loAtrasado(prestamo) {
  if (!prestamo) return 0
  /* ⚠ `null` NO ES CERO, ES «NO ME LO PASARON». `Number(null)` da 0 y es un
     número finito, así que la guarda ingenua se creía que el cliente no debe
     nada y no llegaba a calcularlo. Medido por los cinco caminos que abren esta
     hoja: uno mandaba `null` y perdía el renglón en las CUATRO plantillas. Un
     0 de verdad sí manda —significa al día— y por eso la comprobación es
     contra `null`, no contra la falsedad. */
  const delApi = prestamo.montoEnMora == null ? NaN : Number(prestamo.montoEnMora)
  if (Number.isFinite(delApi)) return Math.max(0, Math.round(delApi))
  try {
    if (calcularDiasMora(prestamo) <= 0) return 0
    return Math.max(0, Math.round(calcularMontoEnMora(prestamo) || 0))
  } catch { return 0 }
}

/* El renglón, o nada. Va como sección propia para que se pueda quitar de un
   toque: hay quien prefiere no nombrar la deuda en el mensaje de aprobación. */
function seccionAtraso(prestamo) {
  const mora = loAtrasado(prestamo)
  if (mora <= 0) return []
  return [{
    key: 'atraso',
    label: 'Lo que tiene atrasado',
    default: true,
    texto: `\n\n\u{26a0}\u{fe0f} *Tienes ${formatMoney(mora)} pendientes de cuotas anteriores.*`,
  }]
}

/* ⚠ NUNCA FIRMAR CON LA MARCA DEL SOFTWARE.
   Esto devolvía `_Control Finanzas_` cuando al negocio le faltaba el nombre, y
   la firma va al pie de TODAS las plantillas — incluida la de mora crítica, que
   dice «Última oportunidad antes de cobro jurídico… para evitar acciones
   legales, comunícate HOY mismo».
   O sea: una amenaza de cobro a un deudor, firmada con el nombre de la empresa
   de software. Es exactamente lo que no somos y lo que no hacemos.
   Sin nombre de negocio, el mensaje va sin firma. */
function firma(orgNombre) {
  return orgNombre ? `_${orgNombre}_` : ''
}

function etiquetasFrecuencia(freq) {
  const f = (freq || 'diario').toLowerCase()
  if (f === 'semanal')   return { cuota: 'Cuota semanal',   pago: 'pago semanal',   plazo: 'semanas',   uno: 'semana',   divisor: 7 }
  if (f === 'quincenal') return { cuota: 'Cuota quincenal', pago: 'pago quincenal', plazo: 'quincenas', uno: 'quincena', divisor: 15 }
  if (f === 'mensual')   return { cuota: 'Cuota mensual',   pago: 'pago mensual',   plazo: 'meses',     uno: 'mes',      divisor: 30 }
  return { cuota: 'Cuota diaria', pago: 'pago diario', plazo: 'días', uno: 'día', divisor: 1 }
}

// «1 meses (30 dias)» se lee mal y el cliente lo ve. Singular cuando toca, y
// con tilde: el mensaje va tal cual al WhatsApp del deudor.
function formatearPlazo(diasPlazo, freq) {
  const etq = etiquetasFrecuencia(freq)
  const dias = `${diasPlazo} ${diasPlazo === 1 ? 'día' : 'días'}`
  if (etq.divisor === 1) return dias
  const unidades = Math.round(diasPlazo / etq.divisor)
  return `${unidades} ${unidades === 1 ? etq.uno : etq.plazo} (${dias})`
}

const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']

function fmtProximoPago(fecha) {
  if (!fecha) return null
  const d = fecha instanceof Date ? fecha : new Date(fecha)
  if (isNaN(d.getTime())) return null
  return `el ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`
}

function calcularTotalPagadoReal(prestamo) {
  if (Number.isFinite(prestamo?.totalPagado)) return prestamo.totalPagado
  return (prestamo?.pagos ?? [])
    .filter(p => !['recargo', 'descuento'].includes(p.tipo))
    .reduce((acc, p) => acc + Number(p.montoPagado || 0), 0)
}

function calcularCuotasPagadas(prestamo) {
  if (!prestamo?.cuotaDiaria || prestamo.cuotaDiaria <= 0) return 0
  return Math.floor(calcularTotalPagadoReal(prestamo) / prestamo.cuotaDiaria)
}

function calcularCuotasPendientes(prestamo) {
  if (Number.isFinite(prestamo?.cuotasPendientes)) return Math.max(0, prestamo.cuotasPendientes)
  if (!prestamo?.cuotaDiaria || prestamo.cuotaDiaria <= 0) return 0
  return Math.ceil(Math.max(0, Number(prestamo?.saldoPendiente || 0)) / prestamo.cuotaDiaria)
}


/* Los tres datos que la base NO guarda —en qué cuota va, cuántas faltan y el
   porcentaje— viven en `lib/recibo-derivados.js`.

   ⚠ ESTABAN AQUÍ COMO FUNCIONES PRIVADAS, y por eso el fallo volvió: la IMAGEN
   del comprobante (`BotonImprimirRecibo`) no podía importarlas y seguía leyendo
   `prestamo.numeroCuota ?? '-'`. El cliente lo reportó dos días seguidos. */

// Lo que sobró del pago DESPUES de cubrir todo lo que se debía hoy.
//
// Se descuenta la mora antes que nada: si no, el recibo diría "te sobraron
// $27.700" a alguien que sigue debiendo el recargo. Es el mismo criterio que usa
// el prestamista que reporto esto en su propia hoja de calculo.
function excedenteDelPago(prestamo, pago) {
  const pagado = Number(pago?.montoPagado ?? 0)
  if (!pagado) return 0
  /* ⚠ LA CUOTA DEL PERÍODO, NO LA QUE FALTA. Aquí se pregunta «de lo que
     acaba de entregar, cuánto sobró», y para eso hace falta lo que se le
     debía ANTES, no lo que queda después.

     `cuotaProximoCobro` empezó a descontar lo ya abonado el 24 ago —que es lo
     que pide el recordatorio— y por ahí este excedente se doblaba: pagó
     $190.000 sobre una cuota de $187.000, la fila siguiente se queda con los
     $3.000 encima, y con la cuota ya descontada ($184.000) el recibo diría
     que sobraron $6.000. Los mismos $3.000, contados dos veces. */
  const cuota = obtenerCuotaPeriodoActual(prestamo) || prestamo?.cuotaDiaria || 0
  const mora = prestamo?.moratorio?.aplicable ? Number(prestamo.moratorio.montoMoratorio || 0) : 0
  const saldo = prestamo?.saldoPendiente ?? Math.max(0, (prestamo?.totalAPagar ?? 0) - (prestamo?.totalPagado ?? 0))
  // Nunca puede sobrar mas que lo que exceda al saldo total del prestamo.
  const debidoHoy = Math.min(cuota + mora, saldo + mora)
  return Math.max(0, Math.round(pagado - debidoHoy))
}

function resolverCampoWA(campo, cliente, prestamo, pago = null) {
  const saldo = prestamo?.saldoPendiente ?? Math.max(0, (prestamo?.totalAPagar ?? 0) - (prestamo?.totalPagado ?? 0))
  const mor = prestamo?.moratorio
  const excedente = excedenteDelPago(prestamo, pago)
  const restantes = cuotasRestantesDe(prestamo)
  /* El único campo que puede no salir: sin cifra del servidor, o con una que es
     de OTRO pago, la línea desaparece en vez de decir «Antes debías: -». La
     regla entera vive en `saldoAntesDeEstePago`, compartida con el recibo. */
  if (campo === 'saldoAntes') {
    const antes = saldoAntesDeEstePago(prestamo, pago)
    return antes == null ? null : formatMoney(antes)
  }
  const map = {
    saldoPendiente:  formatMoney(saldo),
    totalPagado:     formatMoney(prestamo?.totalPagado ?? 0),
    totalAPagar:     formatMoney(prestamo?.totalAPagar ?? 0),
    montoPrestado:   formatMoney(prestamo?.montoPrestado ?? 0),
    cuota:           formatMoney(cuotaProximoCobro(prestamo) || prestamo?.cuotaDiaria || 0),
    progreso:        `${porcentajeDe(prestamo)}%`,
    frecuencia:      prestamo?.frecuencia ?? '-',
    /* En un abierto `fechaFin` es el PRIMER corte de interés, no un
       vencimiento. Escribirlo en el recibo del cliente le promete un final que
       no existe: su préstamo dura hasta que abone el capital. */
    fechaVencimiento: (prestamo?.sinPlazo && prestamo?.modoInteres === 'solo_interes')
      ? 'sin vencimiento'
      : formatFechaCorta(prestamo?.fechaFin),
    numeroCuota:     prestamo?.numeroCuota ?? numeroCuotaDe(prestamo) ?? '-',
    diasMora:        `${prestamo?.diasMora ?? 0}`,
    clienteCedula:   (cliente?.cedula && !cliente.cedula.startsWith('SIN-')) ? cliente.cedula : '-',
    clienteTelefono: cliente?.telefono ?? '-',
    ruta:            prestamo?.rutaNombre ?? '-',
    cobrador:        prestamo?.cobradorNombre ?? '-',

    // ── Campos pedidos por un prestamista, 28 jul 2026 ──
    // Su queja de fondo: el cliente final paga de mas y el recibo no le dice a
    // donde fue esa plata.
    cuotasRestantes: restantes == null ? '-' : `${restantes}`,
    // El recargo por mora se calcula con calcularInteresMoratorio, la misma
    // funcion que usa la ficha del prestamo. La diaria se deriva del total para
    // que las dos cifras no puedan contradecirse.
    moraDiaria: (mor?.aplicable && mor.diasMoraEfectivos > 0)
      ? formatMoney(Math.round(mor.montoMoratorio / mor.diasMoraEfectivos))
      : formatMoney(0),
    totalMora: mor?.aplicable ? formatMoney(mor.montoMoratorio) : formatMoney(0),
    excedente: formatMoney(excedente),
    // Explica el destino, que es lo que el deudor no entiende. El excedente cae
    // en cascada sobre la tabla y baja las cuotas siguientes; para bajar capital
    // hay un tipo de pago aparte ("abono a capital").
    excedenteAplicado: excedente > 0
      ? `${formatMoney(excedente)} a la próxima cuota`
      : '-',
  }
  return map[campo] ?? '-'
}

// ─── Generadores de secciones por plantilla ───────────────────

function secsPagoConfirmacion(ctx) {
  const { cliente, prestamo, pago, orgNombre, ocultarSaldo, camposRecibo, tarjetaUrl } = ctx
  const saldo = prestamo?.saldoPendiente ?? 0
  const diasMora = prestamo?.diasMora ?? 0
  // ⚠ POR `porcentajeDe`, NO por el campo a secas: desde `RegistrarPago` el
  // préstamo llega crudo y ese campo lo pone el API. El recibo decía «Progreso:
  // 0%» a quien acababa de pagar $140.000 de $560.000, que es un 25%.
  const porcentaje = porcentajeDe(prestamo)
  const estadoLines = [`✅ Total pagado: ${formatMoney(prestamo?.totalPagado ?? 0)}`]
  if (!ocultarSaldo) {
    /* LA RESTA, ANTES DEL RESULTADO. «Antes debías $480.000 / Saldo pendiente
       $430.000» se lee sola; con el saldo a secas el cliente tiene que fiarse.
       Solo cuando hay cifra: la mide el servidor en el momento del cobro y un
       mensaje armado desde la ficha del préstamo no la lleva. Y nunca si el
       dueño esconde el saldo, porque diría lo mismo por otra puerta. */
    const antes = saldoAntesDeEstePago(prestamo, pago)
    if (antes != null) estadoLines.push(`\u{1f4dd} Antes debías: ${formatMoney(antes)}`)
    estadoLines.push(`⏳ Saldo pendiente: ${formatMoney(saldo)}`)
    estadoLines.push(`\u{1f4c8} Progreso: ${porcentaje}%`)
  }

  const secs = [
    { key: 'saludo', label: 'Saludo', default: true, locked: true,
      texto: `Hola ${cliente?.nombre || ''} \u{1f44b}` },
    { key: 'encabezado', label: 'Encabezado', default: true, locked: true,
      texto: '\n\n✅ *Pago registrado con éxito*' },
    { key: 'detalle_pago', label: 'Detalle del pago', default: true,
      texto: `\n\n\u{1f4b3} *Detalle del pago:*\n\u{1f4b5} Pagaste: ${formatMoney(pago?.montoPagado || 0)}\n\u{1f4c5} Fecha: ${formatFechaCorta(pago?.fechaPago)}` },
    { key: 'estado_credito', label: 'Estado del crédito', default: true,
      texto: `\n\n\u{1f4ca} *Estado de tu crédito:*\n${estadoLines.join('\n')}` },
  ]
  /* ⚠ SIN REPETIR LO QUE «Estado de tu crédito» YA DIJO.
     Los campos personalizados son del dueño, pero los tres de arriba ya salen
     en la sección anterior: el cliente recibía «Saldo pendiente: $279.000» dos
     veces en el mismo mensaje, una con icono y otra sin él.
     Medido en producción: los 9 negocios que configuraron campos repiten al
     menos uno. No es un caso raro, es todos.
     `progreso` y `saldoPendiente` solo chocan si el saldo se enseña; con
     `ocultarSaldo` la plantilla no los pone y el campo del dueño sí vale. */
  const yaEnEstado = ocultarSaldo
    ? new Set(['totalPagado', 'saldoAntes'])
    : new Set(['totalPagado', 'saldoPendiente', 'progreso', 'saldoAntes'])
  const camposSinRepetir = (Array.isArray(camposRecibo) ? camposRecibo : [])
    .filter((c) => !(c?.tipo === 'dato' && yaEnEstado.has(c.campo)))

  // `null` es «este campo no tiene nada que decir hoy»: la línea no se pinta, y
  // si no queda ninguna, la sección tampoco (si no, un salto de línea suelto).
  const lineasExtra = camposSinRepetir.map(c => {
    const val = c.tipo === 'texto' ? c.valor : resolverCampoWA(c.campo, cliente, prestamo, pago)
    return val == null ? null : `\u{1f4cb} ${c.nombre}: ${val}`
  }).filter(Boolean)
  if (lineasExtra.length > 0) {
    secs.push({
      key: 'campos_extra', label: 'Campos personalizados', default: true,
      texto: '\n' + lineasExtra.join('\n'),
    })
  }
  if (diasMora > 0) {
    secs.push({ key: 'aviso_mora', label: 'Aviso de mora', default: true,
      texto: `\n⚠️ Tienes ${diasMora} días en mora. Por favor ponte al día.` })
  }
  if (saldo <= 0) {
    secs.push({ key: 'felicitacion_pago', label: 'Felicitacion pago completo', default: true,
      texto: '\n\u{1f389} *¡Felicitaciones! Tu crédito está completamente pagado* \u{1f389}' })
  }
  /* LA TARJETA DEL CLIENTE. `locked` para que salga aunque el dueño tenga guardadas
     sus secciones de antes de existir (la lista guardada no la nombra). Si no la
     quiere, se apaga en «Qué recibe el cliente al pagar». */
  if (tarjetaUrl) {
    secs.push({ key: 'tarjeta', label: 'Enlace a su tarjeta', default: true, locked: true,
      texto: `\n\n\u{1f449} ${ocultarSaldo ? 'Mira tus pagos aquí' : 'Mira tus pagos y lo que te falta aquí'}:\n${tarjetaUrl}` })
  }
  secs.push({ key: 'firma', label: 'Firma', default: true,
    texto: `\n\n${firma(orgNombre)} \u{1f4bc}` })
  return secs
}

/* «Monto prestado» es mentira en un saldo financiado: no salió plata, se le dio
   más tiempo a la deuda vieja con un interés (PRESTA MIL, 9 dic 2026). */
function lineaDelMonto(prestamo) {
  if (esFinanciacion(prestamo)) {
    return `\u{1f4b0} Saldo financiado: ${formatMoney(prestamo?.montoPrestado)}\n\u{1f4b8} Interés: ${formatMoney(prestamo?.interesFinanciado)}`
  }
  return `\u{1f4b0} Monto prestado: ${formatMoney(prestamo?.montoPrestado)}`
}

function secsCreditoAprobado(ctx) {
  const { cliente, prestamo, orgNombre } = ctx
  const etq = etiquetasFrecuencia(prestamo?.frecuencia)
  const crono = generarCronogramaCobros(prestamo)
  return [
    { key: 'saludo', label: 'Saludo', default: true, locked: true,
      texto: `Hola ${cliente?.nombre || ''} \u{1f44b}` },
    { key: 'encabezado', label: 'Encabezado', default: true, locked: true,
      texto: '\n\n✅ *Tu crédito ha sido aprobado*' },
    { key: 'resumen', label: 'Resumen del crédito', default: true,
      texto: `\n\n\u{1f4cb} *Resumen de tu crédito:*\n${lineaDelMonto(prestamo)}\n\u{1f4b5} Total a pagar: ${formatMoney(prestamo?.totalAPagar)}\n\u{1f4c5} ${etq.cuota}: ${formatMoney(prestamo?.cuotaDiaria)}\n\u{1f4c6} Fecha inicio: ${formatFechaCorta(prestamo?.fechaInicio)}\n\u{1f4c6} Fecha fin: ${formatFechaCorta(prestamo?.fechaFin)}\n\u{1f4ca} Plazo: ${formatearPlazo(prestamo?.diasPlazo, prestamo?.frecuencia)}` },
    ...seccionAtraso(prestamo),
    ...(crono ? [{ key: 'cronograma', label: 'Calendario de cobros', default: false,
      texto: crono }] : []),
    { key: 'aviso', label: 'Aviso de pago a tiempo', default: true,
      texto: `\n\n⚠️ Recuerda pagar tu ${etq.cuota.toLowerCase()} a tiempo para evitar intereses por mora.` },
    { key: 'firma', label: 'Firma', default: true,
      texto: `\n\n${firma(orgNombre)} \u{1f4bc}` },
  ]
}

function secsRecordatorio(ctx) {
  const { cliente, prestamo, orgNombre, ocultarSaldo } = ctx
  const etq = etiquetasFrecuencia(prestamo?.frecuencia)
  const saldo = Number(prestamo?.saldoPendiente ?? 0)
  const resumenLines = []
  if (!ocultarSaldo) resumenLines.push(`\u{1f4b0} Saldo pendiente: ${formatMoney(saldo)}`)
  resumenLines.push(`\u{1f4ca} Cuotas pendientes: ${calcularCuotasPendientes(prestamo)}`)
  let proximaFecha = null
  try { proximaFecha = proximoCobroDe(prestamo) } catch {}
  const fechaTexto = fmtProximoPago(proximaFecha)
  resumenLines.push(`\u{1f4c5} Próximo pago: ${fechaTexto || formatFechaCorta(proximaFecha) || 'Pendiente'}`)
  const cuotaMostrar = cuotaProximoCobro(prestamo) || prestamo?.cuotaDiaria || 0
  const lineaPago = fechaTexto
    ? `Te recordamos amablemente tu próximo ${etq.pago} de ${formatMoney(cuotaMostrar)} *${fechaTexto}*.`
    : `Te recordamos amablemente tu próximo ${etq.pago} de ${formatMoney(cuotaMostrar)}.`
  return [
    { key: 'saludo', label: 'Saludo', default: true, locked: true,
      texto: `Hola ${cliente?.nombre || ''} \u{1f44b}` },
    { key: 'recordatorio', label: 'Línea de recordatorio', default: true,
      texto: `\n\n${lineaPago}` },
    { key: 'resumen', label: 'Resumen financiero', default: true,
      texto: `\n\n\u{1f4cb} *Resumen:*\n${resumenLines.join('\n')}` },
    { key: 'cierre', label: 'Cierre amable', default: true,
      texto: '\n\nCualquier inquietud, escríbenos por aquí.\n\n¡Gracias por tu puntualidad! \u{1f64c}' },
    { key: 'firma', label: 'Firma', default: true,
      texto: `\n\n${firma(orgNombre)} \u{1f4bc}` },
  ]
}

function secsMora(nivel, ctx) {
  const { cliente, prestamo, orgNombre, ocultarSaldo } = ctx
  const dias = prestamo?.diasMora ?? 0

  if (nivel === 'suave') {
    return [
      { key: 'saludo', label: 'Saludo', default: true, locked: true,
        texto: `Hola ${cliente?.nombre || ''} \u{1f44b}` },
      { key: 'aviso', label: 'Aviso de vencimiento', default: true,
        texto: `\n\nNotamos que tu cuota de ${formatMoney(cuotaProximoCobro(prestamo) || prestamo?.cuotaDiaria || 0)} lleva ${dias} día${dias === 1 ? '' : 's'} pendiente.\n\n¿Podemos pasar hoy a cobrar? También puedes ponerte al día por transferencia.` },
      ...seccionAtraso(prestamo),
      ...(!ocultarSaldo ? [{ key: 'estado', label: 'Saldo pendiente', default: true,
        texto: `\n\u{1f4b0} Saldo pendiente: ${formatMoney(prestamo?.saldoPendiente || 0)}` }] : []),
      { key: 'cierre', label: 'Cierre', default: true,
        texto: '\n\n¡Gracias!' },
      { key: 'firma', label: 'Firma', default: true,
        texto: `\n\n${firma(orgNombre)} \u{1f4bc}` },
    ]
  }

  if (nivel === 'firme') {
    const estadoLines = []
    if (!ocultarSaldo) estadoLines.push(`\u{1f4b0} Saldo pendiente: ${formatMoney(prestamo?.saldoPendiente || 0)}`)
    estadoLines.push(`\u{1f4c5} ${etiquetasFrecuencia(prestamo?.frecuencia).cuota}: ${formatMoney(cuotaProximoCobro(prestamo) || prestamo?.cuotaDiaria || 0)}`)
    /* ⚠ LA CUOTA NO ES LO QUE DEBE. En un cliente con dos quincenas vencidas
       este bloque decía «Cuota semanal: $267.000» y lo atrasado eran $534.000:
       el mensaje le pedía la mitad de lo que el cobrador iba a cobrarle. */
    const vencido = loAtrasado(prestamo)
    if (vencido > 0) estadoLines.push(`\u{26a0}\u{fe0f} Vencido a hoy: ${formatMoney(vencido)}`)
    return [
      { key: 'saludo', label: 'Saludo', default: true, locked: true,
        texto: `Hola ${cliente?.nombre || ''} \u{1f44b}` },
      { key: 'encabezado', label: 'Encabezado mora', default: true,
        texto: '\n\n⚠️ *Aviso de mora*' },
      { key: 'aviso', label: 'Texto del aviso', default: true,
        texto: `\n\nLlevamos ${dias} días sin recibir tu pago. Por favor comunícate con nosotros lo antes posible.` },
      { key: 'estado', label: 'Estado financiero', default: true,
        texto: `\n\n\u{1f4ca} *Estado:*\n${estadoLines.join('\n')}` },
      { key: 'cierre', label: 'Cierre', default: true,
        texto: '\n\nEstamos disponibles para acordar una solución. No dejes que se acumule más.' },
      { key: 'firma', label: 'Firma', default: true,
        texto: `\n\n${firma(orgNombre)} \u{1f4bc}` },
    ]
  }

  return [
    { key: 'saludo', label: 'Saludo directo', default: true, locked: true,
      texto: `${cliente?.nombre || ''},` },
    { key: 'encabezado', label: 'Encabezado critico', default: true,
      texto: '\n\n\u{1f6a8} *Última oportunidad antes de cobro jurídico*' },
    { key: 'aviso', label: 'Texto del aviso', default: true,
      texto: `\n\nTu crédito tiene ${dias} días sin pago. Hemos intentado contactarte sin respuesta.` },
    ...seccionAtraso(prestamo),
    ...(!ocultarSaldo ? [{ key: 'estado', label: 'Saldo pendiente', default: true,
      texto: `\n\u{1f4ca} Saldo total pendiente: ${formatMoney(prestamo?.saldoPendiente || 0)}` }] : []),
    { key: 'cierre', label: 'Cierre legal', default: true,
      texto: '\n\nPara evitar acciones legales, comunícate HOY mismo. Aún puedes acordar un plan de pago.\n\nEs la última vez que te escribimos por este medio antes de proceder.' },
    { key: 'firma', label: 'Firma', default: true,
      texto: `\n\n${firma(orgNombre)}` },
  ]
}

function secsHistorial(ctx) {
  const { cliente, prestamo, orgNombre, ocultarSaldo } = ctx
  const montoPrestado = Number(prestamo?.montoPrestado || 0)
  const totalAPagar = Number(prestamo?.totalAPagar || 0)
  const totalPagado = Number(calcularTotalPagadoReal(prestamo) || 0)
  const saldoPendiente = Math.max(0, Number(prestamo?.saldoPendiente || (totalAPagar - totalPagado)))
  const cuotaDiaria = Number(prestamo?.cuotaDiaria || 0)
  const cuotasPag = calcularCuotasPagadas(prestamo)
  const cuotasPend = calcularCuotasPendientes(prestamo)
  const diasMora = Number(prestamo?.diasMora || 0)
  // Una sola fórmula para el porcentaje, aquí y en `estado_credito`.
  const porcentajePagado = porcentajeDe(prestamo)
  const etq = etiquetasFrecuencia(prestamo?.frecuencia)

  const resumenLines = [
    `\u{1f4b0} Monto prestado: ${formatMoney(montoPrestado)}`,
    `\u{1f4b5} Total a pagar: ${formatMoney(totalAPagar)}`,
    `✅ Total pagado: ${formatMoney(totalPagado)}`,
  ]
  if (!ocultarSaldo) resumenLines.push(`⏳ Saldo pendiente: ${formatMoney(saldoPendiente)}`)
  resumenLines.push(`\u{1f4c6} ${etq.cuota}: ${formatMoney(cuotaDiaria)}`)
  // Un abierto no tiene cuotas que se cuenten: dividir lo pagado entre el
  // interés del mes daba «4 pagadas, 1 pendiente» de un préstamo sin plazo.
  if (!esAbiertoConDevengo(prestamo ?? {})) {
    resumenLines.push(`\u{1f522} Cuotas pagadas: ${cuotasPag}`, `\u{1f4cc} Cuotas pendientes: ${cuotasPend}`)
  }
  if (!ocultarSaldo) resumenLines.push(`\u{1f4c8} Progreso: ${porcentajePagado}%`)
  resumenLines.push(`⚠️ Mora: ${diasMora} día${diasMora === 1 ? '' : 's'}`)

  const pagosOrdenados = pagosEnOrden(prestamo?.pagos)
  const detallePagos = pagosOrdenados.length
    ? pagosOrdenados.map((p, idx) => {
      const prefijo = p.tipo === 'descuento' ? '-' : p.tipo === 'recargo' ? '+' : ''
      return `• ${idx + 1}. ${formatFechaHora(p.fechaPago)} | ${etiquetaDelPago(p, formatMoney)} | ${prefijo}${formatMoney(p.montoPagado || 0)}`
    }).join('\n')
    : '• Sin pagos registrados'

  return [
    { key: 'saludo', label: 'Saludo', default: true, locked: true,
      texto: `Hola ${cliente?.nombre || 'cliente'} \u{1f44b}` },
    { key: 'encabezado', label: 'Encabezado', default: true,
      texto: '\n\n\u{1f4c4} *Historial completo del crédito*' },
    { key: 'resumen', label: 'Resumen financiero', default: true,
      texto: `\n\n\u{1f4cb} *Resumen:*\n${resumenLines.join('\n')}` },
    { key: 'detalle_pagos', label: 'Detalle de pagos', default: true,
      texto: `\n\n\u{1f9fe} *Detalle de pagos:*\n${detallePagos}` },
    { key: 'firma', label: 'Firma', default: true,
      texto: `\n\n${firma(orgNombre)} \u{1f4bc}` },
  ]
}

// ─── Catálogo de plantillas ───────────────────────────────────

import {
  generarTextoFelicitacion,
  generarTextoRenovacion,
  generarTextoVisita,
  generarTextoComprobantePedido,
} from '@/lib/whatsapp'

/** El pago que se puede agradecer: el que se acaba de registrar, o uno de HOY
 *  (en el día del teléfono, que es el del cobrador). Sin eso, nada: un pago de
 *  la semana pasada no es «tu pago fue registrado», y la cuota no es un pago. */
export function pagoParaAgradecer({ prestamo, pago } = {}) {
  if (pago && Number(pago.montoPagado) > 0) return pago
  const pagos = Array.isArray(prestamo?.pagos) ? prestamo.pagos : []
  const hoy = new Date().toDateString()
  const deHoy = pagos
    .filter((p) => Number(p?.montoPagado) > 0 && !['recargo', 'descuento'].includes(p?.tipo))
    .filter((p) => p?.fechaPago && new Date(p.fechaPago).toDateString() === hoy)
  if (deHoy.length === 0) return null
  return deHoy.reduce((a, b) => new Date(a.fechaPago) > new Date(b.fechaPago) ? a : b)
}

export const PLANTILLAS = [
  {
    id: 'pago_confirmacion',
    label: 'Confirmación de pago',
    desc: 'Detalle completo del pago',
    icon: '✅', color: 'var(--color-success)',
    aplica: ({ prestamo, pago }) => !!prestamo && !!pago,
    getSecciones: secsPagoConfirmacion,
  },
  /* ══ «GRACIAS POR TU PAGO» SOLO CUANDO HAY UN PAGO ═══════════════════════
     4 sep 2026. Un prestamista abrió WhatsApp desde un préstamo SIN pagos, la
     primera plantilla sugerida era esta, y el texto salió solo: «Tu pago de
     $150.000 fue registrado correctamente» — $150.000 era LA CUOTA, no un
     pago. El mensaje llegó al cliente, el pago nunca existió en el sistema, y
     al día siguiente el prestamista estaba seguro de haberlo registrado.

     Ya había pasado al crear un préstamo (ver `waSugerida` en la ficha) y se
     parchó solo ese camino. La regla va aquí, en la plantilla, para todos:
       · aplica solo con un pago DE HOY (o el que se acaba de registrar);
       · el monto es el de ese pago, nunca la cuota;
       · y dice la fecha, para que un mensaje viejo no se lea como de hoy. */
  {
    id: 'gracias_corto',
    label: 'Gracias por tu pago',
    desc: 'Confirmación corta sin saldo',
    icon: '\u{1f44d}', color: 'var(--color-success)',
    aplica: ({ prestamo, pago }) => !!prestamo && !!pagoParaAgradecer({ prestamo, pago }),
    getSecciones: null,
    generar: ({ cliente, prestamo, pago, orgNombre }) => {
      const p = pagoParaAgradecer({ prestamo, pago })
      const monto = p?.montoPagado || 0
      return `Hola ${cliente.nombre} \u{1f44b}\n\n✅ Tu pago de ${formatMoney(monto)} de hoy fue registrado correctamente.\n\n¡Gracias por tu puntualidad!\n\n${firma(orgNombre)} \u{1f4bc}`
    },
  },
  {
    id: 'credito_aprobado',
    label: 'Crédito aprobado',
    desc: 'Datos del nuevo crédito',
    icon: '✅', color: 'var(--color-success)',
    aplica: ({ prestamo }) => !!prestamo,
    getSecciones: secsCreditoAprobado,
  },
  {
    id: 'recordatorio',
    label: 'Recordatorio amable',
    desc: 'Para clientes al día',
    icon: '\u{1f514}', color: 'var(--color-success)',
    aplica: ({ prestamo }) => prestamo && prestamo.estado === 'activo' && (prestamo.diasMora ?? 0) === 0,
    getSecciones: secsRecordatorio,
  },
  {
    id: 'mora_suave',
    label: 'Vencimiento cercano',
    desc: 'Aviso suave de pago',
    icon: '⏰', color: '#f59e0b',
    aplica: ({ prestamo }) => prestamo && (prestamo.diasMora ?? 0) > 0 && (prestamo.diasMora ?? 0) <= 3,
    getSecciones: (ctx) => secsMora('suave', ctx),
  },
  {
    id: 'mora_firme',
    label: 'Aviso de mora',
    desc: 'Cliente atrasado +3 días',
    icon: '⚠️', color: '#f97316',
    aplica: ({ prestamo }) => prestamo && (prestamo.diasMora ?? 0) > 3 && (prestamo.diasMora ?? 0) <= 15,
    getSecciones: (ctx) => secsMora('firme', ctx),
  },
  {
    id: 'mora_critica',
    label: 'Mora crítica',
    desc: 'Más de 15 días',
    icon: '\u{1f6a8}', color: 'var(--color-danger)',
    aplica: ({ prestamo }) => prestamo && (prestamo.diasMora ?? 0) > 15,
    getSecciones: (ctx) => secsMora('critica', ctx),
  },
  {
    id: 'felicitacion',
    label: 'Felicitación',
    desc: 'Cliente cumplido',
    icon: '\u{1f389}', color: 'var(--color-purple)',
    // ⚠ POR `porcentajeDe`: con el campo crudo, un préstamo que llega sin él
    // se lee como 0% y esta plantilla no se ofrecía NUNCA desde el recibo.
    aplica: ({ prestamo }) => prestamo && prestamo.estado === 'activo' && porcentajeDe(prestamo) >= 50 && (prestamo.diasMora ?? 0) === 0,
    getSecciones: null,
    generar: ({ cliente, prestamo, orgNombre }) => generarTextoFelicitacion(cliente, prestamo, { orgNombre }),
  },
  {
    id: 'renovacion',
    label: 'Ofrecer renovación',
    desc: 'Cerca de terminar',
    icon: '\u{1f504}', color: 'var(--color-teal)',
    aplica: ({ prestamo }) => prestamo && (prestamo.estado === 'completado' || porcentajeDe(prestamo) >= 80),
    getSecciones: null,
    generar: ({ cliente, orgNombre }) => generarTextoRenovacion(cliente, { orgNombre }),
  },
  {
    id: 'historial',
    label: 'Historial completo',
    desc: 'Todos los pagos del crédito',
    icon: '\u{1f4c4}', color: 'var(--color-info)',
    aplica: ({ prestamo }) => prestamo && (prestamo.pagos?.length ?? 0) > 0,
    getSecciones: secsHistorial,
  },
  {
    id: 'oferta_credito',
    label: 'Oferta de crédito',
    desc: 'Cliente sin préstamo activo',
    icon: '\u{1f4b0}', color: 'var(--color-success)',
    aplica: ({ prestamo }) => !prestamo || prestamo.estado === 'completado',
    getSecciones: null,
    generar: ({ cliente, orgNombre }) => `Hola ${cliente.nombre} \u{1f44b}\n\nTenemos crédito disponible para ti con aprobación inmediata.\n\nSi necesitas financiamiento, escríbenos por aquí y te explicamos las condiciones. Sin compromiso.\n\n${firma(orgNombre)} \u{1f4bc}`,
  },
  {
    id: 'visita',
    label: 'Confirmar visita',
    desc: 'Coordinar cobro hoy',
    icon: '\u{1f6b6}', color: 'var(--color-info)',
    aplica: () => true,
    getSecciones: null,
    generar: ({ cliente, orgNombre }) => generarTextoVisita(cliente, { orgNombre }),
  },
  {
    id: 'comprobante',
    label: 'Pedir comprobante',
    desc: 'Solicitar foto de pago',
    icon: '\u{1f4f8}', color: 'var(--color-purple)',
    aplica: () => true,
    getSecciones: null,
    generar: ({ cliente, orgNombre }) => generarTextoComprobantePedido(cliente, { orgNombre }),
  },
  {
    id: 'libre',
    label: 'Mensaje libre',
    desc: 'Escribir desde cero',
    icon: '✏️', color: '#94a3b8',
    aplica: () => true,
    getSecciones: null,
    generar: ({ cliente }) => `Hola ${cliente.nombre} \u{1f44b}\n\n`,
  },
]

// ─── Persistencia (localStorage + DB) ─────────────────────────
// localStorage sirve como cache inmediata (sin latencia).
// La DB (via /api/plantillas-wa) es la fuente de verdad para
// sincronizar entre dispositivos.

function storageKey(orgId) {
  return `cf-wa-plantillas-${orgId || 'default'}`
}

export function cargarConfigPlantillas(orgId) {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(storageKey(orgId))
    return raw ? JSON.parse(raw) : {}
  } catch { return {} }
}

export function guardarConfigPlantillas(orgId, config) {
  if (typeof window === 'undefined') return
  try { localStorage.setItem(storageKey(orgId), JSON.stringify(config)) } catch {}
  fetch('/api/plantillas-wa', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  }).catch(() => {})
}

export async function sincronizarPlantillasDesdeDB(orgId) {
  if (typeof window === 'undefined') return {}
  try {
    const res = await fetch('/api/plantillas-wa')
    if (!res.ok) return cargarConfigPlantillas(orgId)
    const dbConfig = await res.json()
    if (dbConfig && typeof dbConfig === 'object' && Object.keys(dbConfig).length > 0) {
      try { localStorage.setItem(storageKey(orgId), JSON.stringify(dbConfig)) } catch {}
      return dbConfig
    }
    const local = cargarConfigPlantillas(orgId)
    if (Object.keys(local).length > 0) {
      fetch('/api/plantillas-wa', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(local),
      }).catch(() => {})
    }
    return local
  } catch {
    return cargarConfigPlantillas(orgId)
  }
}

// ─── Generación de texto con secciones ────────────────────────

export function getSeccionesActivas(templateId, ctx, orgId) {
  const tmpl = PLANTILLAS.find(t => t.id === templateId)
  if (!tmpl?.getSecciones) return null
  const secs = tmpl.getSecciones(ctx)
  const config = cargarConfigPlantillas(orgId)
  const saved = config[templateId]
  if (saved && Array.isArray(saved.secciones)) {
    return new Set(saved.secciones)
  }
  return new Set(secs.filter(s => s.default || s.locked).map(s => s.key))
}

/* ══ DE QUÉ CRÉDITO HABLA EL MENSAJE (6 oct 2026) ════════════════════════════
   «Si un cliente tiene varios créditos, en las plantillas no se sabe de qué
    préstamo se le está dando la información: la de atraso, la de abono…»
   Una línea justo después del saludo, en TODAS las plantillas que tratan de
   un préstamo, puesta aquí y no en cada una: una plantilla nueva la lleva sin
   que nadie se acuerde. La referencia, en lib/prestamos/referencia.js. */
const SIN_CREDITO = new Set(['oferta_credito', 'libre'])
export function conLineaDelCredito(texto, templateId, prestamo) {
  if (!texto || SIN_CREDITO.has(templateId)) return texto
  const ref = referenciaDelCredito(prestamo)
  if (!ref) return texto
  const corte = texto.indexOf('\n')
  const linea = `\u{1f4c4} *${ref}*`
  return corte < 0 ? `${texto}\n\n${linea}` : `${texto.slice(0, corte)}\n\n${linea}${texto.slice(corte)}`
}

/* ══ A QUÉ CUENTA TRANSFERIR (30 nov 2026) ═══════════════════════════════════
   PRESTA MIL: «que yo le pueda poner el número de cuenta bancaria individual a
   cada ruta… son 10 rutas, yo le tengo a cada ruta una cuenta bancaria
   diferente». El cliente contestaba «pásame el número de cuenta» y había que
   escribirlo a mano. Decisión de Carlos: en TODOS los mensajes de cobro y de
   atraso. La cuenta es `Ruta.cuentaTransferencia` de la ruta del cliente y
   llega en `ctx.cuentaTransferencia` (la pide la hoja de WhatsApp). Va antes de
   la firma, como los campos propios. Sin cuenta, el mensaje queda igual. */
const CON_CUENTA = new Set(['recordatorio', 'historial', 'visita', 'comprobante', 'mora_suave', 'mora_firme', 'mora_critica'])

export function conCuentaDeLaRuta(texto, templateId, ctx) {
  const cuenta = typeof ctx?.cuentaTransferencia === 'string' ? ctx.cuentaTransferencia.trim() : ''
  if (!texto || !cuenta || !CON_CUENTA.has(templateId)) return texto
  const linea = `Puedes transferir a: *${cuenta}*`
  if (texto.includes(linea)) return texto
  const bloque = `\u{1f3e6} ${linea}`
  const f = firma(ctx?.orgNombre)
  const i = f ? texto.lastIndexOf(f) : -1
  return i > 0 ? `${texto.slice(0, i)}${bloque}\n\n${texto.slice(i)}` : `${texto}\n\n${bloque}`
}

export function generarTextoPlantilla(templateId, ctx, orgId) {
  return conCuentaDeLaRuta(
    conLineaDelCredito(generarTextoSinCredito(templateId, ctx, orgId), templateId, ctx?.prestamo),
    templateId, ctx,
  )
}

function generarTextoSinCredito(templateId, ctx, orgId) {
  const tmpl = PLANTILLAS.find(t => t.id === templateId)
  if (!tmpl) return ''

  if (tmpl.getSecciones) {
    try {
      const secs = tmpl.getSecciones(ctx)
      const activas = getSeccionesActivas(templateId, ctx, orgId)
      let texto = secs
        .filter(s => s.locked || activas.has(s.key))
        .map(s => s.texto)
        .join('')
        .trim()

      const config = cargarConfigPlantillas(orgId)
      const extras = config[templateId]?.extras
      if (Array.isArray(extras) && extras.length > 0) {
        const firmaIdx = texto.lastIndexOf(firma(ctx.orgNombre))
        const extraText = extras.map(e => `\u{1f4cb} ${e.nombre}: ${e.valor}`).join('\n')
        if (firmaIdx > 0) {
          texto = texto.slice(0, firmaIdx) + extraText + '\n\n' + texto.slice(firmaIdx)
        } else {
          texto += '\n' + extraText
        }
      }
      return texto
    } catch { return '' }
  }

  if (tmpl.generar) {
    try { return tmpl.generar(ctx) } catch { return '' }
  }
  return ''
}
