/* ══ LOS EVENTOS DEL CHAT, AUNQUE LLEGUEN CORTADOS ═════════════════════════════
 * 6 dic 2026: la tarjeta de un préstamo llegó del servidor y la pantalla se quedó
 * en «Pensando…». Cada trozo se partía por '\n\n' sin guardar lo que quedaba a
 * medias: un evento cortado entre dos trozos se perdía. Aquí lo incompleto se
 * guarda (`resto`) hasta que llega el trozo que lo cierra. */

/**
 * @param {string} resto lo que quedó a medias del trozo anterior
 * @param {string} trozo lo que acaba de llegar
 * @returns {{ eventos: string[], resto: string }} los `data:` completos (sin el prefijo)
 */
export function partirEventos(resto, trozo) {
  const partes = (resto + trozo).split('\n\n')
  const nuevoResto = partes.pop() ?? ''
  return { eventos: partes.filter((p) => p.startsWith('data: ')).map((p) => p.slice(6)), resto: nuevoResto }
}
