/* ══ EL SEGURO: APARTE O DESCONTADO, LO DICE CADA NEGOCIO (30 nov 2026) ══════
 *
 * Hay dos formas en la calle y las dos son de clientes reales:
 *   · APARTE (PRESTA MIL): el cliente paga el seguro por fuera y el prestamista
 *     lo separa como ganancia. Del 17 oct (cf-v1157) es lo de todos: sale el
 *     monto completo y la caja solo lo informa.
 *   · DESCONTADO (Inversiones fénix): «Se entregaron 190» de un crédito de 200.
 *     La plata del seguro se queda en la mano, y con la regla de PRESTA MIL la
 *     caja restaba los 200 y él tenía que cuadrar «mental en la noche».
 *
 * Con `Organization.seguroSeDescuenta` el desembolso del libro sale SIN el
 * seguro —como en el #51, que estuvo 5 horas para todos el 17 oct—. Las dos
 * cajas leen «lo prestado» de ese asiento, así que cuadran solas. La deuda NO
 * cambia: el cliente debe el monto completo.
 *
 * Única función que decide cuánto se descuenta. Carga masiva y correcciones
 * no pasan por aquí: ahí no sale plata.
 */

/** Cuánto se descuenta de lo que se entrega (0 si el negocio lo cobra aparte). */
export function seguroADescontar({ seguroSeDescuenta, seguro, montoSeguro }) {
  if (!seguroSeDescuenta || !seguro) return 0
  const s = Math.round(Number(montoSeguro) || 0)
  return s > 0 ? s : 0
}

/** La marca del asiento: dice por qué salió menos de lo prestado. */
export function marcaSeguroDescontado(monto) {
  const s = Math.round(Number(monto) || 0)
  return s > 0 ? ` (descontado seguro $${s.toLocaleString('es-CO')})` : ''
}

/** Cuánto seguro se descontó en un asiento de desembolso, leído de su marca. */
export function seguroDelAsiento(descripcion) {
  const m = /\(descontado seguro \$([\d.,]+)\)/i.exec(String(descripcion || ''))
  return m ? Number(m[1].replace(/[.,]/g, '')) || 0 : 0
}

export const ERROR_SEGURO_EXCEDE =
  'El seguro no puede ser igual o mayor que lo que prestas: se descuenta de lo que le entregas.'
