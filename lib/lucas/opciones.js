/* ══ LUCAS PREGUNTA CON BOTONES ════════════════════════════════════════════════
 *
 * Carlos, 5 dic 2026: «¿le puede dar como unas tarjetas o unos botones para que
 * seleccione el modo de interés?… u otras opciones en cualquier otro proceso».
 *
 * Bajo la pregunta de Lucas salen botones; tocar uno le contesta con ese texto.
 * Donde hay una fuente de verdad, las opciones salen de ella y no del modelo:
 *   · `modo`:   la receta más usada del negocio («Como siempre») y los modos;
 *   · `cuenta`: Efectivo y las cuentas activas del negocio;
 *   · `libre`:  las arma el modelo con lo que consultó (cuál cliente, cuál
 *               préstamo…). Se acotan y se les quitan los ids.
 * Spec 2026-12-05-lucas-opciones-y-fichas-design, Task 18.
 */
import { etiquetaModo, sufijoTasa } from '@/lib/dinero/modos'

const MODOS = ['fijo', 'unico', 'solo_interes', 'saldo', 'manual']
const QUE_ES = {
  fijo: 'El % es por mes; cuota pareja',
  unico: 'El % se cobra una sola vez sobre todo el préstamo',
  solo_interes: 'Paga el interés en cada cobro y el capital al final',
  saldo: 'El % por mes sobre lo que aún debe',
  manual: 'Tú pones la cuota',
}
const FRECUENCIA = { diario: 'cobro diario', semanal: 'cobro semanal', quincenal: 'cobro quincenal', mensual: 'cobro mensual' }
const MAX_TEXTO = 60
const MAX_DETALLE = 90

/** Sin ids de la base: ni «[id:…]» ni un cuid suelto. El usuario no los ve nunca. */
function limpio(t, max) {
  return String(t ?? '')
    .replace(/\[(?:p?id|pid):[^\]]*\]/gi, '')
    .replace(/\bc[a-z0-9]{20,}\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim()
}

function deReceta(r) {
  const suf = sufijoTasa(r.modo)
  return [
    etiquetaModo(r.modo),
    suf ? `${r.tasa} % ${suf}` : 'cuota que pones tú',
    FRECUENCIA[r.frecuencia] ?? r.frecuencia,
    r.sinPlazo ? 'sin plazo' : `${r.diasPlazo} días`,
    ...(r.seguro ? ['con seguro'] : []),
  ]
}

/**
 * @param {{ tipo:'modo'|'cuenta'|'libre', pregunta:string, opciones?:Array<{texto:string, detalle?:string}> }} input
 * @param {{ comoPresta?: { recetas: object[] }, cuentas?: Array<{nombre:string}> }} datos
 * @returns {{ ok:true, pregunta:string, opciones:Array<{texto:string, detalle:string|null, responde:string}> } | { ok:false, error:string }}
 */
export function armarOpciones(input = {}, datos = {}) {
  const pregunta = limpio(input.pregunta, 160)
  let opciones = []

  if (input.tipo === 'modo') {
    const r = datos.comoPresta?.recetas?.[0]
    if (r) {
      const partes = deReceta(r)
      opciones.push({ texto: 'Como siempre', detalle: partes.join(' · '), responde: `Como siempre: ${partes.join(', ')}` })
    }
    for (const m of MODOS) opciones.push({ texto: etiquetaModo(m), detalle: QUE_ES[m], responde: `Modo ${etiquetaModo(m)}` })
  } else if (input.tipo === 'cuenta') {
    const nombres = ['Efectivo', ...(datos.cuentas ?? []).map((c) => limpio(c?.nombre, MAX_TEXTO)).filter((n) => n && n.toLowerCase() !== 'efectivo')]
    opciones = nombres.slice(0, 6).map((n) => ({ texto: n, detalle: null, responde: `Sale de ${n}` }))
  } else if (input.tipo === 'libre') {
    const crudas = Array.isArray(input.opciones) ? input.opciones : []
    if (crudas.length < 2 || crudas.length > 6) return { ok: false, error: 'Van de 2 a 6 opciones.' }
    opciones = crudas.map((o) => {
      const texto = limpio(o?.texto, MAX_TEXTO)
      const detalle = limpio(o?.detalle, MAX_DETALLE) || null
      return { texto, detalle, responde: detalle ? `${texto} (${detalle})` : texto }
    }).filter((o) => o.texto)
    if (opciones.length < 2) return { ok: false, error: 'Van de 2 a 6 opciones, con texto.' }
  } else {
    return { ok: false, error: 'tipo es modo, cuenta o libre.' }
  }

  if (opciones.length < 2) return { ok: false, error: 'No hay entre qué escoger.' }
  return { ok: true, pregunta, opciones }
}
