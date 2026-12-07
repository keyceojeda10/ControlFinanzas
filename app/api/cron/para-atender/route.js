// app/api/cron/para-atender/route.js — los avisos de la tabla de seguimiento.
//
// 9 a. m. (desde el 2 nov 2026; por fases desde el 6 dic): un WhatsApp a cada
// persona de `ATENDER_WHATSAPP` con cuántos negocios hay en «Hoy», por fase, y
// el enlace firmado a la tabla (/atender). Si no hay nadie, no manda nada: «me
// llega un montón de cosas que hasta las ignoro porque es pura basura».
//
// 6 p. m. (`?tarde=1`, 6 dic 2026): si queda algún Vencida o Vence pronto sin
// tocar, un segundo aviso. Uno solo por día y persona.
//
// Va por la plantilla UTILITY propia `lista_para_atender`. Si Meta la rechaza,
// cae a `alerta_escalamiento`, que ya estaba aprobada: el aviso nunca se queda
// sin salir. Lo que ya salió queda en `Evento` y no se repite si el cron corre
// dos veces. ⚠ «Salió» es que Meta lo aceptó, no que llegó: del 1 al 4 dic los
// envíos fallaron por pago de la cuenta de Meta (131042), y eso solo se ve en
// `EnvioWhatsapp`.

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import * as wa from '@/lib/bot/whatsapp-cloud'
import { tablaAtender } from '@/lib/seguimiento/tabla-atender'
import { textoDelAviso, sinTocarEnLaTarde } from '@/lib/seguimiento/aviso-fases'
import { destinatarios, enlace, diaBogota } from '@/lib/seguimiento/enlace-atender'

const BASE = process.env.NEXTAUTH_URL || 'https://app.control-finanzas.com'

export async function POST(req) {
  if (!process.env.CRON_SECRET || req.headers.get('x-cron-secret') !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }
  const tarde = new URL(req.url).searchParams.get('tarde') === '1'
  const ahora = new Date()
  const dia = diaBogota(ahora)
  const { filas } = await tablaAtender({ ahora })
  const { total, texto } = tarde ? sinTocarEnLaTarde(filas, dia) : textoDelAviso(filas)
  const resumen = { tarde, pendientes: total, enviados: [], omitidos: [] }
  if (total === 0) return NextResponse.json(resumen)

  const primero = filas.find((f) => f.enHoy && f.telefono) ?? null

  for (const { quien, numero } of destinatarios()) {
    const clave = `${tarde ? 'aviso_atender_tarde' : 'aviso_atender'}:${dia}:${quien}`
    const ya = await prisma.evento.findFirst({ where: { evento: 'aviso_atender', pagina: clave }, select: { id: true } })
    if (ya) { resumen.omitidos.push(quien); continue }
    const link = enlace(BASE, quien, ahora)
    const resumenTxt = texto
    let r = await wa.sendTemplate(numero, 'lista_para_atender', { quien, resumen: resumenTxt, enlace: link })
      .catch((e) => ({ error: e?.message ?? 'error' }))
    if (r?.error) {
      r = await wa.sendTemplate(numero, 'alerta_escalamiento', {
        nombre: `${quien}, ${resumenTxt}`,
        motivo: `La tabla de seguimiento con el mensaje para cada uno: ${link}`,
        telefono: primero ? String(primero.telefono).replace(/\D/g, '').replace(/^(3\d{9})$/, '57$1') : '573011993001',
      }).catch((e) => ({ error: e?.message ?? 'error' }))
    }
    const ok = !r?.error
    // Solo se apunta lo que salió: si falló, la siguiente corrida lo reintenta.
    if (ok) await prisma.evento.create({ data: { evento: 'aviso_atender', pagina: clave, metadata: JSON.stringify({ quien, pendientes: total, tarde }) } })
    resumen.enviados.push({ quien, ok })
  }
  return NextResponse.json(resumen)
}
