import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import OpenAI from 'openai'
import Anthropic from '@anthropic-ai/sdk'
import { buildContexto, buildSystemPrompt, buildContextoCobrador, buildSystemPromptCobrador, detectQueryComplexity } from '@/lib/asistente'
import { sinEmojis } from '@/lib/asistente-voz'
import { getAsistenteLimiter } from '@/lib/rate-limit'
import { cupoLucas, usadosHoy, anotarMensaje } from '@/lib/lucas/cupo'
import { enPrueba } from '@/lib/adicionales'
import { herramientasPara, entrada } from '@/lib/lucas/catalogo'
import { correrBucle, preguntaPorUnPago } from '@/lib/lucas/bucle'
import { crearConsultor } from '@/lib/lucas/consultar'
import { tarjetaGenerica, sinLoQuePideLaTarjeta } from '@/lib/lucas/tarjeta'
import { origenInterno, llamarRuta } from '@/lib/lucas/llamar'
import { ensayarPrestamo, tarjetaDePrestamo, esDelCuaderno, modoDicho, SIN_MODO, cuentaDicha, SIN_CUENTA, cuotaDicha, revisarCuotaDicha } from '@/lib/lucas/crear-prestamo'
import { metaDelMensaje } from '@/lib/lucas/medir'
import { resumenDeCarga } from '@/lib/lucas/cartera'
import { filasPendientes, archivosDe } from '@/lib/carga-asesor/solicitud'
import { filasParaLote, problemasPorArchivo } from '@/lib/carga-asesor/al-lote'
import { calcularPrestamo } from '@/lib/calculos'
import { prisma } from '@/lib/prisma'
import { exigeNivelReportes } from '@/lib/plan-servidor'
import { contextoDeLucas } from '@/lib/lucas/contexto'
import { mencionAmbigua } from '@/lib/lucas/ambiguo'
import { getLocalDateStr, getUtcOffset } from '@/lib/i18n'
import { obtenerMemorias, extraerYGuardarMemoria } from '@/lib/asistente-memoria'
import { analizarImagenesParaLucas, fallbackGeminiConHerramientas } from '@/lib/lucas/vision'
import { getSaldosPorCuenta } from '@/lib/capital'
import { planearCuadreCuentas } from '@/lib/dinero/cuadrar-cuentas'
import { urlSoporteWhatsApp } from '@/lib/lucas/soporte-whatsapp'

export const dynamic = 'force-dynamic'

let _deepseek = null
function getDeepSeek() {
  if (!_deepseek) {
    if (!process.env.DEEPSEEK_API_KEY) {
      throw new Error('DEEPSEEK_API_KEY no está configurada')
    }
    _deepseek = new OpenAI({
      apiKey: process.env.DEEPSEEK_API_KEY,
      baseURL: 'https://api.deepseek.com',
    })
  }
  return _deepseek
}

let _anthropic = null
function getAnthropic() {
  if (!_anthropic && process.env.ANTHROPIC_API_KEY) {
    _anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  }
  return _anthropic
}

// Convierte herramientas formato OpenAI/DeepSeek a formato Anthropic
function toolsToAnthropic(tools) {
  return (tools || []).map(t => ({
    name: t.function.name,
    description: t.function.description,
    input_schema: t.function.parameters,
  }))
}

// Tool extra solo para el fallback de Claude: permite responder con texto
// (pregunta de aclaracion, etc.) de forma estructurada en vez de plain text,
// para que SIEMPRE obtengamos un resultado utilizable.
const RESPOND_TEXT_TOOL = {
  name: 'respond_text',
  description: 'Responde al usuario con un mensaje de texto (pregunta de aclaración, confirmación, explicación). Úsalo cuando no corresponda ejecutar ninguna acción todavía.',
  input_schema: {
    type: 'object',
    properties: {
      mensaje: { type: 'string', description: 'Mensaje para el usuario' },
    },
    required: ['mensaje'],
  },
}

// Convierte el array de mensajes (formato OpenAI, incluyendo tool_calls/tool
// results) a formato Anthropic: separa el system prompt y reescribe los
// bloques tool_calls/tool en tool_use/tool_result.
function messagesToAnthropic(messages) {
  let system = ''
  const out = []
  for (const m of messages) {
    if (m.role === 'system') {
      system = m.content
      continue
    }
    if (m.role === 'assistant' && m.tool_calls) {
      const content = []
      if (m.content) content.push({ type: 'text', text: m.content })
      for (const tc of m.tool_calls) {
        let input = {}
        try { input = JSON.parse(tc.function.arguments) } catch {}
        content.push({ type: 'tool_use', id: tc.id, name: tc.function.name, input })
      }
      out.push({ role: 'assistant', content })
      continue
    }
    if (m.role === 'tool') {
      out.push({
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: m.tool_call_id, content: m.content }],
      })
      continue
    }
    out.push({ role: m.role, content: m.content })
  }
  return { system, messages: out }
}

// Fallback a Claude cuando DeepSeek no devuelve nada utilizable (segunda
// llamada post-lookup). tool_choice:'auto' + RESPOND_TEXT_TOOL garantiza que
// SIEMPRE haya un tool_use de vuelta (accion propuesta o mensaje de texto).
async function fallbackClaude(messages, tools) {
  const anthropic = getAnthropic()
  if (!anthropic) return null

  const { system, messages: anthMessages } = messagesToAnthropic(messages)

  const resp = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1024,
    system,
    tools: [...toolsToAnthropic(tools), RESPOND_TEXT_TOOL],
    tool_choice: { type: 'auto' },
    messages: anthMessages,
  })

  const toolUse = resp.content.find(b => b.type === 'tool_use')
  const text = resp.content.filter(b => b.type === 'text').map(b => b.text).join('').trim()

  if (toolUse?.name === 'respond_text') {
    return { textContent: String(toolUse.input?.mensaje || text || ''), toolCalls: [] }
  }
  if (toolUse) {
    return { textContent: text, toolCalls: [{ id: toolUse.id, name: toolUse.name, input: toolUse.input }] }
  }
  return { textContent: text, toolCalls: [] }
}

// Respaldo resiliente: primero Gemini 2.5 Flash (con rotación de GEMINI_API_KEYS);
// solo cae a Claude si Gemini no está configurado.
async function fallbackResiliente(messages, tools) {
  try {
    const g = await fallbackGeminiConHerramientas(messages, tools)
    if (g && (g.textContent || g.toolCalls?.length)) return g
  } catch (e) {
    console.warn('[asistente] fallback Gemini falló:', e?.message || e)
  }
  return fallbackClaude(messages, tools).catch((e) => {
    console.warn('[asistente] fallback Claude falló:', e?.message || e)
    return null
  })
}

async function tarjetaDeCuadreCuentas(input, orgId) {
  const fmt = (n) => {
    const v = Math.round(Number(n) || 0)
    return v < 0 ? `-$${Math.abs(v).toLocaleString('es-CO')}` : `$${v.toLocaleString('es-CO')}`
  }
  const [cap, cuentasActuales] = await Promise.all([
    prisma.capital.findUnique({ where: { organizationId: orgId }, select: { saldo: true } }),
    getSaldosPorCuenta(prisma, orgId),
  ])
  const plan = planearCuadreCuentas({
    saldoActual: cap?.saldo ?? 0,
    cuentasActuales,
    objetivos: (input.cuentas ?? []).map((c) => ({ cuenta: c.cuenta, monto: c.monto })),
    restoEnCero: Boolean(input.restoEnCero),
  })
  const fields = [
    { label: 'Disponible total', value: `${fmt(plan.totalAntes)} → ${fmt(plan.totalDespues)}` },
    ...plan.filas
      .filter((f) => f.antes !== f.despues || f.despues > 0)
      .map((f) => ({ label: f.nombre, value: `${fmt(f.antes)} → ${fmt(f.despues)}` })),
    { label: 'Préstamos y ganancias', value: 'Quedan intactos' },
  ]
  return { titulo: 'Cuadrar capital y cuentas', fields, color: 'success' }
}
// Build the displayData object shown in the confirmation card
async function buildDisplayData(toolName, input, orgId, { esDueno = false, orgNombre = '', orgPlan = '', userEmail = '', rol = '', disponible = null, enLaCalle = null } = {}) {
  const fmt = (n) => `$${Math.round(n || 0).toLocaleString('es-CO')}`

  switch (toolName) {
    case 'create_client': {
      return {
        fields: [
          { label: 'Nombre', value: input.nombre },
          ...(input.cedula ? [{ label: 'Cédula', value: input.cedula }] : []),
          ...(input.telefono ? [{ label: 'Teléfono', value: input.telefono }] : []),
          ...(input.rutaNombre ? [{ label: 'Ruta', value: input.rutaNombre }] : []),
          ...(input.direccion ? [{ label: 'Dirección', value: input.direccion }] : []),
        ],
        titulo: 'Crear cliente',
        color: 'info',
      }
    }
    case 'create_loan': {
      const hoy = getLocalDateStr() // hoy en el país, no en UTC: desde las 7 p. m. de Bogotá eso ya era mañana (22 nov 2026)
      const calc = calcularPrestamo({
        montoPrestado: input.montoPrestado,
        tasaInteres: input.tasaInteres,
        diasPlazo: input.diasPlazo,
        fechaInicio: input.fechaInicio || hoy,
        frecuencia: input.frecuencia,
      })
      const fechaFin = calc.fechaFin
        ? new Date(calc.fechaFin).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
        : '—'
      const frecLabels = { diario: 'Diario', semanal: 'Semanal', quincenal: 'Quincenal', mensual: 'Mensual' }
      return {
        fields: [
          { label: 'Cliente', value: input.clienteNombre },
          { label: 'Monto prestado', value: fmt(input.montoPrestado) },
          { label: 'Tasa de interés', value: `${input.tasaInteres}% mensual` },
          { label: 'Plazo', value: `${input.diasPlazo} días (hasta ${fechaFin})` },
          { label: 'Total a pagar', value: fmt(calc.totalAPagar) },
          { label: 'Cuota', value: `${fmt(calc.cuotaDiaria)} ${frecLabels[input.frecuencia] || ''}` },
          { label: 'Frecuencia', value: frecLabels[input.frecuencia] || input.frecuencia },
        ],
        titulo: 'Crear préstamo',
        color: 'success',
      }
    }
    case 'create_route': {
      return {
        fields: [
          { label: 'Nombre', value: input.nombre },
          ...(input.cobradorNombre ? [{ label: 'Cobrador', value: input.cobradorNombre }] : []),
        ],
        titulo: 'Crear ruta',
        color: 'info',
      }
    }
    case 'assign_clients_to_route': {
      return {
        fields: [
          { label: 'Clientes', value: `${input.clienteCount} clientes` },
          { label: 'Ruta destino', value: input.rutaNombre },
          ...(input.forzar ? [{ label: 'Nota', value: 'Moverá clientes de otras rutas' }] : []),
        ],
        titulo: 'Asignar clientes a ruta',
        color: 'warning',
      }
    }
    case 'adjust_capital': {
      const capital = await prisma.capital.findFirst({
        where: { organizationId: orgId },
        select: { saldo: true },
      })
      const saldoActual = capital?.saldo ?? 0
      const esEntrada = input.tipo === 'inyeccion' || input.tipo === 'capital_inicial'
      const nuevoSaldo = esEntrada ? saldoActual + input.monto : saldoActual - input.monto
      const tipoLabel = input.tipo === 'capital_inicial'
        ? 'Capital inicial'
        : input.tipo === 'inyeccion' ? 'Inyección de capital' : 'Retiro de capital'
      return {
        fields: [
          { label: 'Tipo', value: tipoLabel },
          { label: 'Monto', value: fmt(input.monto) },
          ...(input.cuentaNombre ? [{ label: 'Cuenta', value: input.cuentaNombre }] : []),
          ...(input.descripcion ? [{ label: 'Descripción', value: input.descripcion }] : []),
          { label: 'Saldo actual', value: fmt(saldoActual) },
          { label: 'Saldo después', value: fmt(nuevoSaldo) },
        ],
        titulo: tipoLabel,
        color: esEntrada ? 'success' : 'warning',
      }
    }
    case 'edit_loan': {
      const modeLabels = { extender: 'Extender plazo', corregir: 'Corregir fecha', diaCobro: 'Cambiar día de cobro' }
      const fields = [
        { label: 'Préstamo de', value: input.clienteNombre },
        { label: 'Cambio', value: modeLabels[input.modo] || input.modo },
      ]
      if (input.nuevaFechaFin) {
        fields.push({ label: 'Nueva fecha fin', value: new Date(input.nuevaFechaFin).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) })
      }
      if (input.diasExtra) fields.push({ label: 'Días extra', value: `+${input.diasExtra} días` })
      if (input.diaCobroSemana !== undefined) {
        const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
        fields.push({ label: 'Nuevo día de cobro', value: dias[input.diaCobroSemana] || input.diaCobroSemana })
      }
      if (input.diaCobroMes) fields.push({ label: 'Día de cobro', value: `Día ${input.diaCobroMes} de cada mes` })
      return { fields, titulo: 'Editar préstamo', color: 'info' }
    }
    case 'escalate_support': {
      const origin = process.env.NEXTAUTH_URL ?? 'https://app.control-finanzas.com'
      const waNum = process.env.SOPORTE_WHATSAPP ?? '573011993001'
      return {
        tipo: 'escalation',
        motivo: input.motivo,
        mensaje: input.mensaje,
        whatsappUrl: urlSoporteWhatsApp({
          desdeLucas: true,
          email: userEmail,
          orgNombre,
          orgPlan,
          rol,
          motivo: input.motivo,
          resumen: input.mensaje,
          disponible,
          enLaCalle,
        }, waNum),
        soporteUrl: `${origin}/soporte`,
        planesUrl: input.motivo === 'renovar_plan' ? `${origin}/configuracion/plan` : null,
      }
    }
    case 'register_payment': {
      let saldoActual = null
      let prestamoIdResuelto = input.prestamoId
      try {
        let prestamo = null
        if (prestamoIdResuelto) {
          prestamo = await prisma.prestamo.findFirst({
            where: { id: prestamoIdResuelto, organizationId: orgId, estado: 'activo' },
            select: { id: true, totalAPagar: true, pagos: { select: { montoPagado: true, tipo: true } } },
          })
        }
        if (!prestamo && input.clienteNombre) {
          const palabraClave = input.clienteNombre.split(' ')[0]
          const cliente = await prisma.cliente.findFirst({
            where: {
              organizationId: orgId,
              nombre: { contains: palabraClave },
              prestamos: { some: { estado: 'activo' } },
            },
            select: {
              prestamos: {
                where: { estado: 'activo' },
                select: { id: true, totalAPagar: true, pagos: { select: { montoPagado: true, tipo: true } } },
                take: 1,
              },
            },
          })
          prestamo = cliente?.prestamos?.[0] || null
          if (prestamo) {
            prestamoIdResuelto = prestamo.id
            input.prestamoId = prestamo.id
          }
        }
        if (prestamo) {
          const pagado = (prestamo.pagos ?? [])
            .filter(p => !['recargo', 'descuento'].includes(p.tipo))
            .reduce((acc, p) => acc + p.montoPagado, 0)
          saldoActual = Math.max(0, prestamo.totalAPagar - pagado)
        }
      } catch {}

      const tipoLabel = { completo: 'Pago completo', parcial: 'Pago parcial' }
      const metodoLabel = { efectivo: 'Efectivo', transferencia: 'Transferencia' }
      const fields = [
        { label: 'Cliente', value: input.clienteNombre },
        { label: 'Monto del pago', value: fmt(input.monto) },
        { label: 'Tipo', value: tipoLabel[input.tipo] || input.tipo },
        { label: 'Método', value: metodoLabel[input.metodoPago] || 'Efectivo' },
      ]
      if (input.plataforma) fields.push({ label: 'Plataforma', value: input.plataforma })
      if (saldoActual !== null) {
        fields.push({ label: 'Saldo actual', value: fmt(saldoActual) })
        fields.push({ label: 'Saldo después del pago', value: fmt(Math.max(0, saldoActual - input.monto)) })
      }
      return { fields, titulo: 'Registrar pago', color: 'success' }
    }
    case 'register_expense': {
      const hoy = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Bogota' })
      return {
        fields: [
          { label: 'Descripción', value: input.description },
          { label: 'Monto', value: fmt(input.monto) },
          { label: 'Fecha', value: hoy },
          // El del dueño nace aprobado (acciones-legadas): la tarjeta decía «pendiente» igual.
          ...(esDueno ? [] : [{ label: 'Estado', value: 'Pendiente de aprobación' }]),
        ],
        titulo: 'Registrar gasto',
        color: 'warning',
      }
    }
    default:
      return { fields: [], titulo: toolName, color: 'info' }
  }
}

// Helper: run a DeepSeek streaming chat and collect tool calls
async function runDeepSeekStream(params, controller, enc, emitTokens = true) {
  const stream = await getDeepSeek().chat.completions.create({ ...params, stream: true, stream_options: { include_usage: true } })

  let toolCalls = {} // indexed by tool call index
  let textContent = ''
  let usage = null

  for await (const chunk of stream) {
    if (chunk.usage) usage = chunk.usage
    const delta = chunk.choices?.[0]?.delta
    if (!delta) continue

    // Text tokens — siempre se acumulan en textContent; solo se streamean en
    // vivo al cliente si emitTokens=true.
    if (delta.content) {
      textContent += delta.content
      if (emitTokens) {
        try { controller.enqueue(enc.encode(`data: ${JSON.stringify({ token: delta.content })}\n\n`)) } catch {}
      }
    }

    // Tool call deltas — DeepSeek streams them in parts
    if (delta.tool_calls) {
      for (const tc of delta.tool_calls) {
        const idx = tc.index
        if (!toolCalls[idx]) toolCalls[idx] = { id: '', name: '', arguments: '' }
        if (tc.id) toolCalls[idx].id = tc.id
        if (tc.function?.name) toolCalls[idx].name = tc.function.name
        if (tc.function?.arguments) toolCalls[idx].arguments += tc.function.arguments
      }
    }
  }

  // Parse tool call arguments
  const parsedToolCalls = Object.values(toolCalls).map(tc => {
    let input = {}
    try { input = JSON.parse(tc.arguments) } catch {}
    return { id: tc.id, name: tc.name, input }
  }).filter(tc => tc.name)

  return { textContent, toolCalls: parsedToolCalls, usage }
}

export async function POST(req) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const { rol, organizationId: orgId, plan, rutaIds } = session.user
  const isOwner = rol === 'owner'
  const isCobrador = rol === 'cobrador'

  if (!isOwner && !isCobrador) {
    return NextResponse.json({ error: 'Sin permisos para usar el asistente' }, { status: 403 })
  }

  // Freno anti-ráfaga (por minuto, en memoria): el cupo de verdad es el del día.
  const rl = getAsistenteLimiter(orgId, plan)
  if (!rl.ok) {
    return NextResponse.json({
      error: 'rate_limit',
      message: `Vas muy rápido. Intenta de nuevo en ${rl.retryAfter} segundos.`,
    }, { status: 429 })
  }

  const body = await req.json()
  const { message = '', history = [], images = [] } = body
  const imagenesValidas = Array.isArray(images) ? images.slice(0, 3) : []
  if (!message?.trim() && !imagenesValidas.length) {
    return NextResponse.json({ error: 'Mensaje vacío' }, { status: 400 })
  }

  /* EL CUPO DEL DÍA, POR NEGOCIO (Task 2): Lucas en todos los planes; en la
     prueba, 20. Se cuenta en la base, no en la memoria de una instancia. */
  const country = session.user.country ?? 'co'
  const orgCupo = await prisma.organization.findUnique({ where: { id: orgId }, select: { planDemoHasta: true } })
  const cupo = cupoLucas({ plan, enPrueba: enPrueba(orgCupo) })
  const usados = await usadosHoy(prisma, orgId, country)
  if (usados >= cupo) {
    return NextResponse.json({ error: 'cupo_dia', cupo, plan }, { status: 429 })
  }
  const mensajeAnotado = await anotarMensaje(prisma, { organizationId: orgId, userId: session.user.id, metadata: { rol } })

  const [ctx, memorias] = await Promise.all([
    isOwner
      ? buildContexto(orgId, session.user.country ?? 'co')
      : buildContextoCobrador(orgId, rutaIds ?? [], session.user.id, session.user.country ?? 'co'),
    isOwner ? obtenerMemorias(orgId, session.user.id) : Promise.resolve([]),
  ])

  if (isOwner) ctx.memorias = memorias

  /* LA CARGA DE LA CARTERA EN CURSO (Task 9): en vivo, no del contexto en caché,
     porque mientras se lee cambia a cada momento. Solo cifras: ni nombres ni cédulas. */
  let carga = null
  if (isOwner) {
    try {
      const sol = await prisma.solicitudCarga.findFirst({
        where: { organizationId: orgId, estado: { in: ['recibida', 'leyendo', 'en_revision', 'ayuda', 'importando'] } },
        orderBy: { createdAt: 'desc' },
      })
      if (sol) carga = resumenDeCarga({ filas: filasParaLote(filasPendientes(sol)), problemas: problemasPorArchivo(archivosDe(sol)) }, { estado: sol.estado, archivos: archivosDe(sol) })
    } catch (e) { console.error('[asistente] carga de la cartera:', e?.message) }
  }

  // Abierto desde la ficha de un cliente o un préstamo (Task 19): ya sabe de quién se habla.
  const sobre = contextoDeLucas(body?.contexto)
  const systemPrompt = isOwner
    ? buildSystemPrompt(ctx) + (carga ? `\n\nCARGA DE LA CARTERA EN CURSO (lo que te mandó por aquí o por «Cargar mi cartera»):\n${carga.texto}\nSi pregunta por ella, contesta con esto. Si dice «súbelos», «cárgalos» o «listo», es ESTA carga: tú no la cargas, se revisa y se carga con el botón «Revisar y cargar» de la tarjeta (o en Más → «Cargar mi cartera»); díselo en una frase.` : '')
    : buildSystemPromptCobrador(ctx)
  const promptCompleto = systemPrompt + sobre

  const model = 'deepseek-v4-pro'

  /* Si el usuario adjuntó capturas o comprobantes, Gemini Vision los lee primero
     y le entrega los hechos exactos a Lucas antes de razonar o llamar herramientas. */
  let analisisImagen = null
  if (imagenesValidas.length > 0) {
    analisisImagen = await analizarImagenesParaLucas({
      imagenes: imagenesValidas,
      mensajeUsuario: message,
    })
  }
  const contenidoUsuario = analisisImagen
    ? `${message?.trim() ? `${message.trim()}\n\n` : ''}[IMAGEN ADJUNTA ANALIZADA POR VISIÓN]:\n${analisisImagen}`
    : (message?.trim() || 'El usuario envió una imagen pero no se pudo leer. Pídele que te cuente en una frase qué muestra.')

  // 20 mensajes de memoria (antes 6): una conversación de pasar el cuaderno no cabía.
  const messages = [
    { role: 'system', content: promptCompleto },
    ...history.slice(-20).map(h => ({ role: h.role, content: h.content })),
    { role: 'user', content: contenidoUsuario },
  ]

  const rolLucas = isOwner ? 'owner' : 'cobrador'
  const tools = herramientasPara(isOwner ? 'owner' : 'cobrador')

  const streamParams = {
    model,
    max_tokens: isOwner ? 1500 : 800,
    tools,
    thinking: { type: 'disabled' },
  }

  const hoyNegocio = getLocalDateStr(session.user.country ?? 'co')
  // Los informes que Lucas deja para bajar (Task 12): se emiten al final, después del texto.
  const archivos = []
  // Lo que Lucas deja para aprender (Task 16): video, guía, instalar.
  const ayudas = []
  // Los botones bajo la pregunta (Task 18): si llama dos veces, valen los últimos.
  let opciones = null
  const consultar = crearConsultor({
    origin: origenInterno(),
    cookie: req.headers.get('cookie') || '',
    orgId,
    db: prisma,
    hoy: hoyNegocio,
    offsetHoras: getUtcOffset(session.user.country ?? 'co'),
    // Lo que Lucas no sabe hacer: lo que más vale saber para el siguiente paso.
    rol: rolLucas,
    alAyuda: (a) => ayudas.push(a),
    comoPresta: ctx?.comoPresta,
    alOpciones: (o) => { opciones = o },
    alArchivo: (a) => archivos.push(a),
    puedeNivel: async (n) => !(await exigeNivelReportes(session, n)),
    alNoPoder: (input) => prisma.evento.create({ data: { organizationId: orgId, userId: session.user.id, evento: 'lucas_no_puede', pagina: '/asistente', metadata: JSON.stringify({ pedido: String(input?.pedido ?? '').slice(0, 200), pantalla: String(input?.pantalla ?? '').slice(0, 120) }) } }),
  })

  /* El ensayo de un préstamo (Task 7): antes de anotarlo en el plan, la misma
     ruta que lo va a crear lo valida y lo calcula sin escribir. Si no pasa, el
     modelo ve por qué; si pasa, la tarjeta enseña las cifras del servidor. */
  /* EL MODO NO SE ADIVINA (Carlos, 5 dic 2026): se mira en lo que escribió la
     persona en esta conversación (o el botón de modo que tocó). Sin modo, el
     préstamo no entra al plan y Lucas pregunta con los botones. */
  const loQueDijo = [...history.slice(-10).filter((h) => h.role === 'user').map((h) => h.content), message].join('\n')
  /* La cuota se lee solo en lo último que dijo (6 dic 2026): «Juan paga 20 mil
     diarios» de hace diez mensajes no es la cuota del préstamo de ahora. */
  const loUltimoQueDijo = [...history.slice(-10).filter((h) => h.role === 'user').slice(-2).map((h) => h.content), message].join('\n')
  /* ¿DE CUÁL CLIENTE? (examen ronda 11): si de su nombre la persona solo dijo una
     palabra y hay varios clientes con ella, la tarjeta no sale. Ver lib/lucas/ambiguo. */
  const contarClientes = (palabra) => prisma.cliente.count({ where: { organizationId: orgId, estado: { notIn: ['eliminado'] }, nombre: { contains: palabra } } })
    .then((n) => n)
    .catch(() => 0)
  const ensayar = async (nombre, input) => {
    if (input?.clienteNombre && await mencionAmbigua({ nombre: input.clienteNombre, dijo: loQueDijo, contar: contarClientes })) {
      return { ok: false, error: `Hay varios clientes que se llaman así y no dijo cuál. Pregúntale cuál con ofrecer_opciones (un botón por cliente, con su cédula); no escojas tú.` }
    }
    if (isOwner && nombre === 'cuadrar_caja_por_cuenta') {
      try {
        const [cap, cuentasActuales] = await Promise.all([
          prisma.capital.findUnique({ where: { organizationId: orgId }, select: { saldo: true } }),
          getSaldosPorCuenta(prisma, orgId),
        ])
        planearCuadreCuentas({
          saldoActual: cap?.saldo ?? 0,
          cuentasActuales,
          objetivos: (input?.cuentas ?? []).map((c) => ({ cuenta: c.cuenta, monto: c.monto })),
          restoEnCero: Boolean(input?.restoEnCero),
        })
        return { ok: true }
      } catch (e) {
        return { ok: false, error: `No pude armar el cuadre (${e?.message || 'datos inválidos'}). Consulta plata_por_cuenta para usar los ids reales de las cuentas y montos >= 0.` }
      }
    }
    if (isOwner && nombre === 'eliminar_prestamo_duplicado') {
      const p = await prisma.prestamo.findFirst({
        where: { id: String(input?.prestamoId ?? ''), organizationId: orgId },
        select: {
          id: true,
          createdAt: true,
          pagos: { where: { tipo: { notIn: ['recargo', 'descuento'] } }, select: { id: true } },
        },
      })
      if (!p) return { ok: false, error: 'Ese préstamo no existe en tu negocio.' }
      const horas = (Date.now() - new Date(p.createdAt).getTime()) / 3600000
      if ((p.pagos?.length ?? 0) > 0 || horas > 48) {
        return { ok: false, error: 'Por seguridad, por chat solo se borran préstamos recientes (menos de 48 horas) y sin pagos registrados. Usa no_puedo indicando Clientes → ficha del préstamo → Eliminar.' }
      }
      return { ok: true }
    }
    if (!(isOwner && nombre === 'crear_prestamo')) return null
    if (!modoDicho(loQueDijo) && cuotaDicha(loUltimoQueDijo) === null) return { ok: false, error: SIN_MODO }
    /* DE DÓNDE SALE LA PLATA (Carlos, 5 dic 2026): con varias cuentas no se
       adivina. Un préstamo del cuaderno no saca plata hoy: no se pregunta. */
    if (!esDelCuaderno(input, hoyNegocio)) {
      const cuentas = (await prisma.metodoPago.findMany({ where: { organizationId: orgId, activo: true }, select: { nombre: true } }).catch(() => [])).map((c) => c.nombre)
      if (cuentas.length && !cuentaDicha(loQueDijo, cuentas)) return { ok: false, error: SIN_CUENTA }
    }
    const r = await ensayarPrestamo(input, { hoy: hoyNegocio, llamar: (q) => llamarRuta({ origin: origenInterno(), cookie: req.headers.get('cookie') || '' }, q) })
    /* LA CUOTA DICHA (6 dic 2026): si dijo «6 cuotas de 100 mil», la tarjeta no
       sale con otra cuota. Ver revisarCuotaDicha. */
    if (r?.ok) {
      const error = revisarCuotaDicha({ dijo: loUltimoQueDijo, ensayo: r.ensayo })
      if (error) return { ok: false, error }
    }
    return r
  }

  const readable = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder()
      let closed = false
      const safeEnqueue = (data) => { if (!closed) try { controller.enqueue(data) } catch {} }
      const safeClose = () => { if (!closed) { closed = true; try { controller.close() } catch {} } }
      const emitir = (obj) => safeEnqueue(enc.encode(`data: ${JSON.stringify(obj)}\n\n`))

      try {
        emitir({ type: 'status', text: 'Pensando...' })

        /* EL BUCLE (Task 4): hasta 5 vueltas; las consultas se ejecutan, las
           escrituras se juntan en un plan que la persona confirma. */
        const r = await correrBucle({
          mensajes: messages,
          llamarModelo: ({ mensajes, tool_choice }) =>
            runDeepSeekStream({ ...streamParams, messages: mensajes, tool_choice }, controller, enc, false),
          ejecutarConsulta: consultar,
          emitir,
          respaldo: (mensajes) => fallbackResiliente(mensajes, tools),
          ensayar,
          exigirConsulta: preguntaPorUnPago(message),
        })

        if (r.tipo === 'plan') {
          const pasos = await Promise.all(r.pasos.map(async (p) => {
            const e = entrada(p.tool)
            if (p.tool === 'crear_prestamo') {
              return { tool: p.tool, input: p.input, displayData: tarjetaDePrestamo(p.input, p.ensayo, hoyNegocio), delCuaderno: esDelCuaderno(p.input, hoyNegocio) }
            }
            if (p.tool === 'cuadrar_caja_por_cuenta') {
              return { tool: p.tool, input: p.input, displayData: await tarjetaDeCuadreCuentas(p.input, orgId) }
            }
            /* Lo que se escribe en la tarjeta (la contraseña de un cobrador) no viaja en
               la propuesta: si el modelo lo puso, no se muestra ni se guarda. */
            const input = sinLoQuePideLaTarjeta(e, p.input)
            const displayData = e?.legada
              ? await buildDisplayData(p.tool, input, orgId, { esDueno: isOwner, orgNombre: ctx?.org?.nombre ?? '', orgPlan: plan, userEmail: session.user.email ?? '', rol: rolLucas, disponible: isOwner ? (ctx?.kpis?.capitalDisponible ?? null) : null, enLaCalle: isOwner ? (ctx?.kpis?.capitalEnCalle ?? null) : null })
              : tarjetaGenerica(e, input)
            return { tool: p.tool, input, displayData }
          }))
          /* Un préstamo del cuaderno va a la tarjeta del plan aunque sea uno: ella
             pregunta la plata de hoy. Y lo que pide algo en la tarjeta, también:
             solo ella sabe pedirlo. */
          if (pasos.length === 1 && !pasos[0].delCuaderno && !pasos[0].displayData?.pide) {
            emitir({ type: 'action_proposal', tool: pasos[0].tool, input: pasos[0].input, displayData: pasos[0].displayData })
          } else {
            emitir({ type: 'action_plan', pasos })
          }
        } else {
          emitir({ token: sinEmojis(r.texto) })
        }
        for (const archivo of archivos) emitir({ type: 'archivo', archivo })
        for (const ayuda of ayudas) emitir({ type: 'ayuda', ayuda })
        if (opciones && r.tipo !== 'plan') emitir({ type: 'opciones', ...opciones })
        emitir({ type: 'meta', rol: rolLucas, vueltas: r.meta.vueltas, herramientas: r.meta.herramientas, usage: r.meta.usage, rechazos: r.meta.rechazos })
        // La fila del mensaje (Task 2) se completa con lo que pasó (Task 8). Si el stream se cortó antes, queda como estaba.
        prisma.evento.update({ where: { id: mensajeAnotado.id }, data: { metadata: JSON.stringify(metaDelMensaje({ rol, plan, enPrueba: enPrueba(orgCupo), meta: r.meta, modelo: model })) } }).catch(() => {})

        // fire-and-forget: extraer memoria si hay conversación larga
        if (isOwner && history.length >= 4) {
          const conversacionCompleta = [
            ...history.slice(-20),
            { role: 'user', content: message },
          ]
          setImmediate(() => extraerYGuardarMemoria(orgId, session.user.id, conversacionCompleta))
        }
      } catch (err) {
        console.error('[asistente] Error DeepSeek:', err?.message || err, err?.status, err?.code)
        emitir({ error: 'Error al procesar tu consulta.' })
      } finally {
        safeEnqueue(enc.encode('data: [DONE]\n\n'))
        safeClose()
      }
    },
  })

  return new Response(readable, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  })
}
