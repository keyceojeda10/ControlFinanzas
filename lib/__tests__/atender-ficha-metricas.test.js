import { describe, it, expect } from 'vitest'
import { origenDe } from '@/lib/seguimiento/ficha-atender'
import { metricasSemanales, faseAlcanzada, lunesDe } from '@/lib/seguimiento/metricas-atender'

describe('origenDe: de dónde vino, en palabras', () => {
  it('el anuncio de Facebook se nombra, y si pasó por el bot se dice', () => {
    expect(origenDe({ fuenteRegistro: 'whatsapp_bot', origenRegistro: JSON.stringify({ canal: 'facebook_ads', utm_campaign: 'prueba-dic' }) }))
      .toEqual({ texto: 'Anuncio de Facebook o Instagram · pasó por el bot de WhatsApp', campana: 'prueba-dic' })
  })
  it('directo por el bot', () => {
    expect(origenDe({ fuenteRegistro: 'whatsapp_bot', origenRegistro: JSON.stringify({ canal: 'directo' }) }).texto).toBe('Bot de WhatsApp')
    expect(origenDe({ fuenteRegistro: 'whatsapp_bot', origenRegistro: null }).texto).toBe('Bot de WhatsApp')
  })
  it('orgánico por búsqueda de Google, sin bot', () => {
    expect(origenDe({ fuenteRegistro: 'organico', origenRegistro: JSON.stringify({ canal: 'google' }) }).texto).toBe('Búsqueda en Google')
  })
  it('sin nada que lo diga: directo, y no revienta con JSON roto', () => {
    expect(origenDe({ fuenteRegistro: 'organico', origenRegistro: '{roto' }).texto).toBe('Directo (escribió la dirección o no se sabe)')
    expect(origenDe({}).texto).toBe('Directo (escribió la dirección o no se sabe)')
  })
  it('referido y anuncio que abre WhatsApp', () => {
    expect(origenDe({ fuenteRegistro: 'referido' }).texto).toBe('Referido por otro prestamista')
    expect(origenDe({ fuenteRegistro: 'whatsapp_bot', desdeAnuncioWa: true }).texto).toBe('Anuncio que abre WhatsApp · pasó por el bot de WhatsApp')
  })
})

describe('faseAlcanzada en la prueba', () => {
  it('usó (3+ días cobrando) > probó (6+ clientes) > cargó > no cargó', () => {
    expect(faseAlcanzada({ diasCobro14: 3, clientes: 2 })).toBe('usando')
    expect(faseAlcanzada({ diasCobro14: 1, clientes: 6 })).toBe('probando')
    expect(faseAlcanzada({ diasCobro14: 0, clientes: 1 })).toBe('cargando')
    expect(faseAlcanzada({ diasCobro14: 0, clientes: 0 })).toBe('sin_cargar')
  })
})

describe('metricasSemanales', () => {
  const hoy = '2026-12-06' // domingo
  it('lunesDe: la semana empieza el lunes', () => {
    expect(lunesDe('2026-12-06')).toBe('2026-11-30')
    expect(lunesDe('2026-11-30')).toBe('2026-11-30')
    expect(lunesDe('2026-11-29')).toBe('2026-11-23')
  })

  const org = (registroDia, extra = {}) => ({ registroDia, pagoDia: null, diasCobro14: 0, clientes: 0, contactado: false, ...extra })
  const orgs = [
    org('2026-11-02', { diasCobro14: 5, clientes: 30, pagoDia: '2026-11-15', contactado: true }),
    org('2026-11-03', { diasCobro14: 4, clientes: 10 }),
    org('2026-11-04', { clientes: 2 }),
    org('2026-11-05', { clientes: 8, pagoDia: '2026-11-18' }),
    org('2026-11-24', { diasCobro14: 3, clientes: 12 }),
    org('2026-12-01'),
  ]
  const m = metricasSemanales({ orgs, eventos: [], hoy, semanas: 6 })

  it('una fila por semana de registro, la más reciente primero', () => {
    expect(m.cohortes.map((c) => c.semana)).toEqual(['2026-11-30', '2026-11-23', '2026-11-16', '2026-11-09', '2026-11-02', '2026-10-26'])
  })
  it('del registro al pago y de los que cobraron 3+ días, cuántos pagaron', () => {
    const c = m.cohortes.find((x) => x.semana === '2026-11-02')
    expect(c).toMatchObject({ registros: 4, pagaron: 2, usaron3: 2, pagaronDeUsaron3: 1, enCurso: false })
  })
  it('la semana cuya prueba no ha terminado va marcada «en curso»', () => {
    expect(m.cohortes.find((x) => x.semana === '2026-11-23').enCurso).toBe(true)
    expect(m.cohortes.find((x) => x.semana === '2026-11-30').enCurso).toBe(true)
  })
  it('contactados contra no contactados, por fase alcanzada, solo con la prueba terminada', () => {
    const usando = m.porFase.find((x) => x.fase === 'usando')
    expect(usando.contactados).toEqual({ n: 1, pagaron: 1 })
    expect(usando.sinContactar).toEqual({ n: 1, pagaron: 0 })
    const probando = m.porFase.find((x) => x.fase === 'probando')
    expect(probando.sinContactar).toEqual({ n: 1, pagaron: 1 })
  })
  it('las respuestas más comunes de las últimas 4 semanas, de más a menos', () => {
    const ev = (dia, resultado, tipo = 'resultado') => ({ createdAt: new Date(`${dia}T15:00:00Z`), metadata: JSON.stringify({ tipo, resultado }) })
    const r = metricasSemanales({ orgs: [], hoy, semanas: 1, eventos: [
      ev('2026-12-01', 'caro'), ev('2026-12-02', 'caro'), ev('2026-12-03', 'sin_tiempo'),
      ev('2026-12-03', null, 'intento'), ev('2026-10-01', 'cuaderno'),
    ] }).respuestas
    expect(r).toEqual([{ resultado: 'caro', n: 2 }, { resultado: 'sin_tiempo', n: 1 }])
  })
})
