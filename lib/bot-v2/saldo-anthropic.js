// lib/bot-v2/saldo-anthropic.js
//
// ══ EL SALDO DE ANTHROPIC, QUE ANTHROPIC NO DICE ═════════════════════════════
//
// Carlos, 6 dic 2026: «podemos llevar el control del saldo de esa api en alguna
// parte que yo me pueda enterar?». Esa mañana el bot estuvo de 7:48 a 10:20 con
// el respaldo (DeepSeek) porque la cuenta se quedó sin saldo, y en agosto pasó
// lo mismo tres días seguidos.
//
// La API de Anthropic no tiene una consulta de saldo (solo informes de gasto, con
// horas de retraso y una llave de administrador aparte). Así que:
//
//   1. EN EL MOMENTO: cuando Anthropic contesta «credit balance is too low», el
//      bot avisa por Telegram (escalamientos), una vez cada 6 horas.
//   2. ANTES DE QUE PASE: Carlos anota en el panel el saldo que ve en la consola
//      de Anthropic; aquí se le resta lo que el bot ha gastado desde entonces
//      (`BotGastoApi`, anotado llamada por llamada) y se calcula para cuántos días
//      alcanza al ritmo de la última semana. Con DIAS_DE_AVISO o menos, el
//      vigilante (cron whatsapp-watchdog) avisa.
//
// ⚠ ES UNA ESTIMACIÓN. `BotGastoApi` es lo que el bot cree que costó cada
// llamada con su tabla de precios, no la factura; y el respaldo de Lucas
// (Sonnet, rara vez) no se anota. Cada vez que Carlos anota el saldo real, la
// cuenta se recalibra.

import fs from 'fs'
import os from 'os'
import path from 'path'

export const CLAVE_RECARGA = 'anthropic_recarga'
export const DIAS_DE_AVISO = 5
const TRAMO_MS = 6 * 3600_000

const redondear = (n) => Math.round(n * 100) / 100

/** ¿Este error es Anthropic diciendo que se acabó el saldo? */
export function esSinSaldo(e) {
  return /credit balance is too low/i.test(String(e?.message ?? e ?? ''))
}

/** El saldo anotado `{ usd, fecha }` (de `AjusteGlobal.valor`), o null. */
export function leerRecarga(valor) {
  try {
    const r = JSON.parse(valor)
    const usd = Number(r?.usd)
    if (!Number.isFinite(usd) || usd < 0) return null
    if (!r?.fecha || Number.isNaN(new Date(r.fecha).getTime())) return null
    return { usd, fecha: r.fecha }
  } catch {
    return null
  }
}

/**
 * Lo que queda y para cuántos días alcanza.
 * @returns {{ saldo:number, gastado:number, gastoDiario:number, dias:number|null, bajo:boolean }|null}
 */
export function estimarSaldo({ recarga, gastado, gastoDiario }) {
  if (!recarga) return null
  const saldo = redondear(recarga.usd - (gastado || 0))
  const dias = gastoDiario > 0 ? Math.floor(Math.max(0, saldo) / gastoDiario) : null
  return {
    saldo,
    gastado: redondear(gastado || 0),
    gastoDiario: redondear(gastoDiario || 0),
    dias,
    bajo: saldo <= 0 || (dias !== null && dias <= DIAS_DE_AVISO),
  }
}

/** Lee el saldo anotado y lo gastado desde entonces. null si no hay nada anotado. */
export async function saldoAnthropic(prisma, { ahora = Date.now() } = {}) {
  const fila = await prisma.ajusteGlobal.findUnique({ where: { clave: CLAVE_RECARGA }, select: { valor: true } })
  const recarga = leerRecarga(fila?.valor)
  if (!recarga) return null
  const [desde, semana] = await Promise.all([
    prisma.botGastoApi.aggregate({ where: { proveedor: 'anthropic', createdAt: { gte: new Date(recarga.fecha) } }, _sum: { costoUsd: true } }),
    prisma.botGastoApi.aggregate({ where: { proveedor: 'anthropic', createdAt: { gte: new Date(ahora - 7 * 864e5) } }, _sum: { costoUsd: true } }),
  ])
  return {
    ...recarga,
    ...estimarSaldo({ recarga, gastado: Number(desde?._sum?.costoUsd ?? 0), gastoDiario: Number(semana?._sum?.costoUsd ?? 0) / 7 }),
  }
}

export const TEXTO_SIN_SALDO = '🔴 <b>Anthropic se quedó sin saldo</b>\n\n' +
  'Acaba de contestar «credit balance is too low». El bot sigue con el respaldo ' +
  '(DeepSeek), con peor calidad, hasta que se recargue.\n\n' +
  'Recarga en la consola de Anthropic y anota el saldo nuevo en el panel (Inicio → Saldo de Anthropic).'

/**
 * Avisa que se acabó el saldo, UNA vez por tramo de 6 horas. El candado es un
 * fichero creado con `wx` (falla si ya existe): atómico entre las dos instancias
 * de PM2 y sobrevive a un reinicio, sin tocar la base.
 * @returns {Promise<boolean>} si avisó.
 */
export async function avisarSinSaldo({ enviar, ahora = Date.now(), dir = os.tmpdir() }) {
  const tramo = Math.floor(ahora / TRAMO_MS)
  try {
    fs.writeFileSync(path.join(dir, `cf-anthropic-sin-saldo-${tramo}`), '', { flag: 'wx' })
  } catch {
    return false
  }
  await enviar(TEXTO_SIN_SALDO)
  return true
}

/**
 * Lo mismo, por el Telegram de escalamientos (lo eligió Carlos el 6 dic 2026).
 * Telegram se carga aquí y no arriba: trae Mercado Pago y los leads, y el
 * clasificador de intención, que llama a esto, se prueba sin nada de eso.
 * Nunca revienta: un aviso que falla no puede tumbar la respuesta del bot.
 */
export async function avisarSinSaldoPorTelegram() {
  try {
    const { sendMessage } = await import('@/lib/telegram')
    return await avisarSinSaldo({ enviar: (t) => sendMessage(t, null, 'escalamiento') })
  } catch (e) {
    console.warn('[saldo Anthropic] no pude avisar:', e?.message || e)
    return false
  }
}
