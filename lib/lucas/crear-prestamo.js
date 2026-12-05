/* ══ CREAR UN PRÉSTAMO DESDE LUCAS ════════════════════════════════════════════
 *
 * Lucas mandaba 6 campos de los ~30 que acepta `/api/prestamos`; sin
 * `modoInteres` el servidor pone «fijo». El 31 % de los préstamos reales no lo
 * son (conteo del 4 dic 2026). Aquí se arma EL MISMO cuerpo que el formulario
 * de préstamo nuevo (`cuerpoDelPrestamo()` en app/(dashboard)/prestamos/nuevo/
 * page.jsx), con sus mismas condiciones campo por campo, y una tarjeta que lo
 * dice en las palabras del selector (`lib/dinero/modos.js`).
 *
 * El préstamo del cuaderno NO es otra herramienta: es este, con fecha pasada y
 * lo ya abonado (una sola vía para crear préstamos). Las cifras de la tarjeta
 * NO se calculan aquí: las da el servidor con `soloCalcular` (el ensayo).
 * Plan 2026-12-04-lucas-super-empleado, Task 7. */
import { MODOS_EN_ORDEN, etiquetaModo, sufijoTasa } from '@/lib/dinero/modos'

const FRECUENCIAS = ['diario', 'semanal', 'quincenal', 'mensual']
export const MAX_DIAS_ATRAS = 730
const DIA = 864e5

/** La fecha de inicio: no futura, no más de dos años atrás. Sin fecha = hoy. */
export function fechaDelPrestamo(fecha, hoy) {
  if (fecha == null || fecha === '') return { ok: true, fecha: hoy }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha))) return { ok: false, error: 'La fecha de inicio tiene que ser AAAA-MM-DD.' }
  const dias = (Date.parse(`${hoy}T00:00:00Z`) - Date.parse(`${fecha}T00:00:00Z`)) / DIA
  if (Number.isNaN(dias)) return { ok: false, error: 'La fecha de inicio no es válida.' }
  if (dias < 0) return { ok: false, error: 'La fecha de inicio no puede ser futura.' }
  if (dias > MAX_DIAS_ATRAS) return { ok: false, error: 'La fecha de inicio es de hace más de dos años: revísala.' }
  return { ok: true, fecha }
}

/** ¿El préstamo ya venía de antes? (fecha pasada o algo ya abonado) */
export function esDelCuaderno(input = {}, hoy) {
  return Number(input.yaAbonado) > 0 || (!!input.fechaInicio && input.fechaInicio < hoy)
}

const num = (v) => (v === '' || v == null ? NaN : Number(v))

/** El cuerpo para POST /api/prestamos, con las mismas reglas que el formulario. */
export function cuerpoDePrestamo(input = {}, hoy) {
  const modo = input.modoInteres || 'fijo'
  if (!MODOS_EN_ORDEN.includes(modo)) throw new Error(`El modo de interés «${modo}» no existe.`)
  const frecuencia = input.frecuencia || 'diario'
  if (!FRECUENCIAS.includes(frecuencia)) throw new Error(`La frecuencia «${frecuencia}» no existe.`)
  const f = fechaDelPrestamo(input.fechaInicio, hoy)
  if (!f.ok) throw new Error(f.error)
  const abierto = modo === 'solo_interes' && input.sinPlazo === true
  const delCuaderno = esDelCuaderno({ ...input, fechaInicio: f.fecha }, hoy)
  const abonado = num(input.yaAbonado)

  const c = {
    clienteId: input.clienteId,
    montoPrestado: Number(input.montoPrestado),
    tasaInteres: Number(input.tasaInteres ?? 0),
    ...(!abierto && { diasPlazo: Number(input.diasPlazo) }),
    fechaInicio: f.fecha,
    frecuencia,
    modoInteres: modo,
    idempotente: true,
  }
  const semana = num(input.diaCobroSemana)
  const mes = num(input.diaCobroMes)
  const mes2 = num(input.diaCobroMes2)
  if ((frecuencia === 'semanal' || frecuencia === 'quincenal') && Number.isInteger(semana)) c.diaCobroSemana = semana
  if ((frecuencia === 'mensual' || frecuencia === 'quincenal') && Number.isInteger(mes) && !c.diaCobroSemana) c.diaCobroMes = mes
  if (frecuencia === 'quincenal' && c.diaCobroMes != null && Number.isInteger(mes2)) c.diaCobroMes2 = mes2
  if ((modo === 'manual' || modo === 'saldo') && num(input.cuotaManual) > 0) c.cuotaManual = Number(input.cuotaManual)
  if (modo === 'solo_interes' && input.interesAdelantado === true && !abierto) c.interesAdelantado = true
  if (abierto) c.sinPlazo = true
  if (input.seguro && num(input.montoSeguro) > 0) Object.assign(c, { seguro: true, montoSeguro: Number(input.montoSeguro) })
  if (delCuaderno) {
    c.yaEstabaEnLaCalle = true
    if (abonado > 0) c.yaAbonado = abonado
    if (abonado > 0 && abierto && input.tipoAbonoPrevio) c.tipoAbonoPrevio = input.tipoAbonoPrevio
  } else {
    // La plata de hoy sale de una cuenta: efectivo, salvo que nombre otra.
    c.metodoPago = input.metodoPagoId ? 'transferencia' : 'efectivo'
    if (input.metodoPagoId) c.metodoPagoId = input.metodoPagoId
  }
  if (typeof input.nota === 'string' && input.nota.trim()) c.nota = input.nota.trim().slice(0, 300)
  return c
}

const pesos = (n) => `$${Math.round(Number(n) || 0).toLocaleString('es-CO')}`
const CUOTA = { diario: 'diaria', semanal: 'semanal', quincenal: 'quincenal', mensual: 'mensual' }
const COBRO = { diario: 'Diario', semanal: 'Semanal', quincenal: 'Quincenal', mensual: 'Mensual' }
const DIAS = ['Los domingos', 'Los lunes', 'Los martes', 'Los miércoles', 'Los jueves', 'Los viernes', 'Los sábados']
const fechaCorta = (iso) => new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/**
 * La tarjeta de confirmar. Las cifras salen del ensayo del servidor; sin
 * ensayo no se pinta ninguna (mejor sin total que con uno que no es).
 * @returns {{ titulo: string, fields: {label:string,value:string}[], color: string }}
 */
export function tarjetaDePrestamo(input = {}, ensayo = null, hoy) {
  const modo = input.modoInteres || 'fijo'
  const abierto = modo === 'solo_interes' && input.sinPlazo === true
  const delCuaderno = esDelCuaderno(input, hoy)
  const fields = []
  const add = (label, value) => { if (value != null && value !== '') fields.push({ label, value: String(value) }) }

  add('Cliente', input.clienteNombre)
  add('Monto', pesos(input.montoPrestado))
  add('Modo', etiquetaModo(modo))
  const suf = sufijoTasa(modo)
  if (suf) add('Interés', `${Number(input.tasaInteres ?? 0)} % ${suf}`)
  add('Cobro', COBRO[input.frecuencia] ?? input.frecuencia)
  if (Number.isInteger(num(input.diaCobroSemana)) && ['semanal', 'quincenal'].includes(input.frecuencia)) add('Día de cobro', DIAS[num(input.diaCobroSemana)])
  else if (Number.isInteger(num(input.diaCobroMes)) && ['mensual', 'quincenal'].includes(input.frecuencia)) {
    add('Día de cobro', Number.isInteger(num(input.diaCobroMes2)) ? `El ${input.diaCobroMes} y el ${input.diaCobroMes2}` : `El ${input.diaCobroMes} de cada mes`)
  }
  if (abierto) add('Plazo', 'Sin plazo (abierto)')
  else add('Plazo', `${Number(input.diasPlazo)} días${ensayo?.fechaFin ? ` (hasta ${fechaCorta(ensayo.fechaFin)})` : ''}`)
  if (input.fechaInicio && input.fechaInicio !== hoy) add('Desde', fechaCorta(`${input.fechaInicio}T05:00:00Z`))
  if (Number(input.yaAbonado) > 0) add('Ya pagó', pesos(input.yaAbonado))
  if (input.seguro && Number(input.montoSeguro) > 0) add('Seguro', pesos(input.montoSeguro))
  if (input.interesAdelantado && modo === 'solo_interes' && !abierto) add('El interés se cobra', 'Por adelantado')
  if (ensayo) {
    if (abierto) add('Interés de cada cobro', pesos(ensayo.cuotaDiaria))
    else {
      add('Total a pagar', pesos(ensayo.totalAPagar))
      add('Cuota', `${pesos(ensayo.cuotaDiaria)} ${CUOTA[input.frecuencia] ?? ''}`.trim())
    }
  }
  add('Sale de', delCuaderno ? 'No sale plata hoy (ya estaba prestado)' : input.metodoPagoId ? (input.cuentaNombre || 'La cuenta elegida') : 'Efectivo')
  if (input.nota) add('Nota', input.nota)
  return { titulo: delCuaderno ? 'Préstamo del cuaderno' : 'Crear préstamo', fields, color: 'info' }
}

/**
 * El ensayo: la misma ruta que va a crear el préstamo, con `soloCalcular`,
 * valida y calcula sin escribir. Lo que diga se lo cree la tarjeta.
 * @param {object} input lo que pidió el modelo
 * @param {{ hoy: string, llamar: (req:{method,path,body}) => Promise<{status:number, json:any}> }} ctx
 * @returns {Promise<{ok:true, ensayo:object} | {ok:false, error:string}>}
 */
export async function ensayarPrestamo(input, { hoy, llamar }) {
  let cuerpo
  try { cuerpo = cuerpoDePrestamo(input, hoy) } catch (e) { return { ok: false, error: e.message } }
  const { status, json } = await llamar({ method: 'POST', path: '/api/prestamos', body: { ...cuerpo, idempotente: false, soloCalcular: true } })
  if (status >= 400 || !json?.soloCalculo) {
    const error = json?.error || 'El préstamo no pasó la revisión.'
    /* Examen final (Task 11, q08): sin plazo, el modelo preguntaba aunque el negocio
       no mezcla y la receta lo dice. Se le recuerda de dónde sale. */
    const pista = /plazo/i.test(error) ? ' Si es un préstamo nuevo y no lo dijo, usa el plazo de la primera receta de CÓMO PRESTA ESTE NEGOCIO (si el negocio no mezcla); si mezcla, o si viene del cuaderno, pregúntalo.' : ''
    return { ok: false, error: error + pista }
  }
  return { ok: true, ensayo: json }
}

/* ══ EL MODO DE INTERÉS NO SE ADIVINA ═════════════════════════════════════════
 *
 * Carlos, 5 dic 2026: «no podemos intuir que es clásico, no podemos intuir que es
 * de una sola vez todo el préstamo… el usuario tiene que decir, personalizar ese
 * préstamo». «Al 20 % semanal a 8 semanas» dice la tasa, cada cuánto y el plazo,
 * pero no cómo se cobra el interés.
 *
 * ¿Dijo el modo, en sus palabras o tocando un botón de modo («Modo Clásico»,
 * «Como siempre: Clásico, …»)? Se mira en lo que escribió la PERSONA, no en lo
 * que propuso el modelo: si no está, la ruta no deja pasar `crear_prestamo` y
 * Lucas tiene que preguntar con los botones (`ofrecer_opciones` tipo modo). */
/* «de una vez» SOLO cuando va con el interés: «anótale de una vez un abono» es
   «enseguida» (examen k02, 5 dic). */
const DE_UNA_VEZ = /de una vez (al|el|sobre|por todo|todo)\b|inter[ée]s (se cobra )?de una vez|cobr\w* de una vez|modo de una vez/i
const MODO_DICHO = /cl[áa]sic|cuota fija|una sola vez|[úu]nico|globo|s[óo]lo (el |los )?inter[ée]s|sobre (el )?saldo|manual|cuota (se )?(la |le )?pong|pongo (yo )?la cuota|la cuota (se la )?pongo|decrecien|din[áa]mico|abierto|sin plazo|como siempre/i

/** ¿La persona dijo cómo se cobra el interés? */
export function modoDicho(texto = '') {
  return MODO_DICHO.test(String(texto)) || DE_UNA_VEZ.test(String(texto))
}

export const SIN_MODO = 'No dijo el modo de interés (Clásico, De una vez, Globo, Sobre saldo, Manual…). No lo escojas tú: pregúntalo con ofrecer_opciones tipo modo, y luego arma el préstamo con lo que escoja.'

/* ══ ¿DE DÓNDE SALE LA PLATA? ══════════════════════════════════════════════════
 *
 * Carlos, 5 dic 2026 (producción): Lucas creó un préstamo sin preguntar de dónde
 * salía la plata y la dejó en efectivo; había salido por Nequi. Con más de una
 * cuenta en el negocio, la cuenta es un dato de plata que no se adivina: si la
 * persona no la dijo (en sus palabras o con el botón «Sale de …»), se pregunta
 * con los botones de cuenta. Con solo efectivo, no hay nada que preguntar. */
const sinTilde = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const CUENTA_GENERICA = /\befectivo\b|\bcaja\b|en mano|billete|transferencia|consign|sale de /

/** ¿Dijo de dónde sale la plata? `cuentas`: los nombres de las cuentas del negocio. */
export function cuentaDicha(texto = '', cuentas = []) {
  const t = sinTilde(texto)
  if (CUENTA_GENERICA.test(t)) return true
  return cuentas.some((c) => {
    const n = sinTilde(c).trim()
    return n.length >= 3 && new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(t)
  })
}

export const SIN_CUENTA = 'No dijo de dónde sale la plata y el negocio tiene varias cuentas. No la escojas tú: pregúntalo con ofrecer_opciones tipo cuenta, y luego arma el préstamo con la que escoja (su metodoPagoId y cuentaNombre).'

