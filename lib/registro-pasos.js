/* ══ ¿DÓNDE SE QUEDA QUIEN ABRE EL REGISTRO? (11 dic 2026) ════════════════════
 *
 * Medido el 11 dic: ~10 personas al día abren /registro y ~2 lo terminan, y
 * desde el 19 nov se registra la mitad con casi los mismos leads. Nada decía en
 * qué paso se quedan: las validaciones del formulario corren en el navegador y
 * no dejan rastro.
 *
 * Cada paso se apunta como Evento `registro_paso` (anónimo, por
 * /api/analytics/track) con una sesión al azar por pestaña. NUNCA se manda lo
 * que la persona escribe: solo qué paso, qué campo tocó (por su atributo) y el
 * error en una palabra.
 */

export const EVENTO_REGISTRO = 'registro_paso'

const MOTIVOS = [
  [/ingresa tu nombre/i, 'nombre_vacio'],
  [/ingresa tu (número de )?whatsapp/i, 'whatsapp_vacio'],
  [/ya existe una cuenta.*whatsapp|whatsapp.*ya (tiene|existe)/i, 'whatsapp_ya_existe'],
  [/ya está registrado|ya esta registrado/i, 'correo_ya_existe'],
  [/ingresa tu correo/i, 'correo_vacio'],
  [/contraseña/i, 'clave_corta'],
  [/varias cuentas desde esta conexión/i, 'limite_conexion'],
  [/demasiados intentos/i, 'demasiados_intentos'],
  [/conexión|conexion/i, 'conexion'],
]

/** El error en una palabra. */
export function motivoDelError(texto) {
  const t = String(texto ?? '')
  if (/ya existe una cuenta.*whatsapp/i.test(t)) return 'whatsapp_ya_existe'
  if (/correo/i.test(t) && /válido|valido/i.test(t)) return 'correo_invalido'
  if (/número|numero/i.test(t) && /inválido|invalido|válido|valido/i.test(t)) return 'whatsapp_invalido'
  for (const [re, motivo] of MOTIVOS) if (motivo && re.test(t)) return motivo
  return 'otro'
}

const POR_AUTOCOMPLETE = { organization: 'negocio', name: 'nombre', tel: 'whatsapp', email: 'correo', 'new-password': 'clave' }

/** Qué campo es, por su atributo: nunca por su valor. */
export function campoDe(el) {
  if (!el || typeof el.getAttribute !== 'function') return null
  const ac = el.getAttribute('autocomplete')
  if (ac && POR_AUTOCOMPLETE[ac]) return POR_AUTOCOMPLETE[ac]
  if (el.getAttribute('aria-label') === 'País') return 'pais'
  if (/^otp-\d$/.test(el.id || '')) return 'codigo'
  return null
}

const leer = (m) => { try { return JSON.parse(m || '{}') ?? {} } catch { return {} } }

/**
 * El embudo por persona (sesión): cuántos llegaron a cada paso, qué errores
 * vieron y dónde se fue quien no terminó.
 */
export function embudoDelRegistro(eventos) {
  const ses = new Map()
  for (const e of eventos) {
    const m = leer(e.metadata)
    if (!m.s || !m.paso) continue
    if (!ses.has(m.s)) ses.set(m.s, { pasos: new Set(), errores: [], salida: null })
    const x = ses.get(m.s)
    x.pasos.add(m.paso)
    if (m.paso === 'error' && m.motivo) x.errores.push(m.motivo)
    if (m.paso === 'salio') x.salida = m
  }
  const lista = [...ses.values()]
  const llego = (x, ...p) => p.some((q) => x.pasos.has(q))
  const pasos = {
    abrieron: lista.filter((x) => llego(x, 'abrio')).length,
    eligieronPlan: lista.filter((x) => llego(x, 'plan', 'intento', 'creada')).length,
    intentaron: lista.filter((x) => llego(x, 'intento', 'creada')).length,
    creadas: lista.filter((x) => llego(x, 'creada')).length,
    verificadas: lista.filter((x) => llego(x, 'verificado', 'salto_verificacion')).length,
  }
  const contar = (claves) => {
    const c = new Map()
    for (const k of claves) c.set(k, (c.get(k) ?? 0) + 1)
    return [...c].map(([k, n]) => [k, n])
  }
  const errores = contar(lista.flatMap((x) => [...new Set(x.errores)]))
    .map(([motivo, personas]) => ({ motivo, personas }))
    .sort((a, b) => b.personas - a.personas || a.motivo.localeCompare(b.motivo))

  const ORDEN = ['en el plan', 'sin tocar sus datos', 'llenando sus datos', 'con un error', 'sin poner el código']
  const donde = (x) => {
    if (llego(x, 'verificado', 'salto_verificacion')) return null
    if (llego(x, 'creada')) return 'sin poner el código'
    if (x.errores.length) return `con un error: ${x.errores.at(-1)}`
    if (!llego(x, 'plan', 'intento')) return 'en el plan'
    const campos = (x.salida?.campos ?? []).filter((c) => c !== 'codigo')
    return campos.length ? `llenando sus datos (último: ${campos.at(-1)})` : 'sin tocar sus datos'
  }
  const seFueron = contar(lista.map(donde).filter(Boolean))
    .map(([d, personas]) => ({ donde: d, personas }))
    .sort((a, b) => ORDEN.findIndex((o) => a.donde.startsWith(o)) - ORDEN.findIndex((o) => b.donde.startsWith(o)) || b.personas - a.personas)

  return { pasos, errores, seFueron }
}

// Lo del navegador (marcar un paso, la salida) está en `registro-pasos-cliente.js`.
