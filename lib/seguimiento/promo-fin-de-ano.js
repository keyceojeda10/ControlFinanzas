/* ══ PROMO DE FIN DE AÑO (1–31 dic 2026) ══════════════════════════════════════
 *
 * Decisión de Carlos (1 dic 2026): la misma oferta del 35 % por dejar el Nequi
 * para el pago automático (lib/seguimiento/oferta-nequi.js), presentada como
 * promo de fin de año, con fecha límite real y una tarjeta flotante en el
 * Inicio. Medido ese día: 33 de los 36 que pagan a mano ya tenían la ventana
 * del 35 % y no se convencían; los 47 en prueba casi nunca la recibían.
 *
 * A quién le sale (y a quién se le aplica, la MISMA regla en los dos lados):
 *   · el dueño de un negocio SIN cobro automático;
 *   · que pague a mano, esté en prueba, o se haya vencido hace 30 días o menos
 *     (decisión del dueño: los vencidos también);
 *   · que no haya usado ya la oferta (`aplicada`) ni tenga un precio
 *     preferencial (`sin_aplicar` o uno vigente): ahí no se puede aplicar.
 *
 * ⚠ LA FECHA ES DE VERDAD. «Hasta el 31 de diciembre» se acaba el 31 a
 *   medianoche de Bogotá: después no sale ni se aplica. Si vuelve en enero, la
 *   gente aprende que las promos no se acaban.
 */
export const PROMO_FIN_DE_ANO = {
  desde: new Date('2026-12-01T05:00:00.000Z'),
  hasta: new Date('2027-01-01T05:00:00.000Z'), // fin del 31 dic en Bogotá
  pct: 35,
  diasVencidoMax: 30,
  diasFinalesDePrueba: 3,
}

/* ⚠ EN PRUEBA, SOLO EN LOS ÚLTIMOS DÍAS (1 dic 2026, el mismo día). Le salió a
   alguien recién registrado, en plena configuración, encima del formulario y
   con el teclado abierto, y le escribió a soporte: «dice que los primeros 15
   días es prueba y gratis y ya lo están cobrando… y no he registrado a nadie».
   En prueba la tarjeta sale solo cuando quedan 3 días o menos (cuando de
   verdad se decide pagar). Aplicar el descuento sigue igual: si alguien deja su
   Nequi antes por su cuenta, se le respeta. */
export function seMuestraPromo({ planPagado = true, diasRestantes = null } = {}) {
  if (planPagado) return true
  return Number.isFinite(Number(diasRestantes)) && Number(diasRestantes) <= PROMO_FIN_DE_ANO.diasFinalesDePrueba
}
const DIA = 86400000

export function promoFinDeAnoVigente(ahora = new Date()) {
  const t = new Date(ahora).getTime()
  return t >= PROMO_FIN_DE_ANO.desde.getTime() && t < PROMO_FIN_DE_ANO.hasta.getTime()
}

/** Días que quedan, contando el de hoy (el 31 dic dice «1»). */
export function diasQuedanPromo(ahora = new Date()) {
  return Math.max(0, Math.ceil((PROMO_FIN_DE_ANO.hasta.getTime() - new Date(ahora).getTime()) / DIA))
}

/**
 * ¿Este negocio entra en la promo? Pura: recibe lo ya leído.
 * @param ofertaNequi  estado del seguimiento (null, 'disponible', 'aplicada', 'sin_aplicar')
 * @param conCobroAutomatico  medio guardado y cobro automático activo, o recurrencia autorizada
 * @param preferencialVigente un precio preferencial temporal o definitivo en curso
 * @param fechaVencimiento    vencimiento de su plan o prueba (null = sin suscripción: no entra)
 */
export function entraEnPromoFinDeAno({ ahora = new Date(), ofertaNequi = null, conCobroAutomatico = false, preferencialVigente = false, fechaVencimiento = null } = {}) {
  if (!promoFinDeAnoVigente(ahora)) return false
  if (ofertaNequi === 'aplicada' || ofertaNequi === 'sin_aplicar') return false
  if (conCobroAutomatico || preferencialVigente) return false
  if (!fechaVencimiento) return false
  const vencidoHace = (new Date(ahora).getTime() - new Date(fechaVencimiento).getTime()) / DIA
  return vencidoHace <= PROMO_FIN_DE_ANO.diasVencidoMax
}
