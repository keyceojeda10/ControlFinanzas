// lib/dinero/plata-de-hoy-filas.js — LAS FILAS DE «¿CUÁNTA PLATA TIENES?».
// Puro: lo cargan el Inicio, las cargas y la hoja del préstamo nuevo, en el
// navegador. Nada de Prisma aquí. Plan 2026-12-04-capital-correcto.
import { esSinCuentaConocida } from '@/lib/dinero/sin-repartir'

/* Quien contestaba solo el efectivo y tenía $200.000 en Nequi quedaba con
 * «Capital sin repartir −$200.000» (espejo, 4 dic). Las cuentas con plata
 * salen YA ESCRITAS con su saldo: si está bien no toca nada, si no, lo cambia.
 * Lo que se ve es lo que se guarda; una casilla vacía vale 0. Carlos, 4 dic:
 * «no queremos sumarle más complejidad» — nada de «déjala en blanco». */
const conPlata = (c) => c && !esSinCuentaConocida(c) && c.key !== 'efectivo' && Math.round(Number(c.neto) || 0) > 0

/** Filas con que arranca la pregunta: el efectivo vacío y cada cuenta con plata
 *  escrita con su saldo. Pura. */
export function filasConSaldo(saldos = []) {
  return [
    { cuenta: 'efectivo', monto: '' },
    ...(saldos ?? []).filter(conPlata).map((c) => ({ cuenta: c.key, monto: String(Math.round(Number(c.neto))) })),
  ]
}

/** Lo que dice: cada casilla con lo que muestra (vacía = 0). null si falta el
 *  efectivo, que es lo único que siempre hay que escribir. Pura. */
export function loQueDice(filas = []) {
  const vacia = (f) => String(f?.monto ?? '').trim() === ''
  const efectivo = (filas ?? []).find((f) => f.cuenta === 'efectivo')
  if (!efectivo || vacia(efectivo)) return null
  return (filas ?? []).map((f) => ({ cuenta: f.cuenta, monto: vacia(f) ? 0 : Number(f.monto) }))
}
