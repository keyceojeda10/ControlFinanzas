// lib/rate-limit.js — Rate limiting basado en IP (in-memory)
import { PLANES_CONFIG } from '@/lib/planes'

const stores = new Map()

function getStore(name) {
  if (!stores.has(name)) stores.set(name, new Map())
  return stores.get(name)
}

// Limpiar entradas expiradas cada 5 minutos
setInterval(() => {
  const now = Date.now()
  for (const [, store] of stores) {
    for (const [key, entry] of store) {
      if (now > entry.resetAt) store.delete(key)
    }
  }
}, 5 * 60 * 1000)

/**
 * @param {string} name - Nombre del limiter (ej: 'login', 'registro')
 * @param {number} maxAttempts - Máximo de intentos permitidos
 * @param {number} windowMs - Ventana de tiempo en ms
 */
export function rateLimit(name, maxAttempts, windowMs) {
  const store = getStore(name)

  return function check(ip) {
    const now = Date.now()
    const entry = store.get(ip)

    if (!entry || now > entry.resetAt) {
      store.set(ip, { count: 1, resetAt: now + windowMs })
      return { ok: true, remaining: maxAttempts - 1 }
    }

    entry.count++
    if (entry.count > maxAttempts) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000)
      return { ok: false, remaining: 0, retryAfter }
    }

    return { ok: true, remaining: maxAttempts - entry.count }
  }
}

/* ⚠ EL LOGIN CUENTA SOLO LOS FALLOS (21 dic 2026). `rateLimit` gasta un turno
   en cada intento, también en los buenos, y una vez frenado ni la contraseña
   buena entra: a Soluciones Díaz le cambiaron la clave, el dueño entró a
   probarla (un turno) y el cliente quedó con «Demasiados intentos» sin poder
   saber si la escribía bien. Aquí solo suma lo que falla, entrar bien borra la
   cuenta, y a los 15 minutos del primer fallo se suelta solo. */
export function limiteDeFallos(name, maxFallos, windowMs) {
  const store = getStore(name)
  const vigente = (key) => {
    const e = store.get(key)
    if (e && Date.now() > e.resetAt) { store.delete(key); return null }
    return e
  }
  return {
    bloqueado(key) {
      const e = vigente(key)
      if (e && e.count >= maxFallos) return { ok: false, retryAfter: Math.ceil((e.resetAt - Date.now()) / 1000) }
      return { ok: true }
    },
    fallo(key) {
      const e = vigente(key)
      if (e) e.count++
      else store.set(key, { count: 1, resetAt: Date.now() + windowMs })
    },
    limpiar(key) { store.delete(key) },
  }
}

// Limiters pre-configurados
export const loginLimiter = rateLimit('login', 5, 15 * 60 * 1000)         // 5 intentos / 15 min (huella y cuentas guardadas)
export const loginFallos = limiteDeFallos('login-fallos', 5, 15 * 60 * 1000) // 5 FALLOS / 15 min (correo y contraseña)
/* ⚠ DOS LIMITES PARA EL REGISTRO, Y NO ES UN CAPRICHO.
 *
 * Habia uno solo —3 por IP y hora— y se consumia en CADA intento, antes de
 * validar nada. O sea que quien escribia mal el celular dos veces y la
 * contraseña una quedaba fuera UNA HORA sin haber creado ninguna cuenta. Me
 * pasó recorriendo el asistente: segundo intento, 429.
 *
 * Y en este mercado mucha gente sale por la IP del operador, asi que tres
 * vecinos registrandose la misma tarde bastan para bloquear al cuarto.
 *
 * Lo que hay que frenar es CREAR CUENTAS EN MASA, no equivocarse escribiendo:
 *
 *   · `registroLimiter`  — 3 cuentas CREADAS por IP y hora. Se consume solo
 *                          cuando la cuenta existe de verdad.
 *   · `registroIntentos` — 30 golpes al endpoint por IP y hora. Frena el
 *                          martilleo sin castigar al que se equivoca.
 */
export const registroLimiter = rateLimit('registro', 3, 60 * 60 * 1000)   // 3 CUENTAS CREADAS / hora
export const registroIntentos = rateLimit('registro-intentos', 30, 60 * 60 * 1000) // 30 golpes / hora
export const forgotLimiter = rateLimit('forgot', 3, 60 * 60 * 1000)       // 3 / hora
/* El reporte de una cédula se mira en la ficha, al crear un cliente y al
   prestar: 10 por hora y por IP lo dejaba mudo a media mañana, y una oficina
   comparte IP entre todos sus cobradores. Va por USUARIO y con holgura; el tope
   solo está para que nadie barra cédulas de otros negocios. */
export const reporteLimiter = rateLimit('reporte', 400, 60 * 60 * 1000)   // 400 / hora por usuario
export const referidoLimiter = rateLimit('referido', 20, 60 * 1000)        // 20 / min
export const webhookLimiter = rateLimit('webhook', 100, 60 * 1000)         // 100 / min
export const cronLimiter = rateLimit('cron', 10, 60 * 1000)               // 10 / min
export const buscarLimiter = rateLimit('buscar', 30, 60 * 1000)           // 30 / min

export function getClientIp(req) {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || req.headers.get('x-real-ip')
    || '127.0.0.1'
}

// 20 mensajes por hora por org (keyed por orgId, not IP)
export const asistenteLimiter = rateLimit('asistente', 20, 60 * 60 * 1000)

// 10 acciones confirmadas por hora por org
export const accionLimiter = rateLimit('accion', 10, 60 * 60 * 1000)

// Limiter dinámico según plan — usa el límite configurado en PLANES_CONFIG

/**
 * Devuelve el resultado del rate-limit para el asistente según el plan de la org.
 * @param {string} orgId
 * @param {string} plan  — clave del plan (growth, standard, professional, etc.)
 * @returns {{ ok: boolean, remaining: number, retryAfter?: number }}
 */
/* Freno ANTI-RÁFAGA de Lucas: 10 mensajes por minuto y negocio. El cupo del
   día ya no vive aquí (era por hora y por instancia de PM2): lo cuenta la base
   en lib/lucas/cupo.js. `plan` se deja en la firma para no tocar a quien llama. */
export function getAsistenteLimiter(orgId, plan) {
  return rateLimit('asistente', 10, 60 * 1000)(orgId)
}

/**
 * Lee el uso actual del rate-limit del asistente para una org sin incrementarlo.
 * @param {string} orgId
 * @returns {{ used: number, resetAt: number|null }}
 */
export function getAsistenteUsage(orgId) {
  const store = getStore('asistente')
  const entry = store.get(orgId)
  if (!entry || Date.now() > entry.resetAt) return { used: 0, resetAt: null }
  return { used: entry.count, resetAt: entry.resetAt }
}
