// lib/modo-sencillo.js — Preferencia de interfaz: Modo Sencillo (Lite) vs Modo Completo (Pro).
//
// Regla de oro:
//   - Mismo motor, misma base de datos, misma caja y mismos cálculos.
//   - Cambiar de modo nunca migra ni borra ni oculta datos financieros reales.
//   - Los usuarios existentes arrancan en 'completo' (no se les cambia la pantalla
//     sin avisar). Los nuevos que eligen «Yo cobro» en la bienvenida arrancan en
//     'sencillo', y cualquier dueño puede alternar en 1 toque desde Más, Tu cuenta
//     o el inicio.
//   - Los cobradores conservan siempre su vista de calle optimizada para cobrar.

export const MODO_SENCILLO = 'sencillo'
export const MODO_COMPLETO = 'completo'
export const EVENTO_MODO_INTERFAZ = 'cf:modo-interfaz-cambio'

const CLAVE_BASE = 'cf-modo-interfaz'

export function claveModoInterfaz(userId) {
  return userId ? `${CLAVE_BASE}-${userId}` : CLAVE_BASE
}

export function puedeUsarModoSencillo(rol) {
  return rol === 'owner'
}

export function normalizarModoInterfaz(valor) {
  return valor === MODO_SENCILLO ? MODO_SENCILLO : MODO_COMPLETO
}

export function leerModoInterfaz(userId) {
  if (typeof window === 'undefined') return MODO_COMPLETO
  try {
    const especifica = userId ? localStorage.getItem(claveModoInterfaz(userId)) : null
    if (especifica === MODO_SENCILLO || especifica === MODO_COMPLETO) return especifica
    const general = localStorage.getItem(CLAVE_BASE)
    if (general === MODO_SENCILLO || general === MODO_COMPLETO) return general
  } catch {}
  return MODO_COMPLETO
}

export function guardarModoInterfaz(userId, modo) {
  const limpio = normalizarModoInterfaz(modo)
  if (typeof window === 'undefined') return limpio
  try {
    if (userId) localStorage.setItem(claveModoInterfaz(userId), limpio)
    localStorage.setItem(CLAVE_BASE, limpio)
    window.dispatchEvent(new CustomEvent(EVENTO_MODO_INTERFAZ, { detail: { modo: limpio, userId: userId ?? null } }))
  } catch {}
  return limpio
}

/**
 * Los cinco destinos de la pastilla en Modo Sencillo.
 * Conserva la geometría y la memoria muscular exacta de 5 espacios, cambiando
 * únicamente «Rutas» (que el 72 % de negocios no usa) por «Caja» (que todos
 * consultan a diario). En Modo Completo se usa `DESTINOS` sin tocar una línea.
 */
export const DESTINOS_SENCILLO = [
  { href: '/dashboard', nombre: 'Hoy' },
  { href: '/clientes',  nombre: 'Clientes' },
  { href: '/prestamos', nombre: 'Préstamos' },
  { href: '/caja',      nombre: 'Caja' },
  { href: '/mas',       nombre: 'Más' },
]

export function destinoActivoSencillo(pathname) {
  const p = (pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/'
  let mejor = null
  for (const d of DESTINOS_SENCILLO) {
    if (p === d.href || p.startsWith(d.href + '/')) {
      if (!mejor || d.href.length > mejor.href.length) mejor = d
    }
  }
  return mejor?.href ?? null
}
