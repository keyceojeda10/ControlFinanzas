/* ══ SEGUIMIENTO POR FASES (6 dic 2026) ═══════════════════════════════════════
 *
 * Reemplaza la lista «Para atender hoy». Carlos dejó de usarla el 19 nov:
 *   «Se repite todos los mismos días. No hay una tabla que uno sepa en qué fase
 *    está cada cliente. Los mensajes son genéricos… se repiten los clientes. Si
 *    uno los marca y los atiende, en la plataforma esa queda.»
 *
 * Aquí está la lógica pura: la fase de cada negocio, quién sale en «Hoy», qué
 * fecha propone cada resultado y el orden. Los datos los junta
 * `tabla-atender.js`; los mensajes, `mensajes-fase.js`.
 *
 * Las fechas son días de Bogotá en texto «YYYY-MM-DD»: así se comparan como
 * cadenas y no hay hora de por medio.
 */

export const NOMBRE_FASE = {
  vencida: 'Vencida',
  vence_pronto: 'Vence pronto',
  usando: 'Usando',
  probando: 'Probando',
  cargando: 'Cargando',
  sin_cargar: 'Sin cargar',
  perdida: 'Perdida',
  pago: 'Pagó',
}

/** El orden del embudo: el de la tabla y el del contador. */
export const FASES = ['vencida', 'vence_pronto', 'usando', 'probando', 'cargando', 'sin_cargar', 'perdida', 'pago']

export const RESULTADOS = {
  va_a_pagar: 'Va a pagar',
  caro: 'Le parece caro',
  sin_tiempo: 'No ha tenido tiempo',
  cuaderno: 'Sigue con el cuaderno',
  no_sirvio: 'No le sirvió algo',
  no_contesto: 'No contestó',
  no_interesa: 'No le interesa',
}
/** Los de la lista vieja, para leer el historial. Ya no se marcan. */
export const RESULTADOS_VIEJOS = { hable: 'Habló', pago: 'Pagó' }

const DIA = 86400000

/** «YYYY-MM-DD» + n días, sin husos: la fecha se trata como día puro. */
export function sumarDias(dia, n) {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA).toISOString().slice(0, 10)
}

/** Días de `a` a `b` (b − a), los dos «YYYY-MM-DD». */
export function diasEntre(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DIA)
}

/**
 * La fase, calculada de los datos. Gana la primera que cumpla:
 * Pagó → Perdida → Vencida → Vence pronto → Usando → Probando → Cargando → Sin cargar.
 */
export function faseDe({ pago, clientes, diasCobro, diasParaVencer, noLeInteresa, noContestoSeguidos }) {
  if (pago) return 'pago'
  if (noLeInteresa || noContestoSeguidos >= 3) return 'perdida'
  if (diasParaVencer != null && diasParaVencer < 0) return diasParaVencer >= -14 ? 'vencida' : 'perdida'
  const usando = diasCobro >= 3
  const probando = !usando && clientes >= 6
  if ((usando || probando) && diasParaVencer != null && diasParaVencer <= 3) return 'vence_pronto'
  if (usando) return 'usando'
  if (probando) return 'probando'
  return clientes >= 1 ? 'cargando' : 'sin_cargar'
}

/** «Vencida que usó»: cobró algún día o cargó en serio (6+ clientes). */
export const usoLaApp = ({ clientes, diasCobro }) => diasCobro >= 1 || clientes >= 6

/** ¿Puede salir en «Hoy»? El resto solo se ve en «Todos». */
export function elegible({ fase, clientes, diasCobro, diasDesdeRegistro }) {
  switch (fase) {
    case 'vencida': return usoLaApp({ clientes, diasCobro })
    case 'vence_pronto':
    case 'usando':
    case 'probando': return true
    case 'cargando': return diasDesdeRegistro <= 5
    case 'sin_cargar': return diasDesdeRegistro <= 2
    default: return false
  }
}

const ESPERA_POR_FASE = { vencida: 1, vence_pronto: 1, usando: 2, probando: 2, cargando: 3, sin_cargar: 3 }

/** El próximo contacto que se propone al marcar un resultado. Se puede cambiar. */
export function proximoPropuesto({ fase, resultado = null, fechaPromesa = null, hoy }) {
  if (resultado === 'no_interesa') return null
  if (resultado === 'no_contesto') return sumarDias(hoy, 1)
  if (resultado === 'va_a_pagar' && fechaPromesa) return sumarDias(fechaPromesa, 1)
  return sumarDias(hoy, ESPERA_POR_FASE[fase] ?? 2)
}

const leer = (m) => { try { return JSON.parse(m || '{}') ?? {} } catch { return {} } }

/**
 * Lo que se le hizo a un negocio, a partir de sus eventos `atencion_seguimiento`
 * en orden de llegada. Los de la lista vieja no traen `tipo`: son resultados.
 */
export function historialDe(eventos) {
  const lista = [...eventos].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
  let ultimo = null
  let intento = null
  let noContestoSeguidos = 0
  const variantesUsadas = []
  const contactos = []
  for (const e of lista) {
    const m = leer(e.metadata)
    const cuando = new Date(e.createdAt)
    if (m.tipo === 'intento') {
      intento = { cuando, fase: m.fase ?? null, variante: m.variante ?? null, quien: m.quien ?? null }
      if (m.variante) variantesUsadas.push(m.variante)
      continue
    }
    if (!m.resultado) continue
    ultimo = {
      cuando, resultado: m.resultado, fase: m.fase ?? null, nota: m.nota ?? null,
      proximo: m.proximo ?? null, fechaPromesa: m.fechaPromesa ?? null, quien: m.quien ?? null,
    }
    contactos.push(ultimo)
    noContestoSeguidos = m.resultado === 'no_contesto' ? noContestoSeguidos + 1 : 0
    if (intento && intento.cuando <= cuando) intento = null
  }
  return {
    ultimo,
    proximo: ultimo?.proximo ?? null,
    intentoPendiente: intento,
    noContestoSeguidos,
    noLeInteresa: ultimo?.resultado === 'no_interesa',
    variantesUsadas,
    contactos: contactos.reverse(),
  }
}

/** ¿Sale en «Hoy»? Lo atendido sale y no vuelve hasta su fecha, salvo que cambie de fase. */
export function enHoy(fila, hoy) {
  if (!elegible(fila)) return false
  const h = fila.historial ?? {}
  if (h.intentoPendiente) return true
  if (!h.ultimo) return true
  if (h.ultimo.fase !== fila.fase) return true
  return !h.proximo || h.proximo <= hoy
}

const ORDEN = ['vencida', 'vence_pronto', 'usando', 'probando', 'cargando', 'sin_cargar']

/** Primero lo que se puede atender, en el orden del embudo; dentro, más días cobrando primero. */
export function ordenarFilas(filas) {
  const rango = (f) => (elegible(f) ? ORDEN.indexOf(f.fase) : 10 + FASES.indexOf(f.fase))
  return [...filas].sort((a, b) =>
    rango(a) - rango(b)
    || b.diasCobro - a.diasCobro
    || b.clientes - a.clientes
    || a.diasDesdeRegistro - b.diasDesdeRegistro)
}

export function contarPorFase(filas) {
  const c = Object.fromEntries(FASES.map((f) => [f, 0]))
  for (const f of filas) if (f.fase in c) c[f.fase]++
  return c
}

/** Los últimos 14 días que terminan hoy: si entró a la app y si cobró. */
export function tiraDe({ entro = [], cobro = [], hoy }) {
  const e = new Set(entro)
  const c = new Set(cobro)
  return Array.from({ length: 14 }, (_, i) => {
    const dia = sumarDias(hoy, i - 13)
    return { dia, entro: e.has(dia), cobro: c.has(dia) }
  })
}

const telDe = (t) => String(t ?? '').replace(/\D/g, '').slice(-10)

/**
 * Una fila por PERSONA, no por cuenta: quien se registró dos veces con el mismo
 * teléfono recibiría dos WhatsApp (medido el 7 dic 2026: «El socio», dos
 * cuentas del mismo número). Sale la cuenta más avanzada, o la que pagó si
 * alguna pagó; las demás se cuentan en `otrasCuentas`. Devuelve en orden.
 */
export function unaPorPersona(filas) {
  const ordenadas = ordenarFilas(filas)
  const porTel = new Map()
  for (const f of ordenadas) {
    const t = telDe(f.telefono)
    if (t.length !== 10) continue
    const ya = porTel.get(t)
    if (!ya || (f.fase === 'pago' && ya.fase !== 'pago')) porTel.set(t, f)
  }
  const fuera = new Set()
  const conteo = new Map()
  for (const f of ordenadas) {
    const t = telDe(f.telefono)
    if (t.length !== 10) continue
    conteo.set(t, (conteo.get(t) ?? 0) + 1)
    if (porTel.get(t) !== f) fuera.add(f)
  }
  return ordenadas.filter((f) => !fuera.has(f)).map((f) => {
    const n = conteo.get(telDe(f.telefono)) ?? 1
    return n > 1 ? { ...f, otrasCuentas: n - 1 } : f
  })
}
