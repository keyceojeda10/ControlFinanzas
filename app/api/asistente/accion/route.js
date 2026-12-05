import { NextResponse } from 'next/server'
import { getLocalDateStr } from '@/lib/i18n'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { accionLimiter } from '@/lib/rate-limit'
import { clearCachedContexto } from '@/lib/asistente-cache'
import { entrada } from '@/lib/lucas/catalogo'
import { validarPlan, ejecutarPlan } from '@/lib/lucas/ejecutar'
import { ejecutarLegada } from '@/lib/lucas/acciones-legadas'
import { llamarRuta, origenInterno } from '@/lib/lucas/llamar'
import { prisma } from '@/lib/prisma'
import { metaDeLaAccion } from '@/lib/lucas/medir'

export const dynamic = 'force-dynamic'

export async function POST(req) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const orgId = session.user.organizationId
  const isOwner = session.user.rol === 'owner'
  const isCobrador = session.user.rol === 'cobrador'

  // Validación temprana de tool antes de rate-limit para poder hacer el check de permisos
  const bodyRaw = await req.json()
  const { tool, input } = bodyRaw
  if (!Array.isArray(bodyRaw.pasos) && (!tool || !input)) return NextResponse.json({ error: 'Datos incompletos' }, { status: 400 })

  const rol = isOwner ? 'owner' : isCobrador ? 'cobrador' : null
  if (!rol) return NextResponse.json({ error: 'Sin permisos para ejecutar esta acción' }, { status: 403 })

  /* UN PLAN ({ pasos, hechos }) o UNA acción ({ tool, input }) como antes.
     Una sola acción es un plan de un paso: el permiso lo decide validarPlan
     con el rol de la sesión, aunque el modelo invente la herramienta. */
  const unaSola = !Array.isArray(bodyRaw.pasos)
  const pasos = unaSola ? [{ tool, input }] : bodyRaw.pasos
  const hechos = unaSola ? {} : (bodyRaw.hechos ?? {})
  const v = validarPlan(pasos, rol)
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: unaSola ? 403 : 400 })

  // Rate limit de acciones: una vez por plan, no por paso.
  const rl = accionLimiter(orgId)
  if (!rl.ok) {
    return NextResponse.json({
      error: 'rate_limit',
      message: `Límite de acciones alcanzado. Intenta en ${rl.retryAfter} segundos.`,
    }, { status: 429 })
  }

  const origin = origenInterno()
  const cookie = req.headers.get('cookie') || ''
  const headers = { 'Content-Type': 'application/json', Cookie: cookie }
  const ctx = { origin, headers, orgId, session }

  // Un paso: la legada con su respuesta de siempre, o la ruta del catálogo.
  const ejecutarPaso = async (nombre, entradaPaso) => {
    const e = entrada(nombre)
    if (e.legada) {
      const r = await ejecutarLegada(nombre, entradaPaso, ctx)
      // Lo que la tarjeta necesita además (comprobante de WhatsApp, escalamiento).
      const { ok: _ok, id: _id, message: _m, error: _e, ...resto } = r.body ?? {}
      return { ok: r.status < 400 && r.body?.ok !== false, id: r.body?.id, message: r.body?.message, error: r.body?.error, status: r.status, ...(Object.keys(resto).length ? { extra: resto } : {}) }
    }
    // Un cuerpo imposible (fecha futura, modo que no existe) es un «no se hizo» con su motivo, no un 500.
    let peticion
    try { peticion = e.llamada(entradaPaso, { hoy: getLocalDateStr(session.user.country ?? 'co') }) } catch (err) {
      return { ok: false, error: err?.message || 'No se pudo hacer.', status: 400 }
    }
    const { status, json } = await llamarRuta({ origin, cookie }, peticion)
    const ok = status < 400
    if (ok) clearCachedContexto(orgId)
    return { ok, id: json?.id ?? json?.data?.id, message: ok ? (e.mensaje?.(entradaPaso, json) ?? 'Hecho.') : undefined, error: ok ? undefined : (json?.error || 'No se pudo hacer.'), status }
  }

  // Cada acción o plan confirmado queda anotado (Task 8). Nunca tumba la respuesta.
  const anotar = (pasosA, resultadosA) => prisma.evento.create({ data: {
    organizationId: orgId, userId: session.user.id, evento: 'lucas_accion', pagina: '/asistente',
    metadata: JSON.stringify(metaDeLaAccion({ pasos: pasosA, resultados: resultadosA, hoy: getLocalDateStr(session.user.country ?? 'co') })),
  } }).catch(() => {})

  try {
    if (unaSola) {
      // La respuesta de antes, tal cual: la usa AccionCard.
      const e = entrada(tool)
      if (e.legada) {
        const r = await ejecutarLegada(tool, input, ctx)
        await anotar([{ tool, input }], [{ paso: 1, ok: r.status < 400 && r.body?.ok !== false }])
        return NextResponse.json(r.body, { status: r.status })
      }
      const r = await ejecutarPaso(tool, input)
      await anotar([{ tool, input }], [{ paso: 1, ok: r.ok }])
      return NextResponse.json(r.ok ? { ok: true, message: r.message, id: r.id } : { error: r.error }, { status: r.ok ? 200 : (r.status || 400) })
    }
    const { resultados, error } = await ejecutarPlan({ pasos, hechos, rol, ejecutarPaso })
    if (error) return NextResponse.json({ error }, { status: 400 })
    await anotar(pasos, resultados)
    return NextResponse.json({ resultados })
  } catch (err) {
    console.error('[asistente/accion] error:', err?.message ?? err)
    return NextResponse.json({ error: 'Error interno al ejecutar la acción' }, { status: 500 })
  }
}
