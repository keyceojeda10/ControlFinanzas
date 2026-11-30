// ═══════════════════════════════════════════════════════════════════════════
// LA CONCILIACION — tres columnas que se comparan, no cinco lineas que se suman
//
// ── LO QUE HABIA, Y POR QUE NO PODIA FUNCIONAR ────────────────────────────
//
// La caja del dia enseña una banda: base + cobrado − prestado − gastos +
// ajustes = saldo. Y «ajustes» se calcula asi (app/api/caja/route.js:660):
//
//     ajustesOperativosDia = (saldoCapitalActual − baseInicialDia)
//                            − recogida + desembolsadoDia + gastos
//
// Sustituye y sale la identidad: la banda CUADRA SIEMPRE, por algebra. No
// porque las cuentas esten bien, sino porque la ultima linea se define como
// exactamente lo que falta para que cuadren. Cualquier error de las otras
// cuatro se traslada integro ahi y nada lo señala.
//
// Por eso el cliente de 10 cobradores dice que su caja no cuadra y la app le
// enseña una banda perfecta. Y por eso alguien de ese negocio acabo asentando
// un «Descuento aplicado (CUADRE)» de $1.178.647.000 el 7 de julio para
// forzarlo a mano, dejandose el capital en −$1.142.705.070 durante dos dias.
// El descuadre existia; lo que faltaba era poder verlo.
//
// ── LA REGLA DE ORO ───────────────────────────────────────────────────────
//
//     `sinExplicar` NO SE SUMA JAMAS AL SALDO.
//
// Si no es cero, la pantalla lo dice. Un cero es una afirmacion; un residuo
// mudo es una mentira. Todo lo demas de este archivo se deduce de ahi.
//
// ── LAS TRES COLUMNAS ─────────────────────────────────────────────────────
//
//   LIBRO        solo `MovimientoCapital`. Cierra por construccion —y esta
//                bien, es su propia aritmetica— pero cada linea es auditable
//                fila por fila, con autor, motivo y hora.
//   OPERACIONES  lo que dicen las tablas de origen: `Pago`, `GastoMenor`, y
//                el efectivo que de verdad salio en los desembolsos.
//   FISICO       el fajo que el administrador conto. `CierreCaja.efectivoRecibido`.
//
// Entre LIBRO y OPERACIONES salen tres diferencias CON NOMBRE, y un cuarto
// numero —`sinExplicar`— que deberia ser cero y que jamas se suma a nada.
//
// ── LA CADENA DE TRES BRECHAS ─────────────────────────────────────────────
//
// Hoy las tres colapsan en un numero, y por eso «no me cuadra» no tiene
// respuesta. Separadas, cada una tiene dueño y accion distinta:
//
//     esperado del dia            ← el calendario decia que tocaba
//       │ INCUMPLIMIENTO            el cliente no pago      → es del cliente
//     recaudado segun operaciones ← los pagos registrados
//       │ DESFASE DE REGISTRO       pago sin asiento        → es del software
//     recaudado segun el libro    ← los asientos
//       │ FALTANTE DE CAJA          plata que no aparecio   → es del cobrador
//     efectivo contado            ← lo que el admin recibio
//
// ⚠ El faltante se compara EFECTIVO CONTRA EFECTIVO. Una caja fisica no
// contiene Nequi: en el cliente grande el 12% del recaudo entra por
// transferencia ($35.261.200), y meterlo en la comparacion hace que el fajo de
// la noche no cuadre nunca.
// ═══════════════════════════════════════════════════════════════════════════

// El vocabulario de alcances vive en el diccionario, no aqui. Tenerlo escrito
// en dos sitios es la misma falta que este modulo vino a arreglar, solo que con
// nombres en vez de con pesos. Se reexporta para no tocar a los que ya lo
// importan de aqui.
import { esAsientoDeMigracion } from './abono-previo.js'
import { seguroDelAsiento } from './seguro.js'

export { ALCANCE } from './definiciones.js'

// Los tres niveles a los que se puede conciliar una caja. El diccionario conoce
// dos mas —cliente y prestamo— que no son cajas y por eso no valen aqui.
const ALCANCES_DE_CAJA = Object.freeze(['organizacion', 'ruta', 'cobrador'])

/**
 * ¿Este asiento movio EFECTIVO de verdad?
 *
 * El descuento y el interes perdonado se asientan como egreso de capital
 * (app/api/prestamos/[id]/pagos/route.js:639 y :655). Ninguno de los dos es
 * plata que salio de la caja: bajan la CARTERA, no la bolsa. Pero como
 * `disponibleHoy = Capital.saldo`, la resta es permanente y acumulativa.
 *
 * Se deduce de la descripcion en vez de leer una columna porque la columna no
 * existe todavia. Cuando exista (`afectaCaja`), esta funcion es lo que hay que
 * usar para poblarla — y por eso vive aqui y no dentro de una ruta.
 *
 * ⚠ Los «Reverso recaudo» y «Reverso pago anulado» SI afectan la caja: son
 * plata que entro y despues se anulo. Meterlos aqui fue mi primer error
 * midiendo, y daba $2.611 millones de falso fantasma — mas que todo el capital
 * en la calle.
 */
export function afectaCaja(mov) {
  const d = mov?.descripcion || ''
  if (/^Descuento aplicado/i.test(d)) return false
  if (/perdonado/i.test(d)) return false
  if (/^Reverso descuento/i.test(d)) return false

  /* ⚠ UN ASIENTO QUE DEJA EL SALDO DONDE ESTABA NO MOVIÓ EFECTIVO.
   *
   * Reportado por Inversiones L&D el 16 ago 2026, con la captura de su caja del
   * día 15 y un «¿qué pasa aquí?»:
   *
   *     Con lo que amaneciste   $1.000.000
   *     Lo que entró          + $2.952.000
   *     Lo que prestaste      − $4.150.000
   *     ⚠ Hoy la cuenta no cierra: $1.200.000 sin explicación
   *     SALDO EN CAJA           $1.002.000
   *
   * Reconstruido contra su base: ese día prestó $2.950.000 de verdad, no
   * $4.150.000. La diferencia son DOS asientos de $600.000 con la descripción
   * «Reserva de capital por préstamo de cliente asignado a la ruta», que salen
   * al asignarle clientes a una ruta con capital: llevan `ajusteArranqueRuta` y
   * **mueven la bolsa de la ruta, no la caja del negocio**. Se ve en el propio
   * asiento — `saldoAnterior` y `saldoNuevo` son idénticos—.
   *
   * Y esos $1.200.000 son, al peso, el «sin explicación» que la propia pantalla
   * ya estaba denunciando. O sea: la conciliación tenía razón y el que estaba
   * mal era el renglón de arriba.
   *
   * ⚠ NO se mira `ajusteArranqueRuta` sino el saldo, a propósito: la regla que
   *   importa es «no movió la caja», y así vale para cualquier asiento futuro
   *   que tampoco la mueva sin tener que acordarse de añadirlo aquí.
   *
   * ⚠ Y solo cuando los dos saldos son NÚMEROS. Un `select` de Prisma que no
   *   los pida los deja en `undefined`, y `undefined === undefined` habría
   *   escondido TODOS los movimientos sin un solo error. Ver los dos sitios que
   *   llaman a esto: los dos los piden, y así queda fijado.
   */
  const antes = mov?.saldoAnterior
  const despues = mov?.saldoNuevo
  if (typeof antes === 'number' && typeof despues === 'number' && Math.round(antes) === Math.round(despues)) {
    return false
  }

  return true
}

/* ══ EL FAJO NO ES EL LIBRO ═══════════════════════════════════════════════════
 *
 * Estos son los asientos que el SISTEMA escribe para corregirse a sí mismo. La
 * bolsa cambia; el fajo que el cobrador lleva encima, no.
 *
 * Reportado por PRESTA MIL el 20 ago 2026: «cuando yo elimino un préstamo dice
 * corrección a favor, entonces me aparecieron 40 mil pesos. Ya las cuentas no
 * van a cuadrar».
 *
 * Su caso, al peso, reconstruido de su base:
 *
 *   14 ago 21:28  desembolso a MARIA GÓMEZ   −$50.000   (salió de su fajo ESE día)
 *   20 ago 00:29  pago recibido                +$10.000  (entró a su fajo HOY)
 *   20 ago 00:40  se elimina el préstamo
 *                   Reverso desembolso        +$50.000
 *                   Reverso recaudo           −$10.000
 *
 * Y la caja de esa mañana le pedía $40.000 de más: los $50.000 volvían a entrar
 * seis días después de haber salido, y los $10.000 se restaban DOS VECES —una
 * al borrarse el pago, que desaparece de «Cobró en efectivo», y otra por el
 * reverso—.
 *
 * ⚠ NO ES EL CASO RARO. Medido sobre 30 días en producción: 291 asientos así en
 * 122 cajas de cobrador-día. La peor, la ruta #10 el 14 de agosto, con
 * $18.839.800 de «correcciones a favor» que nunca fueron billetes — casi todos
 * de la cancelación «devolver todo a caja», la misma que ya se retiró el 15.
 *
 * El asiento está BIEN y se queda: el capital de la ruta sí tiene que volver a
 * su sitio. Lo que estaba mal era contarlo como plata en la mano.
 */
const CORRIGEN_EL_LIBRO = [
  /^Reverso/i,
  /^Cancelaci[óo]n pr[ée]stamo/i,
  /^Tarjeta clavo/i,
  /^Correcci[óo]n renovaci[óo]n/i,
  /* Unir una ruta con otra pasa su capital de una bolsa a la otra: ningún
     cobrador recibe ni entrega un billete por eso (lib/rutas/fusionar.js). */
  /^Uni[óo]n de rutas/i,
  /* Lo mismo al darle capital propio a una ruta (su cuenta interna vuelve al
     negocio) y al pasar un cliente con préstamos de una bolsa a otra
     (lib/rutas/traslado.js). */
  /* Con la frase entera que escribe el código: «Capital propio» a secas es
     justo lo que alguien teclea al meterle plata a una ruta. */
  /^Capital propio: .+ (empieza su capital propio|queda en el negocio)$/i,
  /^Traslado de clientes: .*\d+ préstamos? de /i,
  /* Corregir un préstamo de otro día con otro monto: la diferencia salió (o no
     salió) aquel día, no hoy (lib/dinero/corregir-prestamo.js). */
  /^Correcci[óo]n de pr[ée]stamo/i,
]

/**
 * ¿Este asiento movió BILLETES en la mano del cobrador ese día?
 *
 * Es la pregunta de «tiene que entregar», que son billetes contados, y NO la de
 * `afectaCaja`, que es la de la bolsa del negocio. Un asiento puede mover la
 * bolsa sin mover el fajo: eso es justo lo que hace un reverso.
 *
 * La lista de arriba es negra a propósito, no blanca: las descripciones que
 * empiezan por esos prefijos las escribe el CÓDIGO y por eso son fiables. Todo
 * lo que teclea una persona —un cuadre, una reposición de base— se queda como
 * efectivo, que es lo que es.
 */
/* ── ⚠ LA EXCEPCIÓN: EDITAR UN PRÉSTAMO SÍ MUEVE BILLETES ────────────────────
 *
 * Editar el monto de un préstamo escribe DOS asientos en el mismo instante:
 *
 *     Desembolso préstamo a ALEXYA               −$250.000   (al crearlo)
 *     Reverso desembolso - edición préstamo      +$250.000   ┐ misma
 *     Desembolso actualizado - edición préstamo  −$300.000   ┘ milésima
 *
 * Los dos últimos son UNA PAREJA cuyo neto es la diferencia que de verdad
 * cambió de manos. Con el reverso excluido y el actualizado dentro, el fajo
 * veía −$550.000 donde salieron $300.000: le restaba al cobrador el préstamo
 * entero DOS VECES.
 *
 * Medido en producción sobre 60 días: 39 parejas así, en 26 días distintos y
 * **15 organizaciones**. No es el caso raro.
 *
 * Sale bien en los tres escenarios reales:
 *   · se entregó más (250 → 300):        −250 +250 −300 = −300  ✓
 *   · se tecleó mal (581 → 581.000):     −581 +581 −581.000     ✓
 *   · se corrige días después:           +250 −300 = −50, la diferencia  ✓
 *
 * ⚠ Queda un caso torcido y conocido: corregir días después un monto que nunca
 *   cambió de manos mueve el fajo del día de la CORRECCIÓN, no el del préstamo.
 *   El capital total sigue cuadrando; lo que se desplaza es la fecha. */
const ES_REVERSO_DE_EDICION     = /^Reverso desembolso - edici[óo]n/i
const ES_DESEMBOLSO_ACTUALIZADO = /^Desembolso actualizado/i
/* Los asientos que SÍ son el desembolso saliendo por primera vez. `Desembolso
   actualizado` queda fuera a propósito: es la otra mitad de la pareja. */
const ES_DESEMBOLSO_ORIGINAL    = /^Desembolso (pr[ée]stamo|por renovaci[óo]n)/i
// Lo que escribe borrar un préstamo (app/api/prestamos/[id], DELETE).
const ES_REVERSO_ELIMINADO      = /^Reverso desembolso - pr[ée]stamo eliminado/i
const ES_ABONO_PREVIO           = /^Abono previo/i

/**
 * Los préstamos cuyo desembolso salió HOY, dentro de esta misma lista.
 *
 * Es el contexto que le falta a `afectaElFajo` para resolver la pareja de
 * edición sin equivocarse: mirando un asiento suelto no hay forma de saber si
 * el billete que corrige salió hoy o hace tres semanas.
 */
/* Los reversos que ANULAN UN COBRO. Se reconocen por el texto porque lo
   escribe el código; `referenciaTipo` no basta —los descuentos también son
   `pago`— y excluirlos por referencia se llevaría por delante al descuento. */
const ES_REVERSO_DE_COBRO = /^Reverso (pago anulado|recaudo)/i
const ES_RECAUDO_ORIGINAL = /^Pago recibido/i

/**
 * Los cobros cuyo asiento de entrada está HOY en esta misma lista.
 *
 * ⚠ POR QUÉ HACE FALTA: al anular un pago, la fila de `Pago` se BORRA pero su
 * asiento de recaudo se queda en el libro, y encima se escribe un reverso. Así
 * que quien reconstruye una cifra mezclando las dos fuentes —«lo cobrado» sale
 * de `Pago`, «los ajustes» del libro— resta ese pago DOS VECES: una porque ya
 * no está entre los cobros, otra por el reverso.
 *
 * Es el caso que PRESTA MIL reportó el 20 ago 2026 sobre la RUTA #9. Su
 * cobrador registró por error un pago de $3.393.000 a las 9:14 y él lo anuló a
 * las 10:22. La caja del administrador le decía «Le queda en la ruta
 * −$3.266.000» en un día de $119.000 cobrados y $0 prestados:
 *
 *     26.000 + 40.000 + 79.000 − 3.393.000 − 1.800 − 16.200 = −3.266.000
 *
 * Los $1.800 y los $16.200 son descuentos y sí bajan el capital. Los
 * $3.393.000 son el pago que nunca existió, contado dos veces.
 *
 * Si el pago anulado era de un día ANTERIOR el reverso sí resta: aquella plata
 * entró de verdad y hoy se quita. Por eso la pregunta es «¿está su recaudo en
 * esta lista?» y no «¿es un reverso?».
 */
export function cobrosRevertidosElMismoDia(movimientos = []) {
  /* Se empareja por PRÉSTAMO **Y POR IMPORTE**, y cada recaudo solo cancela un
     reverso. Emparejar solo por préstamo se equivoca al revés: un pago de ayer
     anulado hoy en un cliente que HOY volvió a pagar quedaría marcado como «ya
     descontado» y su reverso no restaría nunca. Aquella plata entró de verdad y
     hoy se quita, así que tiene que restar. Con el importe delante, el reverso
     de $100.000 busca un recaudo de $100.000 de hoy en ese mismo préstamo.

     Un cliente puede pagar tres veces en el día sobre el mismo préstamo —el de
     PRESTA MIL pagó $100.000, se le anuló, y pagó $86.000 y $14.000 después—,
     de ahí el recuento en vez de un conjunto: dos pagos iguales el mismo día
     con uno anulado dejan el otro en pie. */
  const recaudosDeHoy = new Map()
  const clave = (m) => `${m.referenciaId}|${Math.round(m.monto || 0)}`
  for (const m of movimientos) {
    if (!m?.referenciaId) continue
    if (!ES_RECAUDO_ORIGINAL.test(m?.descripcion || '')) continue
    recaudosDeHoy.set(clave(m), (recaudosDeHoy.get(clave(m)) || 0) + 1)
  }
  const ids = new Set()
  for (const m of movimientos) {
    if (!m?.referenciaId) continue
    if (!ES_REVERSO_DE_COBRO.test(m?.descripcion || '')) continue
    const quedan = recaudosDeHoy.get(clave(m)) || 0
    if (quedan <= 0) continue
    recaudosDeHoy.set(clave(m), quedan - 1)
    ids.add(m.id)
  }
  return ids
}

export function desembolsosOriginalesDelDia(movimientos = []) {
  const ids = new Set()
  for (const m of movimientos) {
    if (m?.referenciaId && ES_DESEMBOLSO_ORIGINAL.test(m?.descripcion || '')) ids.add(m.referenciaId)
  }
  return ids
}

/* ── ⚠ QUIEN CUENTA «LO PRESTADO» CON EL MONTO VIGENTE NO SUMA LA PAREJA ─────
 *
 * `afectaElFajo` responde para quien suma TODOS los asientos del libro: ahí
 * −100 +100 −50 = −50 y la pareja tiene que entrar. La caja del cobrador NO
 * suma el libro para «Prestó»: toma de cada préstamo su desembolso MÁS
 * RECIENTE (`getDesembolsosCobradorDia`), que ya es el monto corregido. Sumarle
 * encima el reverso devolvía el monto viejo una segunda vez.
 *
 * PRESTA MIL, RUTA #6, 9 oct 2026: prestó $100.000 a las 10:06, lo bajó a
 * $50.000 a las 10:19, y la caja decía «Tiene que entregar $415.000» con una
 * «Corrección a favor» de $100.000. Eran $315.000 —lo que decía el capital
 * de la ruta—: 304 + 235 − 200 − 24.
 *
 * Y la otra vía, la de un préstamo de OTRO día: su único desembolso de hoy es
 * el «actualizado», que «lo más reciente gana» contaba como préstamo NUEVO de
 * hoy (18 casos en 5 negocios desde el 20 ago). El billete salió en su día:
 * la pareja solo mueve la bolsa, como corrección con su nombre. */
export function esReversoDeEdicion(mov) {
  return ES_REVERSO_DE_EDICION.test(mov?.descripcion || '')
}

export function esDesembolsoActualizado(mov) {
  return ES_DESEMBOLSO_ACTUALIZADO.test(mov?.descripcion || '')
}

/** Los reversos de edición que «Prestó» (monto vigente) YA descontó: los de un
 *  préstamo que salió hoy y cuyo importe casa AL PESO con un desembolso suyo de
 *  la lista. ⚠ En una RENOVACIÓN editada el reverso habla del CAPITAL anterior
 *  ($150.000) y no del billete que salió ($54.000): ese no casa y se queda como
 *  estaba. Se empareja por importe y no por orden porque la pareja se escribe en
 *  la misma milésima y la base no garantiza cuál sale primero. */
export function reversosYaEnLoPrestado(movimientos = [], originalesDeHoy = new Set()) {
  const disponibles = new Map()
  const clave = (m) => `${m.referenciaId}|${Math.round(m.monto || 0)}`
  for (const m of movimientos) {
    if (!m?.referenciaId || m.tipo !== 'desembolso') continue
    disponibles.set(clave(m), (disponibles.get(clave(m)) || 0) + 1)
  }
  const ids = new Set()
  for (const m of movimientos) {
    if (!m?.referenciaId || !esReversoDeEdicion(m) || !originalesDeHoy.has(m.referenciaId)) continue
    const quedan = disponibles.get(clave(m)) || 0
    if (quedan <= 0) continue
    disponibles.set(clave(m), quedan - 1)
    ids.add(m.id)
  }
  return ids
}

/** Préstamos cuyo ÚNICO desembolso en esta lista es la corrección de una
 *  edición: el préstamo salió otro día y hoy solo se corrigió su monto. */
export function corregidosDeOtroDia(movimientos = []) {
  const conActualizado = new Set()
  const conOtro = new Set()
  for (const m of movimientos) {
    if (!m?.referenciaId) continue
    if (m.tipo && m.tipo !== 'desembolso') continue
    if (esDesembolsoActualizado(m)) conActualizado.add(m.referenciaId)
    else conOtro.add(m.referenciaId)
  }
  return new Set([...conActualizado].filter((id) => !conOtro.has(id)))
}

export function afectaElFajo(mov, originalesDeHoy = null) {
  if (!afectaCaja(mov)) return false
  // Un movimiento por transferencia baja la bolsa pero no el fajo.
  if (mov?.metodoPago === 'transferencia') return false
  const d = mov?.descripcion || ''

  if (ES_REVERSO_DE_EDICION.test(d) || ES_DESEMBOLSO_ACTUALIZADO.test(d)) {
    /* La pareja solo mueve billetes si el desembolso que corrige salió HOY:
       entonces los TRES asientos del día suman lo que de verdad se entregó
       (−250 +250 −300 = −300, al peso).

       Si la corrección llega días después, el billete ya salió en su día y
       moverlo hoy inventa un descuadre. Y no es teórico: hay tres casos en
       producción de un cero de más al teclear —uno de $1.000.000.000 donde
       iban $1.000.000— que le habrían enseñado al cobrador «te sobran 999
       millones» el día de la corrección. */
    return Boolean(originalesDeHoy?.has?.(mov?.referenciaId))
  }

  return !CORRIGEN_EL_LIBRO.some((re) => re.test(d))
}

/** Direccion real de un asiento: el libro la guarda en los saldos, no en una columna. */
export function esIngreso(mov) {
  return Number(mov?.saldoNuevo ?? 0) >= Number(mov?.saldoAnterior ?? 0)
}

const redondo = (n) => Math.round(Number(n) || 0)

/**
 * Resume los movimientos de un dia como los ve el LIBRO.
 *
 * `apertura` sale del `saldoAnterior` del primer asiento, no de re-derivarlo
 * sumando: el libro ya lo guarda y re-calcularlo es como se cuelan los errores.
 *
 * ⚠ EL DIA SIN MOVIMIENTOS. Si no hay ni un asiento no hay «primer asiento», y
 * la apertura salia en CERO: la pantalla decia «con lo que amaneciste $0»
 * mientras su propio titular decia «saldo en caja $3.895.947». Reportado en
 * produccion con esas dos cifras en la misma tarjeta.
 *
 * Y no es un cero cosmetico: la cuenta entera queda «$0 + $0 − $0 = $0», o sea
 * el desglose CONTRADICE al titular que tiene encima. Es el mismo patron que
 * ya me costo una pantalla vacia: optimizar para el dia lleno y romper el dia
 * en blanco, que es justo como se abre la caja cada mañana.
 *
 * `saldoPrevio` es el saldo con el que se llega al dia —el `saldoNuevo` del
 * ultimo asiento ANTERIOR—. Se PASA, no se deduce: deducirlo aqui seria
 * re-derivar, que es lo que este comentario lleva advirtiendo desde arriba.
 * Solo se usa cuando el dia no tiene asientos propios; en cuanto hay uno, manda
 * el libro.
 */
/* ══ UN REVERSO DE GASTO NO ES UN AJUSTE DE CAJA ═════════════════════════════
 *
 * Cuando se borra o se rechaza un gasto ya asentado, el libro escribe un
 * movimiento contrario. Ese movimiento es de tipo `ajuste` —para que devuelva la
 * plata— pero NO es un ajuste de caja: es la anulación de un gasto.
 *
 * ⚠ CONTARLO COMO AJUSTE DEJABA EL DÍA ROTO PARA SIEMPRE. La conciliación
 *   compara los gastos del LIBRO contra los gastos de la TABLA. Al borrar el
 *   gasto, la tabla baja a cero y el libro se quedaba con el egreso entero,
 *   porque su reverso estaba contado en otro renglón. Resultado: «$282.000 de
 *   gastos que no cuadran», sin nada que el prestamista pudiera hacer.
 *
 * Lo destapó Oswaldo Castilla el 16 ago 2026, que se pasó la mañana
 * registrando, ajustando y borrando el mismo gasto contra ese aviso.
 *
 * Se reconoce por la referencia, no por el texto: la descripción se puede
 * cambiar sin que nadie se acuerde de esta función. */
export function esReversoDeGasto(m) {
  return m?.tipo === 'ajuste' && m?.referenciaTipo === 'gasto'
}

/* ══ NI UN REVERSO DE PAGO ═══════════════════════════════════════════════════
 *
 * Es EL MISMO fallo de arriba por el otro camino, y lo reportó la misma persona:
 * Oswaldo Castilla (Inversiones L&D), el 22 ago 2026, con su caja del día
 * delante:
 *
 *     Correcciones            − $60.000
 *     ⚠ Hoy la cuenta no cierra: $60.000 asentados de más.
 *
 * «No sabe por qué le sale ese valor de corrección.»
 *
 * Desglosado hasta el peso contra producción: a las 9:42 se registró un cobro de
 * $60.000 y a las 9:44 se anuló. El libro guarda el cobro —es el rastro, no se
 * borra— y le pone encima el reverso. La fila del pago, en cambio, desaparece.
 *
 * Así que la conciliación comparaba 45 asientos contra 44 pagos vivos y cantaba
 * la diferencia como si faltara plata. No faltaba: el saldo del día cerraba al
 * peso ($1.000.000 + $3.759.000 − $2.400.000 − $60.000 = $2.299.000).
 *
 * Contarlo como «ajuste» tenía además una segunda consecuencia fea: la línea
 * «Correcciones» enseñaba $60.000 que nadie había corregido a mano, y la lista
 * de movimientos de debajo sumaba $3.699.000 mientras «Lo que entró» decía
 * $3.759.000. Dos cifras distintas para lo mismo en la misma pantalla.
 *
 * Restándolo del recaudo, el neto del libro no cambia —sale de la misma resta—
 * pero las dos cuentas vuelven a hablar del mismo conjunto.
 *
 * Medido en producción: **668 anulaciones del mismo día en los últimos 60**,
 * cada una encendiendo la alarma en su caja. ⚠ Quedan fuera las 563 que se
 * anularon en un día POSTERIOR: ahí el reverso cae en otra caja y el día del
 * cobro sigue enseñando el aviso. Ver la nota al final del fichero.
 *
 * Se reconoce por la referencia, no por el texto. Y el reverso de un DESCUENTO
 * no llega hasta aquí: `afectaCaja` lo deja fuera antes, porque un descuento no
 * es plata que se mueva. */
export function esReversoDePago(m) {
  return m?.tipo === 'ajuste' && m?.referenciaTipo === 'pago'
}

/* ⚠ EL ASIENTO QUE NO ES PLATA PERO SÍ MUEVE EL SALDO.
 *
 * `apertura` y `cierre` salen de `orden` —sin filtrar— y las líneas salen de
 * `vivos = orden.filter(afectaCaja)`. Un asiento que `afectaCaja` deja fuera y
 * que aun así movió `Capital.saldo` entra en el punto de llegada y no entra en
 * ningún sumando: la banda descuadra por su importe exacto y el prestamista lee
 * «la cuenta no cierra» sin que nada le diga de dónde sale.
 *
 * Reportado el 26 de agosto de 2026: un negocio con CERO cobros en el día veía
 * «las líneas suman $1.449.000 y el saldo dice $1.519.000». Los $70.000 eran su
 * corrección de capital de esa tarde, el único asiento de su día.
 *
 * ⚠ SE CLASIFICA POR EL SIGNO DEL DELTA, NO POR LA DESCRIPCIÓN A SECAS. Un
 * «Descuento aplicado» que SUBE el saldo no es un perdón: es capital inventado
 * por un recálculo, y ése tiene que seguir encendiendo la alarma. Lo que no
 * encaja cae en `sospechosos`, que NO se pinta — así el aviso sigue rojo donde
 * debe. Medido en el espejo: 197 asientos de esta familia en 18 negocios, los
 * 197 con el signo que les toca. */
function clasificarSinEfecto(r, m, delta) {
  if (m.referenciaTipo === 'correccion') { r.correcciones += delta; return }
  const d = m.descripcion || ''
  if (/^Reverso/i.test(d)) {
    if (delta > 0) { r.perdonDeshecho += delta; return }
  } else if (delta < 0) { r.perdonado += delta; return }
  r.sospechosos += delta
  r.sospechososCantidad += 1
}

/**
 * Cuánto movió el saldo este conjunto de asientos, sumando uno a uno.
 *
 * ⚠ UNA SOLA IMPLEMENTACIÓN, USADA EN LOS DOS SITIOS. La apertura del día se
 * deriva de esta resta, y la calculan tanto `resumirLibro` como el API de la
 * caja: hacerla dos veces —una en JS y otra con un `SUM` en la base— es cómo
 * se llega a que dos cifras de la misma pantalla difieran en un peso. Y aquí
 * importa: hay asientos con fracciones de céntimo, así que redondear cada
 * delta no da lo mismo que redondear la suma.
 */
export function loQueSeMovio(movimientos = []) {
  return movimientos.reduce(
    (a, m) => a + redondo((m.saldoNuevo ?? 0) - (m.saldoAnterior ?? 0)), 0,
  )
}

export function resumirLibro(movimientos = [], saldoPrevio = null, saldoActual = null, { migrados = null } = {}) {
  const orden = [...movimientos].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
  const vivos = orden.filter(afectaCaja)

  /* ══ LO QUE SE MOVIÓ HOY, SUMANDO ASIENTO A ASIENTO ══════════════════════
   *
   * ⚠ CADA ASIENTO SABE LO QUE MOVIÓ ÉL; LA CADENA ENTERA PUEDE MENTIR. Las
   * dos fotos de una fila son fiables por separado —su resta es su efecto—
   * pero que la última de una fila enganche con la primera de la siguiente NO
   * está garantizado: basta con que alguien borre un movimiento del medio, o
   * con que uno entre con fecha de otro momento, para que la cadena se parta.
   *
   * Reportado el 27 de agosto de 2026 por un prestamista que llevaba días
   * peleándose con esto: «se me descuadra mucho la caja, cuando quiero retirar
   * un dinero se me descuadra enseguida todo». Su mañana, en el registro:
   * retiró $1.019.000 a las 09:01, lo deshizo a las 09:04, lo rehízo de otra
   * forma a las 09:12, borró los dos a las 09:43 y a las 09:44 metió un ajuste
   * de $2.038.000 para cuadrarlo a mano. El asiento del «deshecho» hereda la
   * fecha del original —a propósito, para no dejar descuadrado el día viejo—,
   * así que al borrar el original quedó ordenado DETRÁS del ajuste posterior.
   * Su tarjeta acabó enseñando TRES cifras distintas: las líneas sumaban
   * $1.519.000, el aviso decía que el saldo era $2.538.000 y el saldo en caja
   * decía $500.000. */
  const deltaTotal = loQueSeMovio(orden)
  /* ── LOS DESEMBOLSOS QUE SALIERON DENTRO DE ESTA LISTA, CON SU IMPORTE ──
     Lo necesita el reverso de una edición para saber si corrige un billete de
     hoy o uno de hace tres semanas —el mismo contexto que usa `afectaElFajo`—
     y, además, para saber si de verdad deshace ESE asiento.

     ⚠ EL IMPORTE NO SOBRA. En una RENOVACIÓN el libro apunta el efectivo
     entregado y el reverso habla del capital anterior, que son dos cifras
     distintas: medido, un préstamo con $42.000 de desembolso llevaba un
     reverso de $150.000, y restarlo dejaba el día $108.000 en negativo. Si no
     casan al peso, el reverso no se toca y sigue siendo una corrección. */
  /* ⚠ Y EL «ACTUALIZADO» DE UN PRÉSTAMO NACIDO HOY TAMBIÉN (30 nov 2026). Editar
     dos veces el mismo día escribe un segundo reverso que devuelve el primer
     «actualizado», no el original; sin esto iba a «Correcciones» mientras el
     actualizado seguía en «Lo que prestaste», y la caja acusaba «$570.000 de
     préstamos que no cuadran» (medido en el espejo: 200→300→280→300 mil). El
     de un préstamo de OTRO día sigue fuera: ese va entero a «Correcciones». */
  const corregidosOtroDia = corregidosDeOtroDia(orden)
  const desembolsosDeHoy = new Map()
  // El seguro que cada uno descontó, para quitarlo también si una edición lo deshace.
  const seguroDeHoy = new Map()
  for (const m of orden) {
    if (!m?.referenciaId) continue
    if (esAsientoDeMigracion(m, migrados)) continue
    const d = m?.descripcion || ''
    const actualizadoDeHoy = ES_DESEMBOLSO_ACTUALIZADO.test(d) && !corregidosOtroDia.has(m.referenciaId)
    if (!ES_DESEMBOLSO_ORIGINAL.test(d) && !actualizadoDeHoy) continue
    const k = `${m.referenciaId}|${redondo(m.monto)}`
    desembolsosDeHoy.set(k, (desembolsosDeHoy.get(k) || 0) + 1)
    seguroDeHoy.set(k, [...(seguroDeHoy.get(k) || []), seguroDelAsiento(m.descripcion)])
  }

  /* ── EL PRÉSTAMO DE OTRO DÍA QUE HOY SOLO SE CORRIGIÓ ──
     Su único desembolso en la lista es el «actualizado»: el billete salió en
     su día y hoy solo cambió el monto. Contarlo en «Lo que prestaste» decía que
     hoy salió el monto nuevo ENTERO, el viejo volvía en «Correcciones» y la
     alarma acusaba la diferencia contra los préstamos creados hoy. Soporte de
     Oscar Oyola (14 oct 2026): subió un préstamo del 12 oct de $1.000.000 a
     $1.100.000 y su caja dijo «Lo que prestaste −$1.400.000» (eran $300.000) y
     «Hoy la cuenta no cierra: $1.100.000 de préstamos que no cuadran». La caja
     del administrador ya lo separaba (`corregidosDeOtroDia` en
     app/api/caja/cobrador/[id]); esta no. Ahora la pareja va entera a
     «Correcciones» (−$1.100.000 + $1.000.000 = −$100.000) y el saldo no se
     mueve ni un peso. */
  const soloCorregidos = corregidosDeOtroDia(orden)
  /* ── QUÉ DESHIZO CADA «DESHECHO» ──
     Deshacer un retiro o una inyección a mano escribe un ajuste contrario que
     apunta al original (`caja_ajuste_reverso` → su id). Iba a «Correcciones» y
     el original se quedaba en su línea: «Plata que sacaste −$1.400.000» y
     «Correcciones +$1.400.000» por algo que no pasó. Se descuenta de la línea
     del original, como ya se hace con los reversos de cobros y de gastos. */
  const tipoDe = new Map(orden.filter((m) => m?.id).map((m) => [m.id, m.tipo]))
  /* ── LOS PRÉSTAMOS MIGRADOS QUE ENTRARON HOY ──
     Su desembolso y su abono previo mueven el capital pero no la caja
     (decisión del dueño, 18 oct 2026; ver `lib/dinero/abono-previo.js`). Si el
     mismo día se editó uno, la pareja de la edición va con él: es el mismo
     préstamo entrando al sistema con otra cifra. */
  const refsMigradasHoy = new Set(orden
    .filter((m) => afectaCaja(m) && m.tipo === 'desembolso' && esAsientoDeMigracion(m, migrados))
    .map((m) => m.referenciaId)
    .filter(Boolean))

  /* ── EL PRÉSTAMO QUE SE CREÓ Y SE BORRÓ EL MISMO DÍA NO PASÓ ──
     Su desembolso se quedaba en «Lo que prestaste» —el préstamo ya no existe,
     así que las operaciones no lo cuentan— y el reverso de la eliminación caía
     en «Correcciones»: el saldo cuadraba, pero la caja del dueño decía
     «préstamos que no cuadran». Medido el 18 oct 2026: 99 préstamos borrados
     el día en que nacieron, en 46 días de 34 negocios.

     Van juntos y fuera de la cuenta del día: los asientos del préstamo
     (desembolso, su abono previo si era migrado, el reverso del desembolso) y
     el reverso de ese abono, que la eliminación apunta al PRÉSTAMO con
     `referenciaTipo: 'pago'` y se casa por importe. Los cobros normales de ese
     préstamo no: su recaudo y su reverso ya se anulan en «Lo que entró». */
  // Borrado (su reverso) o cancelado (`prestamo_cancelado_*`) ese mismo día.
  const borradosHoy = new Set(orden
    .filter((m) => (m.referenciaTipo === 'prestamo' && ES_REVERSO_ELIMINADO.test(m.descripcion || ''))
      || String(m.referenciaTipo || '').startsWith('prestamo_cancelado'))
    .map((m) => m.referenciaId).filter(Boolean))
  // Nacido hoy: su desembolso ORIGINAL está aquí (no el «actualizado» de una
  // edición de un préstamo de otro día, ni la reserva de ruta).
  const nacidosHoy = new Set(orden
    .filter((m) => m.tipo === 'desembolso' && m.referenciaTipo === 'prestamo' && !m.ajusteArranqueRuta
      && !ES_DESEMBOLSO_ACTUALIZADO.test(m.descripcion || ''))
    .map((m) => m.referenciaId).filter(Boolean))
  /* ── EL REVERSO DE UN ABONO PREVIO VA CON SU ABONO ──
     Anular o borrar un pago escribe un ajuste que apunta al PRÉSTAMO con
     `referenciaTipo: 'pago'` («Reverso pago anulado», «Reverso recaudo -
     préstamo eliminado»). Si deshace el abono previo de un migrado, su abono
     está en la línea de migrados y el reverso no puede quedarse restando de
     «Lo que entró»: se casa por préstamo e importe y van juntos. */
  const reversoDeAbono = new Map()
  for (const abono of orden.filter((m) => m.tipo === 'recaudo' && ES_ABONO_PREVIO.test(m.descripcion || '') && afectaCaja(m))) {
    const par = orden.find((m) => m.tipo === 'ajuste' && m.referenciaTipo === 'pago' && m.referenciaId === abono.referenciaId
      && !esIngreso(m) && redondo(m.monto) === redondo(abono.monto) && !reversoDeAbono.has(m))
    if (par) reversoDeAbono.set(par, abono)
  }
  const anuladosHoy = new Set()
  for (const prestamoId of borradosHoy) {
    if (!nacidosHoy.has(prestamoId)) continue
    /* TODOS sus asientos del día: los del préstamo, los de sus cobros (apuntan
       al préstamo con `referenciaTipo: 'pago'`) y los de la cancelación. Las
       operaciones ya no lo ven —borrado no existe, cancelado se excluye—, así
       que el libro tampoco puede contarlo como prestado ni como cobrado. */
    for (const m of orden) if (m.referenciaId === prestamoId) anuladosHoy.add(m)
  }

  const previo = saldoPrevio == null ? 0 : redondo(saldoPrevio)

  /* ⚠ EL PUNTO DE LLEGADA ES EL SALDO DE VERDAD, NO LA ÚLTIMA FOTO.
   *
   * Con `saldoActual` —el `Capital.saldo` del negocio— el cierre es ése y la
   * apertura se DERIVA restándole lo que se movió hoy. Así la banda cuenta la
   * misma historia que la cifra grande de la pantalla, que siempre salió de
   * ahí, y una cadena rota deja de inventar un descuadre: los deltas siguen
   * siendo correctos aunque las fotos absolutas no lo sean.
   *
   * ⚠ NO SE PASA EN LA CAJA DE UN COBRADOR. Ahí los asientos vienen filtrados
   * por sus rutas y `Capital.saldo` es el de TODO el negocio: derivar la
   * apertura le achacaría a él lo que movieron las otras rutas. Sin
   * `saldoActual` se comporta como siempre, leyendo las fotos.
   *
   * Y esto NO apaga la alarma de verdad: `sinExplicar` enfrenta la suma de los
   * `monto` contra la suma de los deltas, y sigue intacta. Lo que se apaga es
   * el aviso que salía por una foto vieja, que no era un descuadre de plata. */
  const derivado = saldoActual != null && Number.isFinite(Number(saldoActual))

  const r = {
    apertura: derivado ? redondo(Number(saldoActual) - deltaTotal)
      : orden.length ? redondo(orden[0].saldoAnterior) : previo,
    // Un dia sin movimientos cierra donde abrio: es lo que hace que
    // `sinExplicar` siga dando cero y no aparezca un descuadre inventado.
    cierre: derivado ? redondo(Number(saldoActual))
      : orden.length ? redondo(orden[orden.length - 1].saldoNuevo) : previo,
    // Lo que se movió hoy, sumando asiento a asiento. Se devuelve para que
    // quien quiera pueda comprobar la derivación sin rehacerla.
    deltaTotal,
    recaudo: 0, recaudoEfectivo: 0, recaudoDigital: 0,
    desembolsos: 0, gastos: 0, inyecciones: 0, retiros: 0,
    ajustes: 0,
    /* El seguro que se quedó en la mano porque el negocio lo descuenta de lo
       que entrega (lib/dinero/seguro.js). Ya va restado de `desembolsos`: es
       solo para decir por qué «Lo que prestaste» es menos que los préstamos. */
    segurosDescontados: 0,
    // Los asientos que NO movieron efectivo se cuentan aparte y con su nombre,
    // para poder enseñarle al prestamista cuanta de «su plata» nunca salio.
    sinEfecto: 0, sinEfectoCantidad: 0,
    /* ⚠ SU DELTA, NO SU `monto`: `sinEfecto` suma importes y no dice dirección,
       y lo que descuadra la banda es cuánto movieron el saldo. Ver
       `clasificarSinEfecto`. */
    perdonado: 0, perdonDeshecho: 0, correcciones: 0,
    /* Préstamos que ya estaban en la calle y se pasaron hoy al sistema: su
       desembolso (−) y su abono previo (+). Mueven el saldo, no la caja. */
    migraciones: 0, migracionesCantidad: 0,
    /* Préstamos que nacieron y se borraron hoy: su par de asientos se anula
       (suele dar cero; si no, lo que quede se enseña con su nombre). */
    anulados: 0, anuladosCantidad: 0,
    // Lo que no encaja en ninguno NO se pinta, para que la banda siga roja.
    sospechosos: 0, sospechososCantidad: 0,
    /* ── ⚠ CUÁNTO MOVIERON LOS ASIENTOS QUE ESTÁN AQUÍ ────────────────────
       Cada asiento guarda su propia foto del saldo, así que su delta —
       `saldoNuevo − saldoAnterior`— dice cuánto movió ÉL. Sumados, dicen
       cuánto movió este conjunto.
    
       No es lo mismo que `cierre − apertura`, y esa confusión costaba caro:
       las fotos son del saldo de TODO EL NEGOCIO, así que al mirar la caja de
       un cobrador —donde los asientos vienen filtrados por sus rutas— la
       primera y la última foto llevan dentro lo que movieron las otras nueve
       rutas ese día.
    
       Medido en la base de PRESTA MIL: las 10 rutas comparten el mismo rango
       de saldo (8,4M–15,7M) mientras el capital real de la RUTA #3 es
       $721.000. Por eso `cierre − apertura` de una sola ruta no significa
       nada, y `Σ deltas` sí. */
    saltoAsientos: 0,
    cantidad: vivos.length,
  }

  for (const m of orden) {
    const monto = redondo(m.monto)
    if (!afectaCaja(m)) {
      r.sinEfecto += monto; r.sinEfectoCantidad += 1
      const delta = redondo((m.saldoNuevo ?? 0) - (m.saldoAnterior ?? 0))
      if (delta) clasificarSinEfecto(r, m, delta)
      /* El `continue` se queda: NO entran en `saltoAsientos` ni en el neto, así
         que `sinExplicar` sigue siendo bit a bit la alarma que ya está tarada. */
      continue
    }
    /* Lo que ESTE asiento movió, según su propia foto.
    
       ⚠ VA DESPUÉS DEL FILTRO. Lo puse antes razonando que «un asiento sin
       efecto que aun así mueva el saldo es el descuadre que hay que cazar», y
       es falso para el caso más común: un DESCUENTO baja el capital de verdad
       —se le perdona deuda al cliente— pero no es plata que se mueva, y por eso
       `afectaCaja` lo deja fuera del neto. Contando su delta aquí y no allí, la
       resta no podía dar cero nunca.
    
       Medido con los datos de hoy de PRESTA MIL: tres cobradores con la alarma
       encendida y las tres cifras eran sus descuentos al peso — DIEGO $40.000,
       CAMILO $16.200 + $14.000 + $15.000 + $1.800 = $47.000. */
    r.saltoAsientos += redondo((m.saldoNuevo ?? 0) - (m.saldoAnterior ?? 0))

    /* La migración, en su línea y DESPUÉS de `saltoAsientos`: movió el saldo de
       verdad, así que entra en el neto y la alarma sigue dando cero. Lo que no
       hace es contar como cobrado ni como prestado del día. */
    if (anuladosHoy.has(m)) {
      const signo = m.tipo === 'desembolso' ? -1 : m.tipo === 'recaudo' ? 1 : (esIngreso(m) ? 1 : -1)
      r.anulados += signo * monto
      r.anuladosCantidad += 1
      continue
    }

    if (esAsientoDeMigracion(m, migrados) || reversoDeAbono.has(m)
      || (m.referenciaId && refsMigradasHoy.has(m.referenciaId) && (esReversoDeEdicion(m) || esDesembolsoActualizado(m)))) {
      const signo = m.tipo === 'desembolso' ? -1 : m.tipo === 'recaudo' ? 1 : (esIngreso(m) ? 1 : -1)
      r.migraciones += signo * monto
      r.migracionesCantidad += 1
      continue
    }

    switch (m.tipo) {
      case 'recaudo':
        r.recaudo += monto
        if (m.metodoPago === 'transferencia') r.recaudoDigital += monto
        else r.recaudoEfectivo += monto
        break
      case 'desembolso':
        if (m.referenciaId && soloCorregidos.has(m.referenciaId) && esDesembolsoActualizado(m)) { r.ajustes -= monto; break }
        r.desembolsos += monto
        r.segurosDescontados += seguroDelAsiento(m.descripcion)
        break
      case 'gasto': r.gastos += monto; break
      case 'inyeccion':
      case 'capital_inicial': r.inyecciones += monto; break
      case 'retiro': r.retiros += monto; break
      default:
        // Anular un gasto RESTA de los gastos del día, no suma a los ajustes.
        if (esReversoDeGasto(m)) { r.gastos -= monto; break }
        // Deshacer un retiro o una inyección hecha a mano: sale de SU línea.
        if (m.referenciaTipo === 'caja_ajuste_reverso') {
          const original = tipoDe.get(m.referenciaId)
          if (original === 'retiro') { r.retiros -= monto; break }
          if (original === 'inyeccion' || original === 'capital_inicial') { r.inyecciones -= monto; break }
        }
        /* Y anular un cobro RESTA del recaudo, por lo mismo. Se resta con signo
           —no `-= monto` a secas— porque la dirección es lo que dice si deshace
           una entrada o una salida, y adivinarla es de donde salen estos fallos.

           ⚠ El cubo (efectivo o digital) sale del `metodoPago` del propio
           reverso, que desde hoy lo copia del pago que anula. Sin eso, anular un
           cobro por Nequi se lo restaba al efectivo y dejaba al cobrador con un
           faltante de caja que no existía. */
        if (esReversoDePago(m)) {
          const signo = esIngreso(m) ? 1 : -1
          r.recaudo += signo * monto
          if (m.metodoPago === 'transferencia') r.recaudoDigital += signo * monto
          else r.recaudoEfectivo += signo * monto
          break
        }
        /* Y CORREGIR UN PRÉSTAMO RESTA DE LO PRESTADO, que era el tercer caso
           de la misma familia y el único que faltaba.
           ⚠ Lo reportó Crediya el 24 ago 2026 con la pantalla delante: «hice
           una corrección en un crédito y ahora la caja no me cuadra». Había
           bajado un préstamo de $500.000 a $350.000, y su caja decía

               Lo que prestaste   − $6.782.700      ← con los DOS importes
               Correcciones       + $500.000
               ⚠ Hoy la cuenta no cierra: $500.000 de préstamos que no cuadran

           Los $6.782.700 llevaban dentro el desembolso viejo Y el nuevo. El
           saldo salía bien —la corrección lo devolvía dos renglones más
           abajo— pero le decía que había prestado medio millón de más, y la
           alarma acusaba un descuadre que no existe: el libro contra las
           operaciones difería justo en esos $500.000.

           Al restarlo de `desembolsos` la cifra pasa a ser la de verdad
           ($6.282.700), `ajustes` queda en cero y el saldo NO SE MUEVE ni un
           peso: es la misma resta por el camino correcto. */
        /* ⚠ SOLO SI EL DESEMBOLSO QUE CORRIGE SALIÓ EN ESTA MISMA LISTA, y
           es la misma salvedad que ya lleva `afectaElFajo` unas líneas más
           arriba. Si la corrección llega días después, restarla aquí deja el
           día en negativo: medido, un caso de julio pasaba de $1.000.000 a
           −$999.000.000 —el préstamo de mil millones tecleado con un cero de
           más y corregido al día siguiente—. Aquella plata salió en su día;
           lo de hoy es capital que VUELVE, y eso es una corrección. */
        if (ES_REVERSO_DE_EDICION.test(m.descripcion || '')) {
          const k = `${m.referenciaId}|${monto}`
          const quedan = desembolsosDeHoy.get(k) || 0
          if (quedan > 0) {
            desembolsosDeHoy.set(k, quedan - 1); r.desembolsos -= monto
            const seguros = seguroDeHoy.get(k) || []
            r.segurosDescontados -= seguros.shift() || 0
            break
          }
          r.ajustes += esIngreso(m) ? monto : -monto
          break
        }
        r.ajustes += esIngreso(m) ? monto : -monto
    }
  }
  return r
}

/**
 * Compone la conciliacion. Es una funcion PURA: recibe cifras ya leidas y no
 * toca la base. Asi se puede probar sin servidor y, sobre todo, se puede
 * comprobar la identidad sin depender de que Prisma devuelva algo.
 *
 * @param alcance     uno de ALCANCE. Obligatorio y explicito.
 * @param libro       salida de `resumirLibro`
 * @param operaciones { pagos, pagosEfectivo, pagosDigital, gastos, desembolsos }
 * @param fisico      { contado } o null si nadie ha contado todavia
 * @param esperado    { esperado, atrasado } de lib/dinero/esperado.js
 */
export function conciliar({ alcance, libro, operaciones, fisico = null, esperado = null }) {
  if (!ALCANCES_DE_CAJA.includes(alcance)) {
    throw new Error(`Alcance desconocido: ${alcance}`)
  }

  // ── Las cuatro diferencias, tres con nombre y una que debe ser cero ──
  const difRecaudo = redondo(libro.recaudo - operaciones.pagos)
  const difGastos = redondo(libro.gastos - operaciones.gastos)
  const difDesembolsos = redondo(libro.desembolsos - operaciones.desembolsos)

  // ── `sinExplicar`: EL LIBRO CONTRA SI MISMO ──────────────────────────────
  //
  // ⚠ La primera version que escribi era «lo que sobra tras descontar las tres
  // diferencias con nombre». Sustituyendo sale que es CERO POR ALGEBRA: el
  // mismo pecado que la linea «Ajustes» que vengo a quitar. Un residuo que no
  // puede ser distinto de cero no comprueba nada.
  //
  // La comprobacion de verdad enfrenta dos cosas que el libro guarda POR
  // SEPARADO y que tienen que coincidir:
  //
  //   · la suma de los `monto` de cada asiento, uno a uno
  //   · el `saldoAnterior` del primero y el `saldoNuevo` del ultimo
  //
  // Si divergen, algo reescribio la historia —`recalcularSaldosCapital` lo hace
  // con cada movimiento retroactivo—, o se infirio mal la direccion de un
  // ajuste, o se colo un asiento fuera de orden. Cualquiera de las tres es un
  // descuadre real, y ninguna se puede tapar sumandola.
  const netoLibro = redondo(
    libro.recaudo + libro.inyecciones - libro.desembolsos - libro.gastos - libro.retiros + libro.ajustes
      + (libro.migraciones || 0) + (libro.anulados || 0),
  )
  /* ── ⚠ CONTRA EL SALTO DE LOS ASIENTOS, NO CONTRA `cierre − apertura` ─────
   *
   * Decía `libro.apertura + netoLibro - libro.cierre`, y eso solo vale cuando
   * los asientos son TODOS los del día. En la caja de un cobrador vienen
   * filtrados por sus rutas, así que entre el primero y el último hay huecos —
   * los movimientos de las otras rutas—, y esa resta le achacaba a él lo que
   * movieron los demás.
   *
   * Medido con este mismo código sobre 21 días de PRESTA MIL: 110 de 125 cajas
   * de cobrador-día decían «no cuadra» con las tres diferencias con nombre en
   * CERO. La peor, MAURICIO #3 el 18 de julio: recaudo, gastos y desembolsos
   * cuadraban al peso y el aviso confesaba $6.877.000 «sin explicación».
   * El mismo día, la vista de TODO el negocio daba cero.
   *
   * Una alarma que suena 110 de 125 días deja de leerse, y el día que el
   * descuadre sea de verdad nadie va a mirarla. Eso es lo que se arregla.
   *
   * La comprobación sigue siendo la misma y sigue siendo real —la suma de los
   * `monto` contra lo que las fotos de saldo dicen que se movió— pero ahora
   * solo sobre los asientos que están delante. Sigue cazando las tres causas
   * que la motivaron: historia reescrita, dirección de ajuste mal inferida y
   * asientos fuera de orden. */
  const sinExplicar = redondo(netoLibro - (libro.saltoAsientos ?? 0))

  // ── La cadena de brechas ──
  const brechas = {}
  if (esperado) {
    // Es del CLIENTE: el calendario pedia y no entro.
    brechas.incumplimiento = redondo(esperado.esperado - operaciones.pagos)
  }
  // Es del SOFTWARE: se registro un pago y el libro no lo asento (o al reves).
  brechas.desfaseRegistro = redondo(operaciones.pagos - libro.recaudo)
  if (fisico && fisico.contado != null) {
    // Es del COBRADOR: efectivo contra efectivo. Nequi no va en el fajo.
    brechas.faltanteCaja = redondo(fisico.contado - libro.recaudoEfectivo)
  }

  return {
    alcance,
    libro,
    operaciones: {
      pagos: redondo(operaciones.pagos),
      pagosEfectivo: redondo(operaciones.pagosEfectivo),
      pagosDigital: redondo(operaciones.pagosDigital),
      gastos: redondo(operaciones.gastos),
      desembolsos: redondo(operaciones.desembolsos),
    },
    fisico: fisico ? { contado: fisico.contado == null ? null : redondo(fisico.contado) } : null,
    esperado: esperado ? { esperado: redondo(esperado.esperado), atrasado: redondo(esperado.atrasado) } : null,
    diferencias: { recaudo: difRecaudo, gastos: difGastos, desembolsos: difDesembolsos, sinExplicar },
    brechas,
    // Lo unico que la pantalla puede pintar como «saldo». Sale del libro y de
    // nada mas: NO se le suma ningun residuo para hacerlo cuadrar.
    saldo: libro.cierre,
    cuadra: difRecaudo === 0 && difGastos === 0 && difDesembolsos === 0 && sinExplicar === 0,
  }
}

/**
 * Suma una lista de lineas con signo.
 *
 * ⚠ EL `signo: 0` SE SUMA IGUAL.
 *
 * Es la linea de apertura: se pinta SIN signo —«con lo que amaneciste» no es un
 * ingreso del dia— pero por supuesto entra en la cuenta. Multiplicarla por su
 * signo la borra.
 *
 * Me mordio TRES VECES en la misma tanda, y las tres en pantalla: «726.000 +
 * 161.000 = 161.000». Por eso esto vive aqui y no suelto en una ruta de API,
 * donde ninguna prueba lo alcanza.
 */
export function sumarLineas(lineas = []) {
  return Math.round(lineas.reduce((a, l) => a + (l.signo === 0 ? l.monto : l.signo * l.monto), 0))
}

/**
 * La cuenta de un dia: las lineas que existen, en orden, y su suma.
 *
 * Solo aparecen las lineas que tienen algo —salvo la apertura, que sale aunque
 * sea cero porque es el punto de partida y sin ella la cuenta no se entiende—.
 */
export function cuentaDelDia({ apertura = 0, entradas = [], salidas = [] }) {
  const lineas = [
    { id: 'apertura', rotulo: 'Con lo que salió', monto: redondo(apertura), signo: 0 },
    ...entradas.filter((l) => l.monto).map((l) => ({ ...l, monto: redondo(l.monto), signo: 1 })),
    ...salidas.filter((l) => l.monto).map((l) => ({ ...l, monto: redondo(l.monto), signo: -1 })),
  ]
  // ── LOS DOS SUBTOTALES ────────────────────────────────────────────────────
  //
  // Sin ellos hay que sumar de cabeza. El dueño lo dijo con la calculadora en
  // la mano: «estos dos números me toca a mí ponerme a sumarlos con la
  // calculadora y después compararlos con lo que ha prestado».
  //
  // Y dicto la cuenta que espera, que da EXACTA con nuestras cifras:
  //   352.000 + 428.000 − 40.000 − 485.215 = 254.785
  //
  // `entro` incluye la apertura: es plata con la que cuenta, aunque no sea un
  // ingreso del día. Así los dos subtotales se restan entre sí y dan el
  // resultado, sin líneas sueltas que haya que encajar mentalmente.
  const entro = redondo(
    apertura + entradas.filter((l) => l.monto).reduce((a, l) => a + l.monto, 0)
  )
  const salio = redondo(salidas.filter((l) => l.monto).reduce((a, l) => a + l.monto, 0))
  return { lineas, suma: sumarLineas(lineas), entro, salio }
}

/**
 * Las lineas de la banda, ya listas para pintar, con su signo y su nombre.
 *
 * A diferencia de la banda vieja, esta NO incluye ninguna linea calculada como
 * «lo que falta para cuadrar». Si la suma no da el saldo, la pantalla enseña la
 * discrepancia en vez de esconderla.
 */
export function lineasDeLaBanda(c) {
  const l = [
    { id: 'apertura', rotulo: 'Con lo que amaneciste', monto: c.libro.apertura, signo: 0 },
    { id: 'recaudo', rotulo: 'Lo que entró', monto: c.libro.recaudo, signo: 1 },
  ]
  if (c.libro.inyecciones) l.push({ id: 'inyecciones', rotulo: 'Plata que metiste', monto: c.libro.inyecciones, signo: 1 })
  l.push({ id: 'desembolsos', rotulo: 'Lo que prestaste', monto: c.libro.desembolsos, signo: -1,
    // Ya restado: solo dice por qué es menos que los préstamos (lib/dinero/seguro.js).
    ...(c.libro.segurosDescontados > 0 ? { seguroDescontado: c.libro.segurosDescontados } : {}) })
  l.push({ id: 'gastos', rotulo: 'Gastos', monto: c.libro.gastos, signo: -1 })
  if (c.libro.retiros) l.push({ id: 'retiros', rotulo: 'Plata que sacaste', monto: c.libro.retiros, signo: -1 })
  if (c.libro.ajustes) l.push({ id: 'ajustes', rotulo: 'Correcciones', monto: Math.abs(c.libro.ajustes), signo: c.libro.ajustes >= 0 ? 1 : -1 })
  /* Los que movieron el saldo sin ser plata. Condicionales como los de arriba:
     el día en blanco no gana ni un renglón. Ver `clasificarSinEfecto`. */
  if (c.libro.perdonado) l.push({ id: 'perdonado', rotulo: 'Deuda que le perdonaste', monto: Math.abs(c.libro.perdonado), signo: -1 })
  if (c.libro.perdonDeshecho) l.push({ id: 'perdonDeshecho', rotulo: 'Perdón que se deshizo', monto: Math.abs(c.libro.perdonDeshecho), signo: 1 })
  if (c.libro.correcciones) l.push({ id: 'correcciones', rotulo: 'Corrección de capital', monto: Math.abs(c.libro.correcciones), signo: c.libro.correcciones >= 0 ? 1 : -1 })
  // Con su nombre: mueve el saldo y no es plata del día (ver `resumirLibro`).
  if (c.libro.migraciones) l.push({ id: 'migraciones', rotulo: 'Préstamos que ya estaban en la calle', monto: Math.abs(c.libro.migraciones), signo: c.libro.migraciones >= 0 ? 1 : -1 })
  if (c.libro.anulados) l.push({ id: 'anulados', rotulo: 'Préstamos borrados el mismo día', monto: Math.abs(c.libro.anulados), signo: c.libro.anulados >= 0 ? 1 : -1 })

  // La apertura entra como semilla, no como sumando con signo: en la banda se
  // lee como punto de partida, no como un ingreso del dia.
  const suma = Math.round(l.reduce((a, x) => a + x.signo * x.monto, c.libro.apertura))
  return { lineas: l, suma, saldo: c.saldo, cuadra: suma === c.saldo }
}
