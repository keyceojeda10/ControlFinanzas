/* Las cuentas guardadas EN ESTE TELÉFONO. Todo va en try/catch: en modo privado,
   o con el almacenamiento lleno, `localStorage` lanza. Entonces no hay tarjetas
   y la pantalla es el formulario de siempre. */
export const CLAVE_CUENTAS = 'cf-cuentas-guardadas'

export function leerCuentasGuardadas() {
  try {
    const lista = JSON.parse(localStorage.getItem(CLAVE_CUENTAS) || '[]')
    return Array.isArray(lista) ? lista.filter((c) => c && c.id && c.userId) : []
  } catch { return [] }
}

function escribir(lista) {
  try { localStorage.setItem(CLAVE_CUENTAS, JSON.stringify(lista)) } catch { /* sin almacenamiento: no se guarda */ }
}

export function guardarCuentaEnTelefono(cuenta) {
  const resto = leerCuentasGuardadas().filter((c) => c.userId !== cuenta.userId)
  escribir([cuenta, ...resto])
}

export function quitarCuentaDelTelefono(id) {
  escribir(leerCuentasGuardadas().filter((c) => c.id !== id))
}

/** Mantiene el avatar de la tarjeta de login sincronizado cuando el usuario lo cambia. */
export function actualizarAvatarCuentaEnTelefono(userId, avatarId) {
  if (!userId) return
  const lista = leerCuentasGuardadas()
  let cambio = false
  const siguiente = lista.map((c) => {
    if (c.userId !== userId) return c
    const val = avatarId ?? null
    if ((c.avatarId ?? null) === val) return c
    cambio = true
    return { ...c, avatarId: val }
  })
  if (cambio) escribir(siguiente)
}
