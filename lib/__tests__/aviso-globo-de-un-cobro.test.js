import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { avisoGloboDeUnCobro } from '@/lib/prestamos/aviso-globo'

/* Soporte de Prestamos juan, 11 dic 2026: un globo de $7.000.000 al 10 % a 30
 * días. El cliente pagó los $700.000 del interés y salió en mora, porque con un
 * solo cobro vence TODO ese día. Nada lo decía al crearlo. */
const fmt = (n) => `$${Math.round(n).toLocaleString('es-CO')}`

describe('avisoGloboDeUnCobro', () => {
  it('globo con un solo cobro: dice que ese día vence todo y qué hacer', () => {
    const t = avisoGloboDeUnCobro({ modoInteres: 'solo_interes', sinPlazo: false, numPeriodos: 1, totalAPagar: 7700000, frecuencia: 'mensual' }, fmt)
    expect(t).toMatch(/vence todo/)
    expect(t).toContain('7.700.000')
    expect(t).toMatch(/más meses/)
    expect(t).toMatch(/Sin fecha de vencimiento/)
  })
  it('nada con más de un cobro, sin plazo, o en otro modo', () => {
    expect(avisoGloboDeUnCobro({ modoInteres: 'solo_interes', sinPlazo: false, numPeriodos: 4, totalAPagar: 1, frecuencia: 'mensual' }, fmt)).toBe(null)
    expect(avisoGloboDeUnCobro({ modoInteres: 'solo_interes', sinPlazo: true, numPeriodos: 1, totalAPagar: 1, frecuencia: 'mensual' }, fmt)).toBe(null)
    expect(avisoGloboDeUnCobro({ modoInteres: 'fijo', sinPlazo: false, numPeriodos: 1, totalAPagar: 1, frecuencia: 'mensual' }, fmt)).toBe(null)
  })
  it('la unidad sigue la frecuencia', () => {
    expect(avisoGloboDeUnCobro({ modoInteres: 'solo_interes', sinPlazo: false, numPeriodos: 1, totalAPagar: 1000, frecuencia: 'quincenal' }, fmt)).toMatch(/más quincenas/)
  })
  it('sale en las tres vistas del formulario', () => {
    const src = readFileSync('app/(dashboard)/prestamos/nuevo/page.jsx', 'utf8')
    expect((src.match(/<AvisoGlobo calculo=\{calculo\}/g) ?? []).length).toBe(3)
  })
})
