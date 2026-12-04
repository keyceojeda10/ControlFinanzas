// 4 dic 2026: «1 préstamo sin pagos hace más de 7 días» salía para un préstamo
// entregado HOY (recorrido de un negocio nuevo en el espejo). Sin ningún pago,
// los 7 días cuentan desde que empezó. La alerta y la lista que abre, igual.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')

describe('sin pagos hace más de 7 días', () => {
  it('el dashboard cuenta desde el último pago o, si no hay, desde que empezó', () => {
    const r = leer('app/api/dashboard/resumen/route.js')
    expect(r).toMatch(/const desdeCuandoSinPagar = p\.ultimoPagoAt \?\? p\.fechaInicio\n\s*if \(desdeCuandoSinPagar && new Date\(desdeCuandoSinPagar\) < hace7dias\) \{/)
    expect(r).not.toMatch(/if \(!p\.ultimoPagoAt \|\| /)
    expect(r).not.toMatch(/\{ ultimoPagoAt: null \},/)
  })
  it('la lista que abre la alerta usa la misma regla', () => {
    const l = leer('app/api/prestamos/route.js')
    expect(l).toMatch(/\{ ultimoPagoAt: null, fechaInicio: \{ lt: new Date\(Date\.now\(\) - sinPagosDias \* 24 \* 60 \* 60 \* 1000\) \} \},/)
    expect(l).not.toMatch(/\{ ultimoPagoAt: null \},/)
  })
})
