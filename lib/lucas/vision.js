/* ══ VISIÓN Y RESPALDO DE LUCAS CON GEMINI ════════════════════════════════════
 *
 * 1. `analizarImagenesParaLucas`: lee capturas de pantalla de la app (caja en
 *    negativo, errores como WN06, préstamos duplicados) y comprobantes de pago
 *    (Nequi, Bancolombia, Daviplata) en 1-2 s con Gemini 2.5 Flash para que
 *    Lucas vea exactamente lo que el dueño le muestra — sin tener que escribir
 *    nada a soporte por WhatsApp.
 * 2. `fallbackGeminiConHerramientas`: reemplaza el respaldo viejo de Claude
 *    (que en producción estaba sin créditos: 400 credit balance is too low)
 *    usando GEMINI_API_KEYS con rotación automática.
 */

const GEMINI_MODEL = 'gemini-2.5-flash'
const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
let keyIndex = 0

function getKeys() {
  return (process.env.GEMINI_API_KEYS || '')
    .split(',')
    .map((k) => k.trim().replace(/^"|"$/g, ''))
    .filter(Boolean)
}

function nextKey(keys) {
  if (!keys.length) return null
  const k = keys[keyIndex % keys.length]
  keyIndex++
  return k
}

export function visionDisponible() {
  return getKeys().length > 0
}

async function fetchGemini(body, { timeoutMs = 30000 } = {}) {
  const keys = getKeys()
  if (!keys.length) throw new Error('GEMINI_API_KEYS no configuradas')

  let lastErr = null
  for (let intento = 0; intento < Math.min(keys.length, 3); intento++) {
    const key = nextKey(keys)
    const url = `${BASE_URL}/${GEMINI_MODEL}:generateContent?key=${key}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (res.ok) return res.json()
    const errText = await res.text().catch(() => '')
    lastErr = new Error(`Gemini ${res.status}: ${errText.slice(0, 180)}`)
    if (res.status !== 429 && res.status !== 403 && res.status < 500) break
  }
  throw lastErr || new Error('Error consultando Gemini')
}

/** Normaliza una imagen `{ dataUrl }` o `{ mimeType, data }` a `{ mimeType, data }`. */
export function normalizarImagenBase64(img) {
  if (!img) return null
  if (typeof img === 'string' && img.startsWith('data:image/')) {
    const m = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(img)
    if (!m) return null
    return { mimeType: m[1].toLowerCase(), data: m[2] }
  }
  if (img.dataUrl && typeof img.dataUrl === 'string') {
    return normalizarImagenBase64(img.dataUrl)
  }
  if (img.mimeType && img.data && /^image\//i.test(img.mimeType)) {
    return { mimeType: String(img.mimeType).toLowerCase(), data: String(img.data) }
  }
  return null
}

/**
 * Extrae hechos exactos de 1 a 3 imágenes (captura de Control Finanzas,
 * comprobante Nequi/Bancolombia/Daviplata, nota de cuaderno) para inyectarlos
 * en la conversación de Lucas.
 */
export async function analizarImagenesParaLucas({ imagenes = [], mensajeUsuario = '' }) {
  const validas = (Array.isArray(imagenes) ? imagenes : [])
    .map(normalizarImagenBase64)
    .filter(Boolean)
    .slice(0, 3)

  if (!validas.length || !visionDisponible()) return null

  const systemPrompt = [
    'Eres los ojos de Lucas, asistente de la app Control Finanzas (cartera y préstamos en Colombia/LATAM).',
    'Analiza las imágenes que adjuntó el usuario y extrae SOLO hechos objetivos en español conciso:',
    '1) TIPO: captura_app | comprobante_pago | cuaderno_cartera | error_pantalla | otro',
    '2) DATOS VISIBLES: cifras exactas con signo (ej. -$20.882.700, $21.000.000), nombres de cuentas (Bancolombia, Nequi, Daviplata, Efectivo), nombres de clientes, fechas, montos, códigos de error (ej. WN06) o estado de la pantalla.',
    '3) QUÉ MUESTRA: resumen en 1-2 frases de qué problema o comprobante está enseñando el usuario.',
    'Nunca inventes cifras que no se lean claramente. Si una cifra está borrosa, dilo.',
  ].join('\n')

  const parts = validas.map((im) => ({
    inlineData: { mimeType: im.mimeType, data: im.data },
  }))
  parts.push({
    text: mensajeUsuario?.trim()
      ? `El usuario escribió/dijo junto con la imagen: "${mensajeUsuario.trim()}"`
      : 'El usuario adjuntó esta imagen sin texto. Describe qué muestra y extrae todas las cifras/datos relevantes.',
  })

  try {
    const data = await fetchGemini({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        maxOutputTokens: 600,
        temperature: 0.1,
        thinkingConfig: { thinkingBudget: 0 },
      },
    }, { timeoutMs: 25000 })

    const texto = (data.candidates?.[0]?.content?.parts || [])
      .filter((p) => p.text)
      .map((p) => p.text)
      .join('')
      .trim()

    return texto || null
  } catch (e) {
    console.error('[lucas/vision] fallo analizando imagen:', e?.message || e)
    return null
  }
}

/** Limpia un JSON Schema para cumplir las restricciones de Gemini FunctionDeclaration. */
function limpiarSchemaGemini(schema) {
  if (!schema || typeof schema !== 'object') return { type: 'STRING' }
  const out = {}
  if (schema.type) out.type = String(schema.type).toUpperCase()
  if (schema.description) out.description = String(schema.description).slice(0, 500)
  if (Array.isArray(schema.enum) && schema.enum.length) out.enum = schema.enum.map(String)
  if (schema.properties && typeof schema.properties === 'object') {
    out.properties = {}
    for (const [k, v] of Object.entries(schema.properties)) {
      out.properties[k] = limpiarSchemaGemini(v)
    }
  }
  if (Array.isArray(schema.required) && schema.required.length) {
    out.required = schema.required
  }
  if (schema.items) {
    out.items = limpiarSchemaGemini(schema.items)
  }
  return out
}

/**
 * Respaldo resiliente con Gemini 2.5 Flash cuando DeepSeek falla o no devuelve
 * respuesta utilizable. Compatible con el formato `{ textContent, toolCalls }`
 * que espera `correrBucle`.
 */
export async function fallbackGeminiConHerramientas(messages = [], tools = []) {
  if (!visionDisponible()) return null

  let system = ''
  const contents = []
  const callNames = new Map()

  for (const m of messages) {
    if (m.role === 'system') {
      system = String(m.content || '')
      continue
    }
    if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length) {
      const parts = []
      if (m.content) parts.push({ text: String(m.content) })
      for (const tc of m.tool_calls) {
        let args = {}
        try { args = JSON.parse(tc.function?.arguments || '{}') } catch {}
        const name = tc.function?.name || ''
        if (tc.id && name) callNames.set(tc.id, name)
        if (name) parts.push({ functionCall: { name, args } })
      }
      if (parts.length) contents.push({ role: 'model', parts })
      continue
    }
    if (m.role === 'tool') {
      const name = callNames.get(m.tool_call_id) || 'consulta'
      let resp = { resultado: String(m.content || '') }
      try {
        const parsed = JSON.parse(m.content)
        resp = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : { resultado: parsed }
      } catch {}
      contents.push({
        role: 'user',
        parts: [{ functionResponse: { name, response: resp } }],
      })
      continue
    }
    const role = m.role === 'assistant' ? 'model' : 'user'
    const text = String(m.content || '').trim()
    if (text) contents.push({ role, parts: [{ text }] })
  }

  const declarations = (tools || []).map((t) => ({
    name: t.function.name,
    description: String(t.function.description || '').slice(0, 500),
    parameters: limpiarSchemaGemini(t.function.parameters),
  }))

  const body = {
    system_instruction: { parts: [{ text: system }] },
    contents,
    ...(declarations.length ? { tools: [{ functionDeclarations: declarations }] } : {}),
    generationConfig: {
      maxOutputTokens: 1024,
      temperature: 0.2,
      thinkingConfig: { thinkingBudget: 0 },
    },
  }

  const data = await fetchGemini(body, { timeoutMs: 30000 })
  const parts = data.candidates?.[0]?.content?.parts || []
  const textContent = parts.filter((p) => p.text).map((p) => p.text).join('').trim()
  const toolCalls = parts
    .filter((p) => p.functionCall?.name)
    .map((p, idx) => ({
      id: `gem_${Date.now()}_${idx}`,
      name: p.functionCall.name,
      input: p.functionCall.args || {},
    }))

  return { textContent, toolCalls }
}
