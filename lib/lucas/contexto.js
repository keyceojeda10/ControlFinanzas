/* ══ LUCAS SABE EN QUÉ FICHA ESTÁ ══════════════════════════════════════════════
 *
 * Carlos, 5 dic 2026: «colocar un Lucas real en esas tarjetas». Desde la ficha
 * de un cliente o de un préstamo, Lucas se abre en una hoja que ya sabe de quién
 * se habla: «¿cómo va pagando?» es de ESE cliente, sin preguntar cuál.
 *
 * Lo que llega del navegador se valida aquí antes de entrar al prompt: tipo
 * cerrado, id con forma de id, nombre en una sola línea y corto (un nombre con
 * saltos de línea y órdenes dentro no puede volverse una instrucción). Los
 * permisos no cambian: las consultas van por las rutas de la app con la cookie
 * de quien pregunta, que solo ven su negocio.
 * Spec 2026-12-05-lucas-opciones-y-fichas-design, Task 19.
 */
const TIPOS = { cliente: { quien: 'DEL CLIENTE', marca: 'id', ver: 'ficha_cliente' }, prestamo: { quien: 'DEL PRÉSTAMO DE', marca: 'pid', ver: 'ver_prestamo' } }

/** El texto que se suma al prompt, o '' si el contexto no sirve. */
export function contextoDeLucas(c) {
  const t = TIPOS[c?.tipo]
  const id = String(c?.id ?? '')
  if (!t || !/^[a-z0-9]{6,40}$/i.test(id)) return ''
  const nombre = String(c?.nombre ?? '').replace(/[\r\n«»[\]]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  return `\n\nESTÁS DENTRO DE LA FICHA ${t.quien} «${nombre}» [${t.marca}:${id}]. Cuando diga «él», «ella», «este cliente» o «este préstamo», es este: usa ese id sin buscarlo (${t.ver} para sus datos). Nunca le digas el id.`
}
