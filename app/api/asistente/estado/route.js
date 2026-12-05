/* ══ EL ESTADO DE LUCAS ═══════════════════════════════════════════════════════
 * Lo que necesitan el flotante (la cápsula) y la pantalla de Lucas («Te lo
 * hago ya»): sugerencias de cifras reales, por rol. Las cifras salen del mismo
 * contexto que usa Lucas para contestar (`buildContexto*`, con su caché de 5
 * min), así que lo que propone y lo que dice son lo mismo.
 * Spec 2026-12-05-lucas-identidad-design. Plan Task 14 (la Task 15 añade
 * `regalo` y la Task 10 `encargosHoy` y `esperanVistoBueno`). */
import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { buildContexto, buildContextoCobrador } from '@/lib/asistente'
import { herramientasPara } from '@/lib/lucas/catalogo'
import { sugerencias } from '@/lib/lucas/sugerencias'
import { regaloActivo } from '@/lib/lucas/cupo'

/** Desde cuántos días de atraso es «mora fuerte» (la que merece una llamada). */
const MORA_FUERTE_DIAS = 15

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  const { rol, organizationId: orgId, rutaIds } = session.user
  const country = session.user.country ?? 'co'
  const esDueno = rol === 'owner'
  try {
    const ctx = esDueno
      ? await buildContexto(orgId, country)
      : await buildContextoCobrador(orgId, rutaIds ?? [], session.user.id, country)
    const [gastos, porAprobar] = esDueno
      ? await Promise.all([
        prisma.gastoMenor.aggregate({ where: { organizationId: orgId, estado: 'pendiente' }, _count: { _all: true }, _sum: { monto: true } }),
        prisma.prestamo.count({ where: { organizationId: orgId, estado: 'pendiente_aprobacion' } }),
      ])
      : [null, 0]
    const m = (ctx.moraUrgente ?? [])[0]
    const estado = {
      clientes: ctx.kpis?.clientesActivos ?? 0,
      faltanHoy: { cuantos: ctx.hoy?.faltan?.cuantos ?? 0, monto: ctx.hoy?.faltan?.monto ?? 0 },
      moraFuerte: m && m.diasMora >= MORA_FUERTE_DIAS ? { nombre: m.nombre, dias: m.diasMora, saldo: m.saldo } : null,
      gastosPendientes: { cuantos: gastos?._count?._all ?? 0, monto: gastos?._sum?.monto ?? 0 },
      prestamosPorAprobar: porAprobar,
    }
    const herramientas = herramientasPara(esDueno ? 'owner' : 'cobrador').map((h) => h.function.name)
    return NextResponse.json({ sugerencias: sugerencias(estado, herramientas), regalo: regaloActivo() ? { hasta: '2026-12-31' } : null })
  } catch (e) {
    console.error('[asistente/estado]', e?.message ?? e)
    return NextResponse.json({ sugerencias: [] })
  }
}
