// 6 dic 2026, conversaciones reales de Lucas en producción (nombres cambiados).
//
// 1. EL PAGO INVENTADO. «¿Quiénes me faltan?» → lista con «Brayan — $40.000»;
//    «¿Brayan cuánto pagó?» → «hoy te toca $40.000 (cuota quincenal de $60.000…)»;
//    «¿Cuánto abonó?» → «Brayan pagó $40.000 (cuota completa)». No había pagado:
//    su último pago era del 1 dic. Lucas contestó sin consultar, con la cuota.
// 2. LAS CUENTAS QUE NO CUADRAN. La misma pregunta, con un minuto de diferencia:
//    «5 clientes, $466.700» y «40 clientes (de 113), $466.700». Las dos cifras
//    salen de `/api/cobros-hoy`: `pendientes` (40) cuenta también a quien está
//    atrasado sin cuota hoy; `faltaHoy` ($466.700) es solo la cuota de hoy, de 5.
//    Y las preguntas sugeridas traían una cifra contada por otro camino
//    («10 préstamos sin cobro…» → «estos son los 8»).
// Anclado en código, nunca en comentarios.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { resumirCobrosDeHoy } from '@/lib/lucas/cobros-de-hoy'
import { correrBucle, preguntaPorUnPago } from '@/lib/lucas/bucle'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

const cli = (nombre, o = {}) => ({
  id: `c-${nombre}`, nombre, prestamoActivo: `p-${nombre}`, cuota: 50000, faltaHoy: 0, pideHoy: 0,
  pagoHoy: false, montoCobradoHoy: 0, cobroPendienteHoy: false, diasMora: 0, montoParaPonerseAlDia: 0, ...o,
})
// 2 con cuota hoy, 3 atrasados sin cuota hoy, 1 que ya pagó.
const API = {
  clientes: [
    cli('Ana', { faltaHoy: 130000, pideHoy: 130000, cobroPendienteHoy: true }),
    cli('Beto', { faltaHoy: 84600, pideHoy: 84600, cobroPendienteHoy: true, diasMora: 2, montoParaPonerseAlDia: 169200 }),
    cli('Brayan', { cuota: 40000, pideHoy: 40000, cobroPendienteHoy: true, diasMora: 1, montoParaPonerseAlDia: 40000 }),
    cli('Daniel', { cuota: 98800, pideHoy: 98800, cobroPendienteHoy: true, diasMora: 82, montoParaPonerseAlDia: 900000 }),
    cli('Darwin', { cuota: 40000, pideHoy: 40000, cobroPendienteHoy: true, diasMora: 3, montoParaPonerseAlDia: 120000 }),
    cli('Eva', { pagoHoy: true, montoCobradoHoy: 30000, cobradoA: '2026-12-06T13:00:00.000Z' }),
  ],
  resumen: { total: 113, pendientes: 5, pagados: 1, esperadoHoy: 244600, faltaHoy: 214600, recaudadoHoy: 30000 },
}

describe('resumirCobrosDeHoy: tres listas que no se mezclan', () => {
  const r = resumirCobrosDeHoy(API)
  it('lo que toca hoy: solo quien tiene cuota hoy, y su total es el del Inicio', () => {
    expect(r.tocaHoy.clientes).toBe(2)
    expect(r.tocaHoy.falta).toBe(214600)
    expect(r.tocaHoy.falta).toBe(API.resumen.faltaHoy)
    expect(r.tocaHoy.lista.map((x) => x.nombre)).toEqual(['Ana', 'Beto'])
    expect(r.tocaHoy.lista[0]).toMatchObject({ faltaHoy: 130000, prestamoId: 'p-Ana', clienteId: 'c-Ana' })
  })
  it('los atrasados sin cuota hoy van aparte, con lo que deben para ponerse al día', () => {
    expect(r.atrasadosSinCuotaHoy.clientes).toBe(3)
    expect(r.atrasadosSinCuotaHoy.lista.map((x) => x.nombre)).toEqual(['Daniel', 'Darwin', 'Brayan'])
    expect(r.atrasadosSinCuotaHoy.lista[0]).toMatchObject({ diasMora: 82, debeParaPonerseAlDia: 900000 })
  })
  it('quién ya pagó hoy y cuánto: el único sitio de donde sale un pago', () => {
    expect(r.yaPagaronHoy.clientes).toBe(1)
    expect(r.yaPagaronHoy.cobrado).toBe(30000)
    expect(r.yaPagaronHoy.lista[0]).toMatchObject({ nombre: 'Eva', pagoHoy: 30000 })
  })
  it('la cuota no viaja como si fuera un pago', () => {
    const brayan = r.atrasadosSinCuotaHoy.lista.find((x) => x.nombre === 'Brayan')
    expect(brayan.pagoHoy).toBeUndefined()
    expect(JSON.stringify(r.yaPagaronHoy)).not.toMatch(/Brayan/)
  })
  it('la nota dice cómo leerlas', () => {
    expect(r.comoLeerlo).toMatch(/tocaHoy/)
    expect(r.comoLeerlo).toMatch(/NO pagó hoy/)
    expect(r.comoLeerlo).toMatch(/nunca sumes/i)
  })
  it('sin nada que cobrar: ceros, no un error', () => {
    const v = resumirCobrosDeHoy({ clientes: [], resumen: { total: 0 } })
    expect(v.tocaHoy).toEqual({ clientes: 0, falta: 0, lista: [] })
    expect(v.yaPagaronHoy.clientes).toBe(0)
  })
  it('la consulta de Lucas usa el resumen', () => {
    const c = sinComentarios(leer('lib/lucas/consultar.js'))
    expect(c).toMatch(/if \(nombre === 'cobros_de_hoy'\) return compactar\(resumirCobrosDeHoy\(json\)\)/)
  })
})

describe('preguntaPorUnPago', () => {
  it('reconoce la pregunta por lo que pagó alguien', () => {
    for (const t of ['Brayan Salazar cuánto pago?', 'Cuánto abono?', '¿ya pagó Ana?', '¿cuánto me dio Pedro hoy?', 'qué abonó la señora Rosa', '¿Pagó Darwin?']) {
      expect(preguntaPorUnPago(t), t).toBe(true)
    }
  })
  it('no confunde un pago con otras preguntas', () => {
    for (const t of ['¿Quiénes me faltan por pagar hoy?', 'préstale 300 mil a Gloria', '¿cuánto estoy ganando?', 'Ana me pagó 20 mil']) {
      expect(preguntaPorUnPago(t), t).toBe(false)
    }
  })
})

describe('el bucle: preguntar por un pago obliga a consultar', () => {
  const tc = (id, name, input = {}) => ({ id, name, input })
  const guionado = (respuestas) => {
    const llamadas = []
    return { llamadas, llamarModelo: async (p) => { llamadas.push(p); const r = respuestas.shift() ?? { textContent: '' }; return { textContent: r.textContent ?? '', toolCalls: r.toolCalls ?? [] } } }
  }
  const base = () => ({
    mensajes: [{ role: 'system', content: 's' }, { role: 'user', content: 'Cuánto abonó?' }],
    ejecutarConsulta: async () => 'yaPagaronHoy: nadie',
    emitir: () => {},
  })
  it('contestar de memoria no vale: vuelve a pedirle al modelo, ahora con una consulta obligada', async () => {
    const g = guionado([
      { textContent: 'Brayan pagó $40.000 (cuota completa).' },
      { toolCalls: [tc('a', 'cobros_de_hoy')] },
      { textContent: 'Brayan no ha pagado hoy.' },
    ])
    const r = await correrBucle({ ...base(), llamarModelo: g.llamarModelo, exigirConsulta: true })
    expect(g.llamadas[1].tool_choice).toBe('required')
    expect(r.texto).toBe('Brayan no ha pagado hoy.')
  })
  it('si ya consultó en este mensaje, su respuesta vale', async () => {
    const g = guionado([{ toolCalls: [tc('a', 'cobros_de_hoy')] }, { textContent: 'Brayan no ha pagado hoy.' }])
    const r = await correrBucle({ ...base(), llamarModelo: g.llamarModelo, exigirConsulta: true })
    expect(g.llamadas.map((l) => l.tool_choice)).toEqual(['auto', 'auto'])
    expect(r.texto).toBe('Brayan no ha pagado hoy.')
  })
  it('si el proveedor no acepta la consulta obligada, no se inventa: dice que no pudo mirarlo', async () => {
    const llamarModelo = async (p) => { if (p.tool_choice === 'required') throw new Error('400 tool_choice'); return { textContent: 'Brayan pagó $40.000.', toolCalls: [] } }
    const r = await correrBucle({ ...base(), llamarModelo, exigirConsulta: true })
    expect(r.texto).not.toMatch(/40\.000/)
    expect(r.texto).toMatch(/no pude mirar/i)
  })
  it('sin la marca, el bucle no cambia', async () => {
    const g = guionado([{ textContent: 'Hola' }])
    const r = await correrBucle({ ...base(), llamarModelo: g.llamarModelo })
    expect(r.texto).toBe('Hola')
    expect(g.llamadas).toHaveLength(1)
  })
  it('la ruta le pasa la marca al bucle', () => {
    const r = sinComentarios(leer('app/api/asistente/route.js'))
    expect(r).toMatch(/exigirConsulta: preguntaPorUnPago\(message\)/)
  })
})

describe('el prompt', () => {
  const p = leer('lib/asistente.js')
  it('un pago se consulta en ese mensaje y la cuota no es un pago', () => {
    expect(p).toMatch(/¿CUÁNTO PAGÓ\?/)
    expect(p).toMatch(/La cuota NO es un pago/)
  })
  it('«¿quién me falta hoy?» es la lista de hoy; los atrasados se dicen aparte', () => {
    expect(p).toMatch(/Los atrasados sin cuota hoy son OTRA lista/)
  })
})

describe('las preguntas sugeridas no traen una cifra contada por otro camino', () => {
  const a = sinComentarios(leer('components/asistente/AsistenteChat.jsx'))
  it('mora y préstamos sin cobro, sin número', () => {
    expect(a).not.toMatch(/\$\{alertas\.clientesMora\} clientes en mora/)
    expect(a).not.toMatch(/\$\{alertas\.prestamosSinPagos\} préstamos sin cobro/)
    expect(a).toMatch(/'¿Quiénes están en mora\?'/)
    expect(a).toMatch(/'¿Qué préstamos llevan más de 7 días sin pagar\?'/)
  })
})

/* Examen del 6 dic (z01): «Su último pago fue de $20.000 ayer (5 de diciembre)».
   Fue el 4 a las 10:08 p. m. en Bogotá: el modelo leía `2026-12-05T03:08Z` y nadie
   le decía que era UTC. Todo pago de después de las 7 p. m. caía al día siguiente. */
describe('aHoraLocal: las fechas llegan al modelo en la hora del negocio', () => {
  it('una fecha-hora UTC pasa a la hora local', async () => {
    const { aHoraLocal } = await import('@/lib/lucas/consultar')
    expect(aHoraLocal({ pagos: [{ fechaPago: '2026-12-05T03:08:41.988Z', monto: 20000 }] }, -5))
      .toEqual({ pagos: [{ fechaPago: '2026-12-04 22:08', monto: 20000 }] })
  })
  it('las 5:00 UTC son la medianoche de Bogotá: el mismo día', async () => {
    const { aHoraLocal } = await import('@/lib/lucas/consultar')
    expect(aHoraLocal({ fechaInicio: '2026-10-20T05:00:00.000Z' }, -5)).toEqual({ fechaInicio: '2026-10-20 00:00' })
  })
  it('una fecha pura (medianoche UTC) no se corre al día anterior', async () => {
    const { aHoraLocal } = await import('@/lib/lucas/consultar')
    expect(aHoraLocal({ fecha: '2026-12-08T00:00:00.000Z' }, -5)).toEqual({ fecha: '2026-12-08' })
  })
  it('lo que no es fecha no se toca', async () => {
    const { aHoraLocal } = await import('@/lib/lucas/consultar')
    expect(aHoraLocal({ nombre: 'Ana', n: 3, ok: true, lista: ['2026-12-05'] }, -5)).toEqual({ nombre: 'Ana', n: 3, ok: true, lista: ['2026-12-05'] })
  })
  it('la consulta lo aplica con el desfase del país', () => {
    const c = sinComentarios(leer('lib/lucas/consultar.js'))
    expect(c).toMatch(/const json = aHoraLocal\(crudo, offsetHoras\)/)
    const r = sinComentarios(leer('app/api/asistente/route.js'))
    expect(r).toMatch(/offsetHoras: getUtcOffset\(session\.user\.country \?\? 'co'\)/)
  })
})
