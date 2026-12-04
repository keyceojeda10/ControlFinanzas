// lib/dinero/plata-de-hoy-filas.js — LAS FILAS DE «¿CUÁNTA PLATA TIENES?».
// Puro: lo cargan el Inicio, las cargas y la hoja del préstamo nuevo, en el
// navegador. Nada de Prisma aquí. Plan 2026-12-04-capital-correcto.
import { esSinCuentaConocida } from '@/lib/dinero/sin-repartir'

/* Quien contestaba solo el efectivo y tenía $200.000 en Nequi quedaba con
 * «Capital sin repartir −$200.000» (espejo, 4 dic). Las cuentas con plata
 * salen ya en la pregunta, y la que deja en blanco se queda con lo que tiene. */
const conPlata = (c) => c && !esSinCuentaConocida(c) && c.key !== 'efectivo' && Math.round(Number(c.neto) || 0) > 0

/** Filas con que arranca la pregunta: el efectivo y las cuentas con plata. Pura. */
export function filasConSaldo(saldos = []) {
  return [{ cuenta: 'efectivo', monto: '' }, ...(saldos ?? []).filter(conPlata).map((c) => ({ cuenta: c.key, monto: '' }))]
}

/** Lo escrito, y cada cuenta en blanco con el saldo que tiene (si es > 0).
 *  null si no escribió nada. Pura. */
export function loQueDiceConLoQueHay(filas = [], saldos = []) {
  const escritas = (filas ?? []).filter((f) => String(f.monto ?? '').trim() !== '')
  if (!escritas.length) return null
  const fuera = (filas ?? []).filter((f) => String(f.monto ?? '').trim() === '').flatMap((f) => {
    const s = (saldos ?? []).find((c) => c.key === f.cuenta && !esSinCuentaConocida(c))
    const neto = Math.round(Number(s?.neto) || 0)
    return neto > 0 ? [{ cuenta: f.cuenta, monto: neto }] : []
  })
  return [...escritas.map((f) => ({ cuenta: f.cuenta, monto: Number(f.monto) })), ...fuera]
}
