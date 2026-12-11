// app/api/atender/metricas/route.js — ¿funciona el seguimiento? Por semana de registro.
import { NextResponse } from 'next/server'
import { quienEntra, SIN_ACCESO } from '@/lib/seguimiento/acceso-atender'
import { datosMetricas } from '@/lib/seguimiento/tabla-atender'
import { metricasSemanales } from '@/lib/seguimiento/metricas-atender'
import { prisma } from '@/lib/prisma'
import { EVENTO_REGISTRO, embudoDelRegistro } from '@/lib/registro-pasos'

export async function GET(req) {
  const acceso = await quienEntra(req)
  if (!acceso) return NextResponse.json(SIN_ACCESO, { status: 401 })
  const [{ hoy, semanas, orgs, eventos }, pasos] = await Promise.all([
    datosMetricas(),
    // El registro, paso a paso, en los últimos 7 días (lib/registro-pasos.js).
    prisma.evento.findMany({
      where: { evento: EVENTO_REGISTRO, createdAt: { gte: new Date(Date.now() - 7 * 86400000) } },
      select: { metadata: true },
    }),
  ])
  return NextResponse.json({ hoy, ...metricasSemanales({ orgs, eventos, hoy, semanas }), registro: embudoDelRegistro(pasos) })
}
