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

/* Abierto desde «Cobrar hoy» o desde una ruta (Carlos, 5 dic 2026: «que Lucas
   tuviera un papel más protagónico dentro de las rutas»). */
const COBROS = '\n\nESTÁS EN «COBRAR HOY»: la persona está cobrando la lista del día. Puede dictarte varios pagos de una vez («María 20, Pedro 15, Rosa no pagó»): arma UN plan con un register_payment por cada quien pagó, con su monto; a quien no pagó no le anotes nada. Para «¿quién me falta?» usa cobros_de_hoy.'

/** El texto que se suma al prompt, o '' si el contexto no sirve. */
export function contextoDeLucas(c) {
  if (c?.tipo === 'cobros') return COBROS
  if (c?.tipo === 'ruta') {
    const id = String(c?.id ?? '')
    if (!/^[a-z0-9]{6,40}$/i.test(id)) return ''
    const nombre = String(c?.nombre ?? '').replace(/[\r\n«»[\]]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
    return `\n\nESTÁS DENTRO DE LA RUTA «${nombre || 'esta ruta'}» [rutaId:${id}]. Lo que pregunte («quién falta», «cuánto llevo», «quién está más atrasado») es de ESTA ruta: usa ver_ruta y los filtros con ese rutaId. Puede dictarte varios pagos de una vez: arma UN plan con un register_payment por cada quien pagó. Nunca le digas el id.`
  }
  const t = TIPOS[c?.tipo]
  const id = String(c?.id ?? '')
  if (!t || !/^[a-z0-9]{6,40}$/i.test(id)) return ''
  const nombre = String(c?.nombre ?? '').replace(/[\r\n«»[\]]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  return `\n\nESTÁS DENTRO DE LA FICHA ${t.quien} «${nombre}» [${t.marca}:${id}]. Cuando diga «él», «ella», «este cliente» o «este préstamo», es este: usa ese id sin buscarlo (${t.ver} para sus datos). Nunca le digas el id.`
}
