/* ══ ¿DE CUÁL CLIENTE HABLA? ═══════════════════════════════════════════════════
 *
 * Examen del 5 dic 2026 (ronda 11): «Juan me pagó 20 mil» con dos clientes Juan.
 * Lucas no buscó «Juan»: el nombre «Juan Camilo Rojas» le llega en el contexto
 * del negocio, lo buscó entero, salió uno solo y el freno de la búsqueda
 * (lib/lucas/bucle.js) no saltó. Sacó la tarjeta del pago de un Juan escogido
 * por él: plata al cliente equivocado si se confirma sin mirar.
 *
 * Este freno no depende de cómo busque el modelo: mira lo que dijo la PERSONA.
 * Si de todo el nombre del cliente solo dijo una palabra («Juan») y en el negocio
 * hay más de un cliente con esa palabra, la mención es ambigua y la tarjeta no
 * sale: Lucas pregunta cuál (con botones).
 */
const limpio = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const palabras = (t) => limpio(t).split(/[^a-zñ0-9]+/i).filter((p) => p.length >= 2)

/**
 * @param {{ nombre:string, dijo:string, contar:(palabra:string) => Promise<number> }} p
 *   nombre: el cliente de la tarjeta · dijo: lo que escribió la persona en la
 *   conversación · contar: cuántos clientes activos del negocio tienen esa palabra
 * @returns {Promise<boolean>}
 */
export async function mencionAmbigua({ nombre, dijo, contar }) {
  const delNombre = palabras(nombre)
  const dichas = new Set(palabras(dijo))
  const coinciden = delNombre.filter((p) => dichas.has(p))
  if (coinciden.length !== 1) return false // dijo dos o más (lo nombró) o ninguna (no lo decide esta regla)
  return (await contar(coinciden[0])) > 1
}
