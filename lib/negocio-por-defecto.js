/* ══ EL NOMBRE DEL NEGOCIO, SI NO LO ESCRIBE (1 dic 2026) ══════════════════════
 *
 * Decisión del dueño al aligerar el registro: el nombre del negocio deja de ser
 * obligatorio. Firma los mensajes de WhatsApp y los recibos, así que no puede
 * quedar vacío: sale de su nombre —«Préstamos Carlos García»— y se cambia
 * cuando quiera en Configuración › Tu negocio.
 */
const conMayuscula = (p) => p.charAt(0).toLocaleUpperCase('es') + p.slice(1)

/** El nombre del negocio que se guarda: el escrito, o «Préstamos» + las dos primeras palabras de su nombre. */
export function nombreDelNegocio(negocio, nombre) {
  const escrito = String(negocio || '').trim().replace(/\s+/g, ' ')
  if (escrito) return escrito
  const palabras = String(nombre || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(conMayuscula)
  return palabras.length ? `Préstamos ${palabras.join(' ')}` : ''
}
