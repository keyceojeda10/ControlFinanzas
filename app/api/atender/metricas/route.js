// app/api/atender/metricas/route.js — ¿funciona el seguimiento? Por semana de registro.
import { NextResponse } from 'next/server'
import { quienEntra, SIN_ACCESO } from '@/lib/seguimiento/acceso-atender'
import { datosMetricas } from '@/lib/seguimiento/tabla-atender'
import { metricasSemanales } from '@/lib/seguimiento/metricas-atender'

export async function GET(req) {
  const acceso = await quienEntra(req)
  if (!acceso) return NextResponse.json(SIN_ACCESO, { status: 401 })
  const { hoy, semanas, orgs, eventos } = await datosMetricas()
  return NextResponse.json({ hoy, ...metricasSemanales({ orgs, eventos, hoy, semanas }) })
}
