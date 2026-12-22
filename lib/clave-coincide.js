// lib/clave-coincide.js — ¿la contraseña escrita es la guardada?
import bcrypt from 'bcryptjs'

/* Tal cual primero. Si no, sin los espacios de las puntas: el panel guarda la
   contraseña recortada y el teclado del teléfono, con el ojito encendido, mete
   un espacio al final al tocar una sugerencia (Soluciones Díaz, 21 dic 2026).
   La segunda comparación solo corre si de verdad había espacios. */
export async function claveCoincide(clave, hash) {
  if (typeof clave !== 'string' || !hash) return false
  if (await bcrypt.compare(clave, hash)) return true
  const sinEspacios = clave.trim()
  if (!sinEspacios || sinEspacios === clave) return false
  return bcrypt.compare(sinEspacios, hash)
}
