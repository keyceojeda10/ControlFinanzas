// app/api/admin/ajustes/route.js — los interruptores globales del panel (superadmin).
//
// GET   → { modoRapido, saldoAnthropic }   lo que hay en la base, sin la caché de 60 s.
// PATCH → { modoRapido: boolean } enciende o apaga el modo rápido PARA TODOS.
//       → { saldoAnthropicUsd: number } anota el saldo que se ve en la consola de
//         Anthropic (6 dic 2026, lib/bot-v2/saldo-anthropic.js).
//         Deja el registro en AdminLog y hace que la app lo vea en su siguiente
//         pregunta (GET /api/ajustes/modo-rapido), no 60 s después.

import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { registrarAdminLog } from '@/lib/admin-log'
import { CLAVE_MODO_RAPIDO, leerModoRapido, invalidarAjustesGlobales } from '@/lib/ajustes-globales'
import { CLAVE_RECARGA, saldoAnthropic } from '@/lib/bot-v2/saldo-anthropic'

export const runtime = 'nodejs'

async function superadmin() {
  const session = await getServerSession(authOptions)
  return session?.user?.rol === 'superadmin' ? session : null
}

export async function GET() {
  if (!(await superadmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  try {
    /* El saldo no puede tumbar el interruptor: si falla, va null y el panel lo dice. */
    const [modoRapido, saldo] = await Promise.all([
      leerModoRapido(),
      saldoAnthropic(prisma).catch((e) => { console.error('[admin/ajustes] saldo:', e?.message || e); return undefined }),
    ])
    return NextResponse.json({ modoRapido, saldoAnthropic: saldo })
  } catch (err) {
    console.error('[admin/ajustes] GET:', err?.message || err)
    return NextResponse.json({ error: 'No se pudo leer el ajuste' }, { status: 500 })
  }
}

export async function PATCH(req) {
  const session = await superadmin()
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  // `null` es JSON válido (y `5`, y `[]`): desestructurarlo tiraba un TypeError, un 500.
  const cuerpo = await req.json().catch(() => null)

  if (cuerpo?.saldoAnthropicUsd !== undefined) {
    const usd = Number(cuerpo?.saldoAnthropicUsd)
    if (!Number.isFinite(usd) || usd < 0 || usd > 100000) {
      return NextResponse.json({ error: 'El saldo tiene que ser un número en dólares' }, { status: 400 })
    }
    const valor = JSON.stringify({ usd: Math.round(usd * 100) / 100, fecha: new Date().toISOString() })
    try {
      await prisma.ajusteGlobal.upsert({
        where: { clave: CLAVE_RECARGA },
        create: { clave: CLAVE_RECARGA, valor, actualizadoPorId: session.user.id },
        update: { valor, actualizadoPorId: session.user.id },
      })
    } catch (err) {
      console.error('[admin/ajustes] PATCH saldo:', err?.message || err)
      return NextResponse.json({ error: 'No se pudo guardar' }, { status: 500 })
    }
    await registrarAdminLog({ adminId: session.user.id, accion: 'saldo_anthropic', detalle: `Saldo de Anthropic anotado: US$ ${usd}` })
    return NextResponse.json({ saldoAnthropic: await saldoAnthropic(prisma).catch(() => undefined) })
  }

  const modoRapido = cuerpo?.modoRapido
  if (typeof modoRapido !== 'boolean') {
    return NextResponse.json({ error: 'Falta modoRapido (true o false)' }, { status: 400 })
  }

  const valor = modoRapido ? '1' : '0'
  const adminId = session.user.id
  try {
    await prisma.ajusteGlobal.upsert({
      where: { clave: CLAVE_MODO_RAPIDO },
      create: { clave: CLAVE_MODO_RAPIDO, valor, actualizadoPorId: adminId },
      update: { valor, actualizadoPorId: adminId },
    })
  } catch (err) {
    console.error('[admin/ajustes] PATCH:', err?.message || err)
    return NextResponse.json({ error: 'No se pudo guardar' }, { status: 500 })
  }
  invalidarAjustesGlobales()

  await registrarAdminLog({
    adminId,
    accion: 'modo_rapido',
    detalle: `Modo rápido para todos: ${modoRapido ? 'encendido' : 'apagado'}`,
  })
  return NextResponse.json({ modoRapido })
}
