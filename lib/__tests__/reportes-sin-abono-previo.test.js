import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { calcularContador } from '@/lib/reportes/contador'
import { interesCobradoDeLosPrestamos } from '@/lib/dinero/interes-cobrado'

/* 11 dic 2026. Al darle a Lucas la ganancia entre dos fechas con la cuenta del
 * informe «Para el contador», salió que ese informe y el Inicio no dan lo mismo
 * para un negocio que pasó su cuaderno en el periodo: el informe contaba el
 * ABONO PREVIO (lo que el cliente pagó antes de entrar al sistema) como cobrado
 * ese mes. El Inicio no lo cuenta, por decisión de Carlos del 18 oct
 * (lib/dinero/abono-previo.js). Medido en producción: en noviembre, 74 abonos
 * previos en 10 negocios, unos $22,5 millones. */

const d = (s) => new Date(s)
const VENTANA = { desde: d('2026-11-01T05:00:00Z'), hasta: d('2026-12-01T05:00:00Z') }
const MIGRADO = {
  montoPrestado: 1000000,
  totalAPagar: 1200000,
  modoInteres: 'lineal',
  cuotasAmortizacion: [
    { numeroPeriodo: 1, cuotaTotal: 600000, interes: 100000 },
    { numeroPeriodo: 2, cuotaTotal: 600000, interes: 100000 },
  ],
  pagos: [
    // Lo que ya había pagado en el cuaderno: se apunta con fecha de inicio, dentro del mes.
    { montoPagado: 600000, fechaPago: d('2026-11-03T05:00:00Z'), nota: 'Abono previo (préstamo en curso)' },
    // Un cobro de verdad, en el sistema.
    { montoPagado: 600000, fechaPago: d('2026-11-20T15:00:00Z') },
  ],
}

describe('el informe del contador no cuenta el abono previo como cobrado en el periodo', () => {
  const r = calcularContador({ prestamos: [MIGRADO], gastos: [], ...VENTANA })
  it('solo el cobro de verdad: recaudado 600.000, interés 100.000', () => {
    expect(r.recaudado).toBe(600000)
    expect(r.interes).toBe(100000)
    expect(r.capitalRecuperado).toBe(500000)
  })
  it('el mismo interés que el Inicio para el mismo periodo', () => {
    const inicio = interesCobradoDeLosPrestamos([MIGRADO], { desde: VENTANA.desde, hasta: new Date(VENTANA.hasta.getTime() - 1) })
    expect(r.interes).toBe(inicio)
  })
})

describe('«Lo que entró» tampoco', () => {
  it('la ruta salta el abono previo como el Inicio', () => {
    const src = readFileSync('app/api/reportes/ingresos/route.js', 'utf8')
    expect(src).toMatch(/if \(fila\.previo\) continue/)
  })
})
