/* CÓMO SE NOMBRA UN CRÉDITO ANTE EL CLIENTE (6 oct 2026).
 *
 * Lo que el deudor reconoce es cuánto le prestaron y cuándo: «Crédito de
 * $500.000 del 7 sep». Si tiene más de uno, va también el número que ve el
 * prestamista en la app (lib/prestamos/numero.js): «Crédito #2 · $500.000 del
 * 7 sep». La usan TODAS las plantillas de WhatsApp y el comprobante. */
import { formatMoney } from '@/lib/i18n'
import { esFinanciacion } from '@/lib/financiar'

const fechaCorta = (d) => {
  const f = d ? new Date(d) : null
  if (!f || Number.isNaN(f.getTime())) return null
  // El «de» que mete el ICU nuevo («7 de sept») se quita: ver bug_icu_de_en_fecha_corta.
  return f.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' }).replace('.', '').replace(' de ', ' ')
}

/** @returns {string|null} «Crédito #2 · $500.000 del 7 sep», o null sin préstamo. */
export function referenciaDelCredito(prestamo, pais) {
  if (!prestamo || !(Number(prestamo.montoPrestado) > 0)) return null
  /* ⚠ UN SALDO FINANCIADO SE NOMBRA POR SU CARTULINA (PRESTA MIL, 9 dic 2026):
     «le financié esos $48.000, le cobro $12.000 de intereses, queda la
     cartulina en $60.000… y el comprobante me sigue apareciendo $48.000».
     Ahí no salió plata: `montoPrestado` guarda la deuda vieja, y lo que el
     cliente reconoce es la deuda nueva con el interés (lib/financiar.js). */
  const base = esFinanciacion(prestamo) && Number(prestamo.totalAPagar) > 0 ? prestamo.totalAPagar : prestamo.montoPrestado
  const monto = formatMoney(Math.round(Number(base)), pais)
  const fecha = fechaCorta(prestamo.fechaInicio)
  const cuando = fecha ? ` del ${fecha}` : ''
  return Number(prestamo.creditosCliente) > 1 && Number(prestamo.numeroCliente) > 0
    ? `Crédito #${prestamo.numeroCliente} · ${monto}${cuando}`
    : `Crédito de ${monto}${cuando}`
}

/**
 * Lo que `referenciaDelCredito` lee, para las APIs que arman el préstamo campo
 * a campo: si copian solo el monto, un saldo financiado vuelve a nombrarse por
 * la deuda vieja sin que nada avise.
 */
export function camposDeLaReferencia(p) {
  return { montoPrestado: p.montoPrestado, fechaInicio: p.fechaInicio, totalAPagar: p.totalAPagar, interesFinanciado: p.interesFinanciado ?? null }
}
