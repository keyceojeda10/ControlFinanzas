// app/api/atender/ficha/route.js — la ficha de un negocio en la tabla de seguimiento.
import { NextResponse } from 'next/server'
import { quienEntra, SIN_ACCESO } from '@/lib/seguimiento/acceso-atender'
import { fichaAtender } from '@/lib/seguimiento/tabla-atender'

export async function GET(req) {
  const acceso = await quienEntra(req)
  if (!acceso) return NextResponse.json(SIN_ACCESO, { status: 401 })
  const id = new URL(req.url).searchParams.get('organizationId')
  if (!id) return NextResponse.json({ error: 'Falta el negocio' }, { status: 400 })
  const ficha = await fichaAtender(id)
  if (!ficha) return NextResponse.json({ error: 'Ese negocio no existe' }, { status: 404 })
  return NextResponse.json({ ...ficha, superadmin: !!acceso.superadmin })
}
