/* ══ «¿CUÁNTA PLATA TIENES HOY PARA PRESTAR?» ══════════════════════════════════
 *
 * Decisión de Carlos, 18 oct 2026 (DETALLES-CARTERA #2, opción A).
 *
 * Un préstamo que se pasa del cuaderno SÍ mueve el capital: lo prestado sale y
 * lo abonado entra (cf-v1168). Una cuenta recién creada que pasa su cartera
 * queda en «En caja −$514.000» hasta que dice con cuánta plata trabaja. Y si
 * entonces anota su efectivo como «capital inicial», la caja se queda corta en
 * lo que tiene en la calle: anotar $2.000.000 dejaba la caja en $1.486.000.
 *
 * La pregunta es otra: cuánta plata tiene HOY para prestar, en efectivo y en el
 * banco. Se asienta lo que falta para que la caja diga exactamente eso, con su
 * nombre: «la plata para prestar del 18 oct ($2.000.000), más lo que ya estaba
 * en la calle ($514.000)». Las cuentas no cambian de modelo: nada que revisar
 * en borrar, editar, cancelar o renovar.
 *
 * Se pregunta mientras la caja esté en negativo y el negocio nunca haya dicho
 * con cuánta plata trabaja (ni capital inicial ni una entrada de plata). Si ya
 * lo dijo, un negativo es otra cosa —prestó más de lo que anotó— y se queda
 * como está.
 */
import { registrarMovimientoCapital, getSaldosPorCuenta, columnasDeCuenta } from '@/lib/capital'
import { esSinCuentaConocida, SIN_REPARTIR, NOMBRE_SIN_REPARTIR } from '@/lib/dinero/sin-repartir'
import { getLocalDateStr } from '@/lib/i18n'
import { esAsientoDeMigracion, prestamosMigrados } from '@/lib/dinero/abono-previo'

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** «4 dic», a mano y en la hora del país: el formato corto del navegador mete
 *  «de» según la versión (memoria `bug_icu_de_en_fecha_corta`). */
export function fechaCorta(country) {
  const [, m, d] = getLocalDateStr(country).split('-')
  return `${Number(d)} ${MESES_CORTOS[Number(m) - 1]}`
}

export const REF_PLATA_DE_HOY = 'plata_de_hoy'

/** ¿Hay que preguntarle? Pura. */
export function faltaLaPlataDeHoy({ saldo, yaLaDijo }) {
  return Number(saldo) < 0 && !yaLaDijo
}

/** Si el negocio ya dijo alguna vez con cuánta plata trabaja. */
export async function yaDijoSuPlata(db, organizationId) {
  const n = await db.movimientoCapital.count({
    where: { organizationId, tipo: { in: ['capital_inicial', 'inyeccion'] } },
  })
  return n > 0
}

/** ¿Ya entregó algún préstamo nuevo? Lo del cuaderno (carga masiva, abono
 *  previo, préstamo corregido) y la reserva de una ruta no cuentan. La hoja
 *  «¿cuánta plata tenías?» es solo para el primero: a un negocio que lleva
 *  meses prestando sin haber anotado capital no se le rehace la caja de
 *  golpe (revisión final, 4 dic 2026: 148 negocios así). */
export async function yaPrestoNuevo(db, organizationId) {
  const movs = await db.movimientoCapital.findMany({
    where: { organizationId, tipo: 'desembolso' },
    select: { tipo: true, descripcion: true, ajusteArranqueRuta: true, referenciaTipo: true, referenciaId: true },
  })
  const candidatos = movs.filter((m) => !m.ajusteArranqueRuta)
  if (!candidatos.length) return false
  const migrados = await prestamosMigrados(db, candidatos.filter((m) => m.referenciaTipo === 'prestamo').map((m) => m.referenciaId))
  return candidatos.some((m) => !esAsientoDeMigracion(m, migrados))
}

const pesos = (n) => `$${Math.round(Math.abs(n)).toLocaleString('es-CO')}`

/**
 * Deja la caja en `monto`. Dentro de una transacción, después de `asegurarCapital`.
 * @returns {Promise<{ antes: number, despues: number, asentado: number }>}
 */
export async function anotarPlataDeHoy(tx, { organizationId, monto, usuarioId, fecha }) {
  const objetivo = Math.round(Number(monto))
  if (!Number.isFinite(objetivo) || objetivo < 0) throw new Error('MONTO_INVALIDO')
  const filas = await tx.$queryRaw`SELECT id, saldo FROM Capital WHERE organizationId = ${organizationId} FOR UPDATE`
  const antes = Math.round(Number(filas?.[0]?.saldo ?? 0))
  const diferencia = objetivo - antes
  if (diferencia === 0) return { antes, despues: antes, asentado: 0 }
  const enLaCalle = antes < 0 ? ` más lo que ya estaba en la calle (${pesos(antes)})` : ''
  await registrarMovimientoCapital(tx, {
    organizationId,
    tipo: diferencia > 0 ? 'capital_inicial' : 'ajuste',
    ...(diferencia < 0 ? { direccion: 'egreso' } : {}),
    monto: Math.abs(diferencia),
    descripcion: diferencia > 0
      ? `Capital inicial: la plata para prestar del ${fecha} (${pesos(objetivo)})${enLaCalle}`
      : `Capital inicial: la plata para prestar del ${fecha} es ${pesos(objetivo)}`,
    referenciaTipo: REF_PLATA_DE_HOY,
    creadoPorId: usuarioId,
  })
  return { antes, despues: objetivo, asentado: diferencia }
}

/* ══ LA PLATA DE HOY, CUENTA POR CUENTA (4 dic 2026) ═══════════════════════════
 *
 * «Al momento de registrar el capital inicial hay varias cuentas, de Nequi,
 * efectivo… ni siquiera estamos metiendo ese dinero en alguna cuenta» — Carlos.
 * Los 98 capitales del 1 nov en adelante quedaron en «Capital sin repartir», y
 * al prestar por Nequi la app decía que faltaba plata en Nequi.
 *
 * La persona dice cuánto tiene en cada cuenta. Cada una queda en lo dicho y el
 * capital entero en la suma: lo que no cuadra (lo que ya estaba en la calle, o
 * una cuenta que no nombró) va a «Capital sin repartir», nunca a una cuenta
 * que no nombró. Ver plan `2026-12-04-capital-correcto`. */

/** Ingreso u egreso que deja cada cuenta dicha en su monto. Pura.
 *  @returns {{ cuenta: string, diferencia: number }[]} solo las que cambian */
export function repartoDeLaPlata({ antes, cuentas = [], dice = [] }) {
  const filas = []
  let total = 0
  let movidas = 0
  for (const d of dice) {
    const monto = Math.round(Number(d.monto))
    total += monto
    const fila = (cuentas ?? []).find((c) => c.key === d.cuenta && !esSinCuentaConocida(c))
    const diferencia = monto - Math.round(Number(fila?.neto) || 0)
    movidas += diferencia
    if (diferencia !== 0) filas.push({ cuenta: d.cuenta, diferencia })
  }
  const resto = total - Math.round(Number(antes) || 0) - movidas
  if (resto !== 0) filas.push({ cuenta: SIN_REPARTIR, diferencia: resto })
  return filas
}

/** ¿Hay que volver a preguntar después de pasar un cuaderno? Pura. */
export function faltaTrasCarga({ netoDeLaCarga, contestoDespues }) {
  return Number(netoDeLaCarga) < 0 && !contestoDespues
}

export { filasConSaldo, loQueDiceConLoQueHay } from '@/lib/dinero/plata-de-hoy-filas'

/**
 * Deja cada cuenta en lo que la persona dice tener y el capital en la suma.
 * Dentro de una transacción, después de `asegurarCapital`.
 * @param {{ organizationId: string, dice: {cuenta: string, monto: number}[], usuarioId: string, fecha: string }} p
 * @returns {Promise<{ antes: number, despues: number, asentado: number }>}
 */
export async function anotarPlataDeHoyPorCuenta(tx, { organizationId, dice, usuarioId, fecha }) {
  const lista = (dice ?? []).map((d) => ({ cuenta: String(d?.cuenta ?? ''), monto: Number(d?.monto) }))
  if (!lista.length || lista.some((d) => !d.cuenta || !Number.isFinite(d.monto) || d.monto < 0)) throw new Error('MONTO_INVALIDO')
  const filasCap = await tx.$queryRaw`SELECT id, saldo FROM Capital WHERE organizationId = ${organizationId} FOR UPDATE`
  const antes = Math.round(Number(filasCap?.[0]?.saldo ?? 0))
  const cuentas = await getSaldosPorCuenta(tx, organizationId)
  const reparto = repartoDeLaPlata({ antes, cuentas, dice: lista })
  const despues = Math.round(lista.reduce((a, d) => a + d.monto, 0))
  const nombreDe = (cuenta) => cuenta === SIN_REPARTIR ? NOMBRE_SIN_REPARTIR
    : cuentas.find((c) => c.key === cuenta)?.nombre ?? (cuenta === 'efectivo' ? 'Efectivo' : 'tu cuenta')
  // Primero lo que entra: un egreso con la caja en negativo no espera a nadie.
  const ordenado = [...reparto].sort((a, b) => (b.diferencia > 0) - (a.diferencia > 0))
  for (const { cuenta, diferencia } of ordenado) {
    await registrarMovimientoCapital(tx, {
      organizationId,
      tipo: diferencia > 0 ? 'capital_inicial' : 'ajuste',
      ...(diferencia < 0 ? { direccion: 'egreso' } : {}),
      monto: Math.abs(diferencia),
      descripcion: `Capital inicial: la plata para prestar del ${fecha} (${pesos(despues)}) · ${nombreDe(cuenta)}`,
      referenciaTipo: REF_PLATA_DE_HOY,
      creadoPorId: usuarioId,
      ...columnasDeCuenta(cuenta),
    })
  }
  return { antes, despues, asentado: despues - antes }
}

/** ¿Cada cuenta dicha es el efectivo o una cuenta activa de este negocio? */
export async function cuentasDeLaPlataSonDelNegocio(db, organizationId, cuentas = []) {
  if (!Array.isArray(cuentas) || !cuentas.length) return false
  const ids = [...new Set(cuentas.map((c) => String(c?.cuenta ?? '')).filter((c) => c !== 'efectivo'))]
  if (ids.some((id) => !id)) return false
  if (!ids.length) return true
  const deEste = await db.metodoPago.count({ where: { organizationId, id: { in: ids }, activo: true } })
  return deEste === ids.length
}
