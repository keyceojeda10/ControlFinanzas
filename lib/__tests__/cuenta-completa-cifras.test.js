// La hoja Cartera del Excel trae TODOS los préstamos. Solo el activo debe algo.
// Soporte del 29 nov: un cancelado salía con $1.458.947 de capital restante y
// la suma de la columna no cuadraba con «En la calle» de Capital.
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/prisma', () => ({ prisma: {} }))

const { cifrasDeLaFila } = await import('@/lib/reportes/cuenta-completa')

const base = {
  montoPrestado: 2_000_000,
  totalAPagar: 2_400_000,
  totalPagado: 400_000,
  cuotaDiaria: 100_000,
  frecuencia: 'diario',
  modoInteres: 'fijo',
  tasaInteres: 20,
  diasPlazo: 24,
  fechaInicio: new Date('2026-11-01T00:00:00Z'),
  fechaFin: new Date('2026-11-25T00:00:00Z'),
  pagos: [{ monto: 400_000, fecha: new Date('2026-11-05T00:00:00Z') }],
}

describe('cifrasDeLaFila', () => {
  it.each(['cancelado', 'completado', 'pendiente_aprobacion'])('un préstamo %s no debe nada', (estado) => {
    expect(cifrasDeLaFila({ ...base, estado }, [], [])).toEqual({
      saldo: 0, capitalRestante: 0, diasMora: 0, atraso: 0, proximoCobro: '',
    })
  })

  it('un préstamo activo conserva lo que debe', () => {
    const c = cifrasDeLaFila({ ...base, estado: 'activo' }, [], [])
    expect(c.saldo).toBeGreaterThan(0)
    expect(c.capitalRestante).toBeGreaterThan(0)
  })
})
