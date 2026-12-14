/* Un globo con un solo cobro vence TODO ese día: capital e interés. Nada lo
 * decía al crearlo y el prestamista esperaba cobrar solo el interés cada mes
 * (soporte de Prestamos juan, 11 dic 2026). */
const UNIDAD = { diario: 'días', semanal: 'semanas', quincenal: 'quincenas', mensual: 'meses' }

/** El aviso, o null si no aplica. */
export function avisoGloboDeUnCobro({ modoInteres, sinPlazo, numPeriodos, totalAPagar, frecuencia }, fmt) {
  if (modoInteres !== 'solo_interes' || sinPlazo || Number(numPeriodos) !== 1) return null
  const unidad = UNIDAD[frecuencia] ?? 'cobros'
  return `Con un solo cobro, ese día vence todo: el capital y el interés (${fmt(totalAPagar)}). Si va a pagar solo el interés cada vez y el capital después, ponle más ${unidad} o enciende «Sin fecha de vencimiento».`
}
