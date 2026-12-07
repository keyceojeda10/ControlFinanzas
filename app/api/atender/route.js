// app/api/atender/route.js — la tabla de seguimiento por fases (6 dic 2026).
//
// Entra quien trae el enlace firmado del día (lib/seguimiento/enlace-atender.js)
// o el superadmin con su sesión. Nada más: la tabla lleva nombres y teléfonos.
//
// GET  → la tabla entera (lib/seguimiento/tabla-atender.js). «Hoy» y «Todos»
//        se filtran en la pantalla con `enHoy`, que ya viene calculado.
// POST → apunta en `atencion_seguimiento`:
//        · { tipo: 'intento', fase, variante }   al tocar el botón de WhatsApp;
//        · { tipo: 'resultado', resultado, fase, proximo, nota, fechaPromesa }
//          al marcar qué pasó. «Pagó» no se marca: sale de PagoSuscripcion.

import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { EVENTO_ATENCION } from '@/lib/seguimiento/para-atender'
import { tablaAtender } from '@/lib/seguimiento/tabla-atender'
import { valido } from '@/lib/seguimiento/enlace-atender'
import { RESULTADOS, NOMBRE_FASE, FASES } from '@/lib/seguimiento/fases'
import { VARIANTES } from '@/lib/seguimiento/mensajes-fase'

async function quienEntra(req, cuerpo = null) {
  const u = new URL(req.url)
  const p = cuerpo ?? Object.fromEntries(u.searchParams)
  if (valido({ q: p.q, d: p.d, k: p.k })) return { quien: p.q }
  const session = await getServerSession(authOptions)
  if (session?.user?.rol === 'superadmin') return { quien: 'Carlos', superadmin: true }
  return null
}

const SIN_ACCESO = { error: 'Este enlace ya no sirve. Abre el del aviso de hoy.' }
const esDia = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
const texto = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

export async function GET(req) {
  const acceso = await quienEntra(req)
  if (!acceso) return NextResponse.json(SIN_ACCESO, { status: 401 })
  const { hoy, filas } = await tablaAtender({ quien: acceso.quien })
  return NextResponse.json({ quien: acceso.quien, hoy, filas, resultados: RESULTADOS, fases: FASES, nombresFase: NOMBRE_FASE })
}

export async function POST(req) {
  let cuerpo = {}
  try { cuerpo = await req.json() } catch {}
  const acceso = await quienEntra(req, cuerpo)
  if (!acceso) return NextResponse.json(SIN_ACCESO, { status: 401 })
  const { organizationId, tipo, fase } = cuerpo
  if (!organizationId || !NOMBRE_FASE[fase]) return NextResponse.json({ error: 'Falta el negocio o su fase' }, { status: 400 })

  let meta
  if (tipo === 'intento') {
    const variante = texto(cuerpo.variante, 40)
    const [f, i] = String(variante ?? '').split(':')
    if (variante && !(VARIANTES[f] && VARIANTES[f][Number(i)])) return NextResponse.json({ error: 'Variante desconocida' }, { status: 400 })
    meta = { tipo, fase, variante, quien: acceso.quien }
  } else if (tipo === 'resultado') {
    const { resultado } = cuerpo
    if (!RESULTADOS[resultado]) return NextResponse.json({ error: 'Falta qué pasó' }, { status: 400 })
    if (cuerpo.proximo != null && !esDia(cuerpo.proximo)) return NextResponse.json({ error: 'La fecha del próximo contacto no sirve' }, { status: 400 })
    if (cuerpo.fechaPromesa != null && !esDia(cuerpo.fechaPromesa)) return NextResponse.json({ error: 'La fecha en que dijo que paga no sirve' }, { status: 400 })
    meta = {
      tipo, resultado, fase, quien: acceso.quien,
      proximo: resultado === 'no_interesa' ? null : (cuerpo.proximo ?? null),
      fechaPromesa: resultado === 'va_a_pagar' ? (cuerpo.fechaPromesa ?? null) : null,
      nota: texto(cuerpo.nota, 300),
      variante: texto(cuerpo.variante, 40),
    }
  } else {
    return NextResponse.json({ error: 'No sé qué apuntar' }, { status: 400 })
  }

  const existe = await prisma.organization.findUnique({ where: { id: organizationId }, select: { id: true } })
  if (!existe) return NextResponse.json({ error: 'Ese negocio no existe' }, { status: 404 })
  await prisma.evento.create({ data: { organizationId, evento: EVENTO_ATENCION, metadata: JSON.stringify(meta) } })
  return NextResponse.json({ ok: true })
}
