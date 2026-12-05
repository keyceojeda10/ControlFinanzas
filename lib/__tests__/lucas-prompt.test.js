// Plan 2026-12-04-lucas-super-empleado, Task 5: el prompt de empleado.
// Consulta antes de dar cifras, encadena con @pasoN, pasa el cuaderno con las
// preguntas justas y, cuando no tiene herramienta, dice la pantalla (no_puedo).
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/prisma', () => ({ prisma: {} }))
import { buildSystemPrompt, buildSystemPromptCobrador } from '@/lib/asistente'
import { CATALOGO, FUERA_DEL_CATALOGO } from '@/lib/lucas/catalogo'

const kpis = {
  clientesActivos: 20, clientesMora: 3, pctMora: 15, carteraActiva: 5e6, saldoPorCobrar: 4e6,
  capitalEnCalle: 3e6, capitalDisponible: 1e6, esperadoHoy: 200000, clientesConCobroHoy: 15,
  clientesCobradosHoy: 5, cobroHoy: 96000, cobrosHoyCount: 5, cobroMes: 2e6, interesGanadoMes: 4e5,
  gastosMes: 25000, gananciaMes: 375000,
}
const hoy = { faltan: { cuantos: 10, monto: 104000, lista: [{ nombre: 'Ana', cuota: 8000 }] }, porCobrador: [] }
const ctxDueno = {
  org: { nombre: 'Créditos La Prueba', country: 'co', ciudad: 'Bogotá', plan: 'professional' },
  fechaHoy: '2026-12-04', kpis, hoy,
  cobradores: [{ nombre: 'Andrés', ruta: 'Centro', clientesCount: 10 }],
  moraUrgente: [], alertas: { clientesSinRuta: 0, prestamosSinPagos: 0 },
  tendencia7d: [0, 0, 0, 0, 0, 0, 96000], rotulos7d: null,
  ganancias: { interesesYaCobrados: 1, interesesPorCobrar: 1, gananciaTotal: 1, interesesHistoricosRealizados: 0, gananciaTotalAcumulada: 1 },
  cierresCaja: [], gastosDetalle: [], suscripcion: { diasRestantes: 10 }, memorias: [],
}
const ctxCobrador = { country: 'co', rutas: ['Centro'], kpis, hoy, moraUrgente: [] }

const NOMBRES = new Set(CATALOGO.map((e) => e.nombre))
/** Palabras con guion bajo: en este prompt solo pueden ser herramientas. */
const herramientasNombradas = (t) => [...new Set(t.match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? [])]

describe('prompt del dueño', () => {
  const p = buildSystemPrompt(ctxDueno)
  it('enseña a encadenar con @paso1', () => {
    expect(p).toMatch(/"@paso1"/)
    expect(p).toMatch(/create_client[\s\S]{0,200}crear_prestamo[\s\S]{0,120}clienteId[^\n]*@paso1/)
  })
  it('el cuaderno pide la fecha de inicio y lo que ya pagó, sin inventarla', () => {
    expect(p).toMatch(/fecha de inicio/i)
    expect(p).toMatch(/ya (te )?(ha )?pag/i)
  })
  it('cuando no hay herramienta, no_puedo con la pantalla', () => {
    expect(p).toMatch(/no_puedo/)
    for (const f of FUERA_DEL_CATALOGO) expect(p).toContain(f.pantalla)
  })
  it('subir la cartera: foto, Excel o dictado', () => {
    expect(p).toMatch(/Pasar mi cuaderno/)
    expect(p).toMatch(/foto/i)
    expect(p).toMatch(/Excel/)
  })
  it('un pago claro va directo a la tarjeta', () => {
    expect(p).toMatch(/la tarjeta ES la confirmación/i)
  })
  it('no nombra herramientas que no existen', () => {
    const raras = herramientasNombradas(p).filter((n) => !NOMBRES.has(n))
    expect(raras).toEqual([])
  })
})

describe('prompt del cobrador', () => {
  const p = buildSystemPromptCobrador(ctxCobrador)
  it('sabe decir dónde se hace lo que no puede', () => {
    expect(p).toMatch(/no_puedo/)
  })
  it('no nombra herramientas que no existen', () => {
    const raras = herramientasNombradas(p).filter((n) => !NOMBRES.has(n))
    expect(raras).toEqual([])
  })
})

describe('FUERA_DEL_CATALOGO', () => {
  it('cada exclusión tiene qué y pantalla', () => {
    expect(FUERA_DEL_CATALOGO.length).toBeGreaterThanOrEqual(8)
    for (const f of FUERA_DEL_CATALOGO) { expect(f.que).toBeTruthy(); expect(f.pantalla).toMatch(/→|Más|ficha/) }
  })
})
