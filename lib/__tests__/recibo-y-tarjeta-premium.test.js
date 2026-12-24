// lib/__tests__/recibo-y-tarjeta-premium.test.js
// Verifica las mejoras visuales aprobadas: Tarjeta Digital (/t/) y Comprobante PNG (Obsidiana & Oro).

import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { armarPrestamo } from '@/lib/tarjeta/datos'
import { guilloche, vistoSimple, selloCircular, marcaCF, cartulinaProgreso } from '@/lib/recibo-dibujo'

vi.mock('@/lib/prisma', () => ({ prisma: {} }))

const leer = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')
const sinNotas = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:])\/\/.*$/gm, '$1')

function crearCtxMock() {
  const ops = []
  return {
    ops,
    save: () => ops.push('save'),
    restore: () => ops.push('restore'),
    beginPath: () => ops.push('beginPath'),
    rect: (...a) => ops.push(['rect', ...a]),
    roundRect: (...a) => ops.push(['roundRect', ...a]),
    arc: (...a) => ops.push(['arc', ...a]),
    moveTo: () => {},
    lineTo: () => {},
    bezierCurveTo: () => {},
    clip: () => ops.push('clip'),
    stroke: () => ops.push('stroke'),
    fill: () => ops.push('fill'),
    fillRect: (...a) => ops.push(['fillRect', ...a]),
    fillText: (txt) => ops.push(['fillText', String(txt)]),
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    setLineDash: () => {},
    measureText: (txt) => ({ width: String(txt).length * 7 }),
  }
}

describe('Tarjeta Digital premium (/t/)', () => {
  const basePrestamo = (extra = {}) => ({
    id: 'p1', estado: 'activo', modoInteres: 'fijo', frecuencia: 'diario',
    fechaInicio: new Date('2026-10-01T05:00:00.000Z'), diasPlazo: 30,
    montoPrestado: 100000, totalAPagar: 120000, totalPagado: 24000, cuotaDiaria: 4000,
    cuotasAmortizacion: [], devengos: [],
    pagos: [
      { id: 'a', tipo: 'completo', montoPagado: 24000, fechaPago: new Date('2026-10-10T15:00:00Z'), metodoPago: 'efectivo' },
    ],
    ...extra,
  })

  it('marca esUnico correctamente para ocultar la cartulina en préstamos de pago único', () => {
    expect(armarPrestamo(basePrestamo({ frecuencia: 'diario' })).esUnico).toBe(false)
    expect(armarPrestamo(basePrestamo({ frecuencia: 'unico' })).esUnico).toBe(true)
  })

  it('conserva los anclajes de datos, el escudo anti-estafa y el aviso legal', () => {
    const src = sinNotas(leer('components/tarjeta/TarjetaCliente.jsx'))
    expect(src).toContain('data-tarjeta="negocio"')
    expect(src).toContain('data-tarjeta="saldo"')
    expect(src).toContain('data-tarjeta="pagado"')
    expect(src).toContain('data-tarjeta="cuota"')
    expect(src).toContain('Aquí no se paga ni se pide plata.')
    expect(src).toContain('Software de gestión: Control Finanzas · no presta dinero ni realiza cobros')
    expect(src).toContain('!p.esUnico && p.porcentaje != null')
    expect(src).toContain('Paz y salvo')
  })

  it('no contiene emojis en la interfaz de la tarjeta ni de AvisarPago', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u
    expect(emojiRegex.test(sinNotas(leer('components/tarjeta/TarjetaCliente.jsx')))).toBe(false)
    expect(emojiRegex.test(sinNotas(leer('components/tarjeta/AvisarPago.jsx')))).toBe(false)
  })
})

describe('Comprobante PNG Obsidiana & Oro', () => {
  it('los trazos de seguridad, sello circular, marca y cartulina corren sin errores sobre Canvas 2D', () => {
    const ctx = crearCtxMock()
    guilloche(ctx, 0, 0, 540, 320, '#E7A400', 0.12)
    vistoSimple(ctx, 100, 100, 10, '#FFFFFF', 2.4)
    selloCircular(ctx, 450, 200, 40, 'PAZ Y SALVO', 'COMPLETADO', '#F5C518', 'sans-serif', -12)
    marcaCF(ctx, 28, 900, 20, '#E7A400')
    const yFin = cartulinaProgreso(ctx, 44, 600, 452, {
      pct: 70, titulo: 'PROGRESO · CARTULINA', acento: '#12A150', saldado: false, SANS: 'sans-serif', MONO: 'monospace',
    })
    expect(yFin).toBe(668)
    const textos = ctx.ops.filter((op) => Array.isArray(op) && op[0] === 'fillText').map((op) => op[1])
    expect(textos).toContain('PAZ Y SALVO')
    expect(textos).toContain('70%')
  })

  it('BotonCompartirRecibo mantiene el tercer estado saldado, oculta cartulina en único y no inventa AL DÍA con diasMora null', () => {
    const src = sinNotas(leer('components/ui/BotonCompartirRecibo.jsx'))
    expect(src).toContain("goldLight: '#F5C518'")
    expect(src).toContain('CRÉDITO SALDADO · PAZ Y SALVO')
    expect(src).toContain("prestamo?.frecuencia === 'unico'")
    expect(src).toContain('if (pct != null && !esUnico)')
    expect(src).toContain('prestamo?.diasMora == null')
    expect(src).toContain('Software de gestión: Control Finanzas · no presta dinero ni realiza cobros')
  })
})
