// Carlos, 6 dic 2026: «podemos llevar el control del saldo de esa api en alguna
// parte que yo me pueda enterar?». Esa mañana la cuenta de Anthropic se quedó sin
// saldo de 7:48 a 10:20 y se enteró por mí, no por el sistema.
//
// Anthropic no tiene una consulta de saldo. Lo que sí hay:
//  · el error exacto («credit balance is too low») en el momento en que pasa;
//  · lo que el bot gasta, anotado llamada por llamada en `BotGastoApi`.
// Los avisos van al Telegram de escalamientos (lo eligió él: el de notificaciones
// tiene demasiado ruido). Anclado en código, nunca en comentarios.
import { describe, it, expect } from 'vitest'
import { readFileSync, mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { esSinSaldo, leerRecarga, estimarSaldo, avisarSinSaldo, DIAS_DE_AVISO } from '@/lib/bot-v2/saldo-anthropic'
import { saludDelModelo } from '@/lib/bot-v2/salud-modelo'

const leer = (f) => readFileSync(f, 'utf8')
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

describe('esSinSaldo', () => {
  it('reconoce el error de Anthropic sin saldo', () => {
    expect(esSinSaldo(new Error('400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API."}}'))).toBe(true)
  })
  it('otro error no es falta de saldo', () => {
    expect(esSinSaldo(new Error('529 overloaded'))).toBe(false)
    expect(esSinSaldo(null)).toBe(false)
  })
})

describe('leerRecarga', () => {
  it('lee el saldo anotado y su fecha', () => {
    expect(leerRecarga('{"usd":20,"fecha":"2026-12-06T16:00:00.000Z"}')).toEqual({ usd: 20, fecha: '2026-12-06T16:00:00.000Z' })
  })
  it('lo que no tiene forma de saldo es nada', () => {
    expect(leerRecarga(null)).toBe(null)
    expect(leerRecarga('basura')).toBe(null)
    expect(leerRecarga('{"usd":-5,"fecha":"2026-12-06T16:00:00.000Z"}')).toBe(null)
    expect(leerRecarga('{"usd":20,"fecha":"no es fecha"}')).toBe(null)
  })
})

describe('estimarSaldo', () => {
  const recarga = { usd: 20, fecha: '2026-12-06T16:00:00.000Z' }
  it('resta lo gastado desde que lo anotó y dice para cuántos días alcanza', () => {
    const s = estimarSaldo({ recarga, gastado: 4.5, gastoDiario: 1 })
    expect(s.saldo).toBe(15.5)
    expect(s.dias).toBe(15)
    expect(s.bajo).toBe(false)
  })
  it(`con ${DIAS_DE_AVISO} días o menos, está bajo`, () => {
    expect(estimarSaldo({ recarga, gastado: 15.5, gastoDiario: 1 }).bajo).toBe(true)
  })
  it('agotado no da días negativos', () => {
    const s = estimarSaldo({ recarga, gastado: 25, gastoDiario: 1 })
    expect(s.saldo).toBe(-5)
    expect(s.dias).toBe(0)
    expect(s.bajo).toBe(true)
  })
  it('sin gasto en la semana no inventa días', () => {
    const s = estimarSaldo({ recarga, gastado: 0, gastoDiario: 0 })
    expect(s.dias).toBe(null)
    expect(s.bajo).toBe(false)
  })
  it('sin saldo anotado no hay estimación', () => {
    expect(estimarSaldo({ recarga: null, gastado: 1, gastoDiario: 1 })).toBe(null)
  })
})

describe('avisarSinSaldoPorTelegram', () => {
  it('carga Telegram solo al avisar y manda al canal de escalamientos', () => {
    const m = sinComentarios(leer('lib/bot-v2/saldo-anthropic.js'))
    expect(m).toMatch(/await import\('@\/lib\/telegram'\)/)
    expect(m).toMatch(/sendMessage\(t, null, 'escalamiento'\)/)
  })
})

describe('avisarSinSaldo', () => {
  it('avisa una vez por tramo de 6 horas aunque fallen cien llamadas en dos procesos', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cf-saldo-'))
    const enviados = []
    const enviar = async (t) => { enviados.push(t) }
    const ahora = Date.UTC(2026, 11, 6, 13, 0)
    expect(await avisarSinSaldo({ enviar, ahora, dir })).toBe(true)
    expect(await avisarSinSaldo({ enviar, ahora: ahora + 60_000, dir })).toBe(false)
    expect(enviados).toHaveLength(1)
    expect(enviados[0]).toMatch(/sin saldo/i)
    expect(await avisarSinSaldo({ enviar, ahora: ahora + 7 * 3600_000, dir })).toBe(true)
    expect(enviados).toHaveLength(2)
  })
})

describe('el vigilante no da por sano lo que no lo está (6 dic, 9:00)', () => {
  const fingirPrisma = (proveedores, leads = 0) => ({
    botGastoApi: { groupBy: async () => Object.entries(proveedores).map(([proveedor, n]) => ({ proveedor, _count: { _all: n } })) },
    botConversacion: { count: async () => leads },
  })
  it('principal a cero y dos llamadas al respaldo: dudoso, no sano', async () => {
    const s = await saludDelModelo(fingirPrisma({ deepseek: 2 }, 4), {})
    expect(s.estado).toBe('dudoso')
  })
  it('el watchdog no cambia nada con dudoso (antes mandaba «volvió a su modelo principal»)', () => {
    const w = sinComentarios(leer('app/api/cron/whatsapp-watchdog/route.js'))
    expect(w).toMatch(/salud\.estado === 'quieto' \|\| salud\.estado === 'dudoso'/)
  })
})

describe('los avisos van al Telegram de escalamientos', () => {
  const w = sinComentarios(leer('app/api/cron/whatsapp-watchdog/route.js'))
  it('el del modelo y el de recuperado', () => {
    expect(w).not.toMatch(/null, 'notif'/)
    expect(w).toMatch(/sendMessage\(avisoDelModelo\(salud\), null, 'escalamiento'\)/)
  })
  it('el del saldo bajo, una vez por saldo anotado', () => {
    expect(w).toMatch(/const saldo = await vigilarElSaldo\(st\)/)
    expect(w).toMatch(/if \(!s\?\.bajo \|\| st\.saldoAvisadoPara === s\.fecha\) return/)
  })
})

describe('el bot avisa en el momento en que Anthropic dice «sin saldo»', () => {
  it('en el agente y en el clasificador de intención', () => {
    for (const f of ['lib/bot-v2/agente.js', 'lib/bot-v2/intencion.js']) {
      const s = sinComentarios(leer(f))
      expect(s, f).toMatch(/if \(esSinSaldo\(e\)\) avisarSinSaldoPorTelegram\(\)/)
    }
  })
})

describe('el panel', () => {
  it('la ruta de ajustes lee y guarda el saldo', () => {
    const r = sinComentarios(leer('app/api/admin/ajustes/route.js'))
    expect(r).toMatch(/saldoAnthropic: await saldoAnthropic\(prisma\)/)
    expect(r).toMatch(/cuerpo\?\.saldoAnthropicUsd/)
    expect(r).toMatch(/CLAVE_RECARGA/)
  })
  it('el inicio del panel enseña la tarjeta', () => {
    const p = sinComentarios(leer('app/admin/inicio/page.jsx'))
    expect(p).toMatch(/<SaldoAnthropic \/>/)
    expect(p).toMatch(/>\s*Saldo de Anthropic\s*</)
  })
})
