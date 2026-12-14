/* ══ EDITAR UN PRÉSTAMO QUE YA TIENE PAGOS (14 dic 2026) ═══════════════════════
 *
 * Con pagos (el abono previo de un préstamo del cuaderno también cuenta),
 * «editar» solo guarda datos sueltos: recalcular tasa o plazo inflaba la
 * deuda. Pero contestaba «guardado» sin decir que lo demás se ignoró. Desde el
 * 1 oct, 18 veces en 12 negocios. Ahora, si mandan un término distinto, se dice
 * y se manda a la salida que sí existe.
 */

const iguales = (a, b, tol = 0.0001) => Math.abs(Number(a) - Number(b)) <= tol
const dia = (v) => (v ? new Date(v).toISOString().slice(0, 10) : null)
const diaPedido = (v) => (v ? String(v).slice(0, 10) : null)

/** Los términos que la petición cambia frente al préstamo, con su nombre de pantalla. */
export function terminosQueCambian(p, body = {}) {
  const cambian = []
  if (body.tasaInteres != null && !iguales(body.tasaInteres, p.tasaInteres)) cambian.push('la tasa')
  if (body.diasPlazo != null && !iguales(body.diasPlazo, p.diasPlazo, 1)) cambian.push('el plazo')
  if (body.frecuencia != null && body.frecuencia !== p.frecuencia) cambian.push('la frecuencia')
  if (body.modoInteres != null && body.modoInteres !== p.modoInteres) cambian.push('el modo de interés')
  if (body.fechaInicio != null && diaPedido(body.fechaInicio) !== dia(p.fechaInicio)) cambian.push('la fecha de inicio')
  if (body.cuotaManual != null && !iguales(body.cuotaManual, p.cuotaManual ?? 0, 1)) cambian.push('la cuota')
  return cambian
}

const lista = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`)

export const MENSAJE_TERMINOS_CON_PAGOS = (cambian) =>
  `Este préstamo ya tiene pagos, así que ${lista(cambian)} no se cambian aquí. Si quedó mal anotado, usa «Corregir el préstamo»; si es para darle más tiempo, «Renovar».`
