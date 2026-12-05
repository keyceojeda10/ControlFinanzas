// lib/fetch-timeout.js — Timeout global para fetch a /api/
//
// Se instala al IMPORTAR el modulo (nivel de modulo, no useEffect).
// Esto garantiza que CUALQUIER fetch a /api/ tenga timeout desde el
// primer render, eliminando skeletons colgados cuando hay "limbo"
// (navigator.onLine=true pero sin internet real).
//
// El OfflineProvider importa este archivo y usa installFetchTimeout()
// para registrar el callback de mutation-sync (que depende de state).

import { ultimoEstadoConexion } from '@/lib/connectivity'

const TIMEOUT_LARGO_MS  = 45_000
const TIMEOUT_NORMAL_MS = 8_000
const TIMEOUT_LIMBO_MS  = 1_500
/* ── ⚠ LEER FOTOS NO CABE EN NINGUNO DE LOS DE ARRIBA ────────────────────────
   Treinta fotos de cartulina son treinta llamadas a Gemini Vision de cuatro en
   cuatro: minuto y medio largo con buena conexión. Con el presupuesto normal de
   8 s, la subida se abortaba SIEMPRE — y el navegador dice «signal is aborted
   without reason», que no señala a ningún sitio.

   Lo vi probando el lote en el espejo: la petición llegaba al servidor, Gemini
   respondía bien y la pantalla decía que no había internet. Sin este renglón, la
   función entera es inusable para cualquiera.

   Va AQUÍ y no con un `signal` propio en la pantalla a propósito: los
   presupuestos de tiempo se declaran todos en este archivo, y la siguiente
   pantalla que lea fotos heredaría el fallo si cada una llevara el suyo. */
const TIMEOUT_LECTURA_MS = 180_000

const esSyncMasivo = (u) => u.includes('/api/offline/sync')
/** Las que llaman a Gemini Vision: leer-cartulina y leer-cartulinas-lote.
 *
 * ⚠ Y SUBIR fotos, que no llama a Gemini pero pesa igual: diez fotos de
 * teléfono son decenas de megas por una red móvil de barrio. Con el presupuesto
 * normal de 8 s, la donación se abortaría igual que se abortaba la lectura, y
 * con el mismo mensaje que no señala a ningún sitio. Es el segundo caso: por
 * eso el nombre pasa a hablar de fotos, no de lectura. */
const esLecturaDeFotos = (u) =>
  u.includes('/api/herramientas/leer-cartulina') || u.includes('/api/fotos-donadas')
  || esCargaConAsesor(u)

/* ── ⚠ LA CARGA CON ASESOR, TERCER CASO (12 oct 2026) ──
   Subir cinco fotos del cuaderno por red móvil, y del lado del superadmin
   aprobar e importar una cartera entera (el espejo tardó 14 s con dos clientes,
   por el túnel; una de 150 crea 150 clientes, préstamos y movimientos). Con 8 s
   la aprobación se abortaba en el navegador DESPUÉS de importar en el servidor:
   la cartera quedaba cargada y la pantalla se quedaba en «Importando…». */
function esCargaConAsesor(u) {
  return u.includes('/api/carga-asesor') || u.includes('/api/admin/cargas/')
}

/* ── ⚠ LAS ACCIONES DE LUCAS, CUARTO CASO (4 dic 2026) ──
   Un plan de Lucas son varias escrituras seguidas en una sola petición (crear
   el cliente, su préstamo, un gasto…). Tres pasos tardaron 11,6 s en el espejo:
   con 8 s el navegador abortaba DESPUÉS de crear el cliente y el préstamo, la
   tarjeta decía «sin conexión» y ofrecía reintentar — préstamo doble. */
const esAccionDeLucas = (u) => u.includes('/api/asistente/accion')

// AUTENTICACION: nunca se le aplica el presupuesto corto del limbo.
//
// Para cualquier otra pantalla, fallar rapido es mejor que colgarse: el usuario
// SIGUE DENTRO de la app y puede reintentar. En login no hay degradacion
// elegante posible — si la peticion se aborta, la persona se queda FUERA y sin
// forma de entrar. Mismo criterio que la excepcion del sync masivo.
const esAuth = (u) => u.includes('/api/auth/')

let _originalFetch = null
let _onMutationSuccess = null

/**
 * Limpia el temporizador cuando la promesa termine, PASE LO QUE PASE, sin dejar
 * una rama de rechazo suelta.
 *
 * `promesa.finally(cb)` devuelve una promesa NUEVA que hereda el rechazo del
 * original. Como nadie la escucha, cada fetch abortado o caido producia un
 * "unhandled rejection" — y en desarrollo eso es el overlay rojo de Next
 * gritando AbortError aunque la pantalla que hizo el fetch lo hubiera capturado
 * perfectamente.
 *
 * `.then(cb, cb)` con los DOS manejadores devuelve una promesa que se cumple,
 * asi que no queda nada sin escuchar.
 */
export function limpiarAlTerminar(promesa, limpiar) {
  promesa.then(limpiar, limpiar)
  return promesa
}

/* ── ⚠ LA SESIÓN VENCIDA LLEVA A ENTRAR, NO A «No autorizado» (22 oct 2026) ──
   Con la app abierta, al vencer la sesión cada pantalla recibía 401 y lo
   pintaba como error: PRESTA MIL veía «No autorizado» en el Inicio del
   teléfono y no había cómo salir. Ante un 401 se pregunta a NextAuth; si de
   verdad no hay sesión, y la había (este teléfono la tenía guardada), a
   «Iniciar sesión». Los cobros sin señal siguen en el teléfono: entrar no los
   borra. Una sola vez aunque fallen diez peticiones a la vez. */
/* ⚠ CREAR CUENTA NO PUEDE MANDAR A «INICIAR SESIÓN» (30 nov 2026). En un
   teléfono donde alguien entró alguna vez y la sesión venció sin cerrarla, queda
   la sesión guardada; /registro arranca creyéndose dentro, /api/offline/sync da
   401 y esto la mandaba a /login a los 3 s: se impedía crear la cuenta. En
   incógnito no pasaba (no hay nada guardado). En estas páginas no se necesita
   sesión: se tira la guardada, que ya se sabe vencida, y se deja a la persona
   donde está. */
export const PAGINAS_SIN_SESION = ['/login', '/registro', '/forgot-password', '/reset-password', '/verificar-email']
export const esPaginaSinSesion = (pathname = '') =>
  PAGINAS_SIN_SESION.some((p) => pathname === p || pathname.startsWith(`${p}/`))

let _revisandoSesion = false
function sesionQuizasVencida() {
  if (_revisandoSesion || typeof window === 'undefined' || navigator.onLine === false) return
  if (window.location.pathname.startsWith('/login')) return
  let habiaSesion = false
  try { habiaSesion = !!JSON.parse(localStorage.getItem('cf-session-cache') || 'null')?.user?.email } catch {}
  if (!habiaSesion) return
  _revisandoSesion = true
  _originalFetch('/api/auth/session', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((s) => {
      if (s && !s.user) {
        if (esPaginaSinSesion(window.location.pathname)) {
          try { localStorage.removeItem('cf-session-cache') } catch {}
          _revisandoSesion = false
          return
        }
        window.location.href = '/login'
      } else _revisandoSesion = false
    })
    .catch(() => { _revisandoSesion = false })
}

/** Cuánto se le espera a una petición a /api/, en ms. `conexion` es el último
    estado conocido (false = «limbo»: dice estar en línea y no hay internet). */
export function presupuestoDe(url, method = 'GET', conexion = true) {
  if (esLecturaDeFotos(url)) return TIMEOUT_LECTURA_MS
  if (esSyncMasivo(url) || esAccionDeLucas(url)) return TIMEOUT_LARGO_MS
  const enLimbo = method === 'GET' && !esAuth(url) && conexion === false
  return enLimbo ? TIMEOUT_LIMBO_MS : TIMEOUT_NORMAL_MS
}

export const TEXTO_CORTE = 'La conexión tardó demasiado. Revisa la señal y vuelve a intentar.'
function motivoDelCorte() {
  try { return new DOMException(TEXTO_CORTE, 'AbortError') } catch { return undefined }
}

function _patchedFetch(...args) {
  const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || ''
  const opts = args[1] || {}
  const method = (opts.method || 'GET').toUpperCase()

  const esApi = url.startsWith('/api/') || url.includes('/api/')
  let result
  if (esApi && !opts.signal) {
    const ctrl = new AbortController()
    const ms = presupuestoDe(url, method, ultimoEstadoConexion())
    /* ⚠ CON MOTIVO, EN ESPAÑOL (19 nov 2026). Sin él el navegador rechaza con
       «signal is aborted without reason», y 37 pantallas enseñan `e.message`
       tal cual: un informe que tardó salía con esa frase en inglés. El NOMBRE
       sigue siendo «AbortError», que es lo que miran el cobro sin señal y los
       demás para decidir; solo cambia lo que se lee. */
    const timer = setTimeout(() => ctrl.abort(motivoDelCorte()), ms)
    result = _originalFetch.apply(this, [args[0], { ...opts, signal: ctrl.signal }])
    limpiarAlTerminar(result, () => clearTimeout(timer))
  } else {
    result = _originalFetch.apply(this, args)
  }

  result.then((response) => {
    if (response.status === 401 && esApi && !esAuth(url)) sesionQuizasVencida()
    const isReorder = url.includes('/reordenar')
    if (url.startsWith('/api/') && method !== 'GET' && response.ok && !isReorder) {
      _onMutationSuccess?.()
    }
  }).catch(() => {})

  return result
}

if (typeof window !== 'undefined' && !_originalFetch) {
  _originalFetch = window.fetch
  window.fetch = _patchedFetch
}

export function setMutationCallback(cb) {
  _onMutationSuccess = cb
}

export function getOriginalFetch() {
  return _originalFetch || (typeof window !== 'undefined' ? window.fetch : fetch)
}
