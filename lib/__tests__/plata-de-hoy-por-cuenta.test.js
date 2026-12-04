import { describe, it, expect, vi, beforeEach } from 'vitest'

/* La plata de hoy, repartida por cuenta (plan 2026-12-04-capital-correcto,
   Task 1). La persona dice cuánto tiene en cada cuenta; cada una queda en lo
   dicho y el capital entero en la suma. Lo que no cuadra va a «Capital sin
   repartir», nunca a una cuenta que la persona no nombró. */

const registrados = []
let cuentasDeLaBase = []
vi.mock('@/lib/capital', async (importOriginal) => {
  const real = await importOriginal()
  return {
    ...real,
    getSaldosPorCuenta: vi.fn(async () => cuentasDeLaBase),
    registrarMovimientoCapital: vi.fn(async (_tx, mov) => { registrados.push(mov) }),
  }
})

const { repartoDeLaPlata, faltaTrasCarga, anotarPlataDeHoyPorCuenta, cuentasDeLaPlataSonDelNegocio, REF_PLATA_DE_HOY } = await import('@/lib/dinero/plata-de-hoy')

const cuentas = [
  { key: 'efectivo', nombre: 'Efectivo', neto: -300000, tipoCuenta: 'efectivo' },
  { key: 'nq1', nombre: 'Nequi', neto: 50000, tipoCuenta: 'transferencia' },
  { key: 'dv1', nombre: 'Daviplata', neto: 20000, tipoCuenta: 'transferencia' },
  { key: 'sin_registrar', nombre: 'Sin registrar', neto: -284000, tipoCuenta: 'sin_registrar' },
]
const antes = -514000
const dice = [{ cuenta: 'efectivo', monto: 800000 }, { cuenta: 'nq1', monto: 200000 }]

describe('repartoDeLaPlata', () => {
  it('cada cuenta dicha queda en lo dicho', () => {
    const r = repartoDeLaPlata({ antes, cuentas, dice })
    expect(r.find((x) => x.cuenta === 'efectivo').diferencia).toBe(1100000)
    expect(r.find((x) => x.cuenta === 'nq1').diferencia).toBe(150000)
  })

  it('el total del capital queda en la suma dicha; lo que no cuadra va sin repartir', () => {
    const r = repartoDeLaPlata({ antes, cuentas, dice })
    expect(antes + r.reduce((a, x) => a + x.diferencia, 0)).toBe(1000000)
    expect(r.find((x) => x.cuenta === 'sin_repartir').diferencia).toBe(1000000 - antes - 1100000 - 150000)
  })

  it('una cuenta no nombrada (Daviplata) no se toca', () => {
    const r = repartoDeLaPlata({ antes, cuentas, dice })
    expect(r.find((x) => x.cuenta === 'dv1')).toBeUndefined()
  })

  it('una cuenta dicha que aún no tiene movimientos parte de cero', () => {
    const r = repartoDeLaPlata({ antes: 0, cuentas: [], dice: [{ cuenta: 'nuevo', monto: 300000 }] })
    expect(r).toEqual([{ cuenta: 'nuevo', diferencia: 300000 }])
  })

  it('sin diferencia no devuelve filas', () => {
    expect(repartoDeLaPlata({ antes: 0, cuentas: [{ key: 'efectivo', neto: 0, tipoCuenta: 'efectivo' }], dice: [{ cuenta: 'efectivo', monto: 0 }] })).toEqual([])
  })
})

describe('faltaTrasCarga', () => {
  it('pregunta si la carga bajó la caja y aún no contestó después', () => {
    expect(faltaTrasCarga({ netoDeLaCarga: -500000, contestoDespues: false })).toBe(true)
    expect(faltaTrasCarga({ netoDeLaCarga: -500000, contestoDespues: true })).toBe(false)
    expect(faltaTrasCarga({ netoDeLaCarga: 0, contestoDespues: false })).toBe(false)
    expect(faltaTrasCarga({ netoDeLaCarga: 120000, contestoDespues: false })).toBe(false)
  })
})

describe('anotarPlataDeHoyPorCuenta', () => {
  beforeEach(() => { registrados.length = 0; cuentasDeLaBase = cuentas })
  const tx = { $queryRaw: vi.fn(async () => [{ id: 'cap1', saldo: antes }]) }

  it('un asiento por cuenta, con su cuenta, y la caja queda en la suma dicha', async () => {
    const r = await anotarPlataDeHoyPorCuenta(tx, { organizationId: 'o1', dice, usuarioId: 'u1', fecha: '4 dic' })
    expect(r).toEqual({ antes, despues: 1000000, asentado: 1514000 })
    const ef = registrados.find((m) => m.metodoPago === 'efectivo')
    expect(ef).toMatchObject({ tipo: 'capital_inicial', monto: 1100000, referenciaTipo: REF_PLATA_DE_HOY })
    expect(registrados.find((m) => m.metodoPagoId === 'nq1')).toMatchObject({ metodoPago: 'transferencia', monto: 150000 })
    const sin = registrados.find((m) => !m.metodoPago)
    expect(sin).toMatchObject({ monto: 264000 })
    const firmado = (m) => (m.direccion === 'egreso' ? -m.monto : m.monto)
    expect(registrados.reduce((a, m) => a + firmado(m), 0)).toBe(1514000)
  })

  it('las entradas van antes que las salidas', async () => {
    cuentasDeLaBase = [{ key: 'efectivo', nombre: 'Efectivo', neto: 900000, tipoCuenta: 'efectivo' }]
    tx.$queryRaw.mockResolvedValueOnce([{ id: 'cap1', saldo: 900000 }])
    await anotarPlataDeHoyPorCuenta(tx, { organizationId: 'o1', dice: [{ cuenta: 'efectivo', monto: 100000 }, { cuenta: 'nq1', monto: 500000 }], usuarioId: 'u1', fecha: '4 dic' })
    const idxEgreso = registrados.findIndex((m) => m.direccion === 'egreso')
    expect(idxEgreso).toBeGreaterThan(registrados.findIndex((m) => m.metodoPagoId === 'nq1'))
    expect(registrados[idxEgreso]).toMatchObject({ tipo: 'ajuste', metodoPago: 'efectivo', monto: 800000 })
  })

  it('rechaza un monto negativo o que no es número', async () => {
    await expect(anotarPlataDeHoyPorCuenta(tx, { organizationId: 'o1', dice: [{ cuenta: 'efectivo', monto: -5 }], usuarioId: 'u1', fecha: '4 dic' })).rejects.toThrow('MONTO_INVALIDO')
    await expect(anotarPlataDeHoyPorCuenta(tx, { organizationId: 'o1', dice: [{ cuenta: 'efectivo', monto: 'x' }], usuarioId: 'u1', fecha: '4 dic' })).rejects.toThrow('MONTO_INVALIDO')
  })
})

describe('cuentasDeLaPlataSonDelNegocio', () => {
  const db = (n) => ({ metodoPago: { count: vi.fn(async () => n) } })

  it('el efectivo siempre es del negocio', async () => {
    expect(await cuentasDeLaPlataSonDelNegocio(db(0), 'o1', [{ cuenta: 'efectivo', monto: 1 }])).toBe(true)
  })
  it('una cuenta de otro negocio, o sin id, no', async () => {
    expect(await cuentasDeLaPlataSonDelNegocio(db(0), 'o1', [{ cuenta: 'ajena', monto: 1 }])).toBe(false)
    expect(await cuentasDeLaPlataSonDelNegocio(db(1), 'o1', [{ cuenta: '', monto: 1 }])).toBe(false)
    expect(await cuentasDeLaPlataSonDelNegocio(db(1), 'o1', [])).toBe(false)
  })
  it('una cuenta activa del negocio, sí', async () => {
    expect(await cuentasDeLaPlataSonDelNegocio(db(1), 'o1', [{ cuenta: 'efectivo', monto: 1 }, { cuenta: 'nq1', monto: 2 }])).toBe(true)
  })
})
