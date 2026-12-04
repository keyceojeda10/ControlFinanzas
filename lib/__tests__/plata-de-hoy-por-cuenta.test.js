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

const { repartoDeLaPlata, faltaTrasCarga, anotarPlataDeHoyPorCuenta, cuentasDeLaPlataSonDelNegocio, filasConSaldo, loQueDiceConLoQueHay, REF_PLATA_DE_HOY } = await import('@/lib/dinero/plata-de-hoy')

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

/* Encontrado en el espejo (Task 6): quien contesta solo el efectivo y deja
   fuera su Nequi con $200.000 quedaba con «Capital sin repartir −$200.000».
   Las cuentas con plata salen en la pregunta, y en blanco no cambian. */
describe('lo que dice con lo que hay', () => {
  const saldos = [
    { key: 'efectivo', nombre: 'Efectivo', neto: -580000, tipoCuenta: 'efectivo' },
    { key: 'nq1', nombre: 'Nequi', neto: 200000, tipoCuenta: 'transferencia' },
    { key: 'dv1', nombre: 'Daviplata', neto: 0, tipoCuenta: 'transferencia' },
    { key: 'sin_cuenta', nombre: 'Ajustes sin cuenta', neto: -5000, tipoCuenta: 'ajuste' },
  ]

  it('las filas de arranque: el efectivo y las cuentas que tienen plata', () => {
    expect(filasConSaldo(saldos)).toEqual([{ cuenta: 'efectivo', monto: '' }, { cuenta: 'nq1', monto: '' }])
    expect(filasConSaldo([])).toEqual([{ cuenta: 'efectivo', monto: '' }])
  })

  it('una cuenta en blanco se queda con lo que tiene; una escrita, con lo escrito', () => {
    expect(loQueDiceConLoQueHay([{ cuenta: 'efectivo', monto: '150000' }, { cuenta: 'nq1', monto: '' }], saldos))
      .toEqual([{ cuenta: 'efectivo', monto: 150000 }, { cuenta: 'nq1', monto: 200000 }])
  })

  it('una cuenta en blanco sin saldo no entra; si nada se escribió, no hay respuesta', () => {
    expect(loQueDiceConLoQueHay([{ cuenta: 'efectivo', monto: '0' }, { cuenta: 'dv1', monto: '' }], saldos)).toEqual([{ cuenta: 'efectivo', monto: 0 }])
    expect(loQueDiceConLoQueHay([{ cuenta: 'efectivo', monto: '' }, { cuenta: 'nq1', monto: '' }], saldos)).toBeNull()
  })

  it('un saldo negativo en blanco no se trae (no se puede tener menos de cero)', () => {
    expect(loQueDiceConLoQueHay([{ cuenta: 'nq1', monto: '10' }, { cuenta: 'efectivo', monto: '' }], saldos)).toEqual([{ cuenta: 'nq1', monto: 10 }])
  })
})

describe('el total que se ve mientras escribe', () => {
  const saldos = [{ key: 'efectivo', nombre: 'Efectivo', neto: -380000, tipoCuenta: 'efectivo' }, { key: 'nq1', nombre: 'Nequi', neto: 100000, tipoCuenta: 'transferencia' }]
  it('cuenta lo escrito y lo que se queda igual, aunque no haya escrito nada', async () => {
    const { totalDicho } = await import('@/lib/dinero/plata-de-hoy-filas')
    expect(totalDicho([{ cuenta: 'efectivo', monto: '' }, { cuenta: 'nq1', monto: '' }], saldos)).toBe(100000)
    expect(totalDicho([{ cuenta: 'efectivo', monto: '800000' }, { cuenta: 'nq1', monto: '' }], saldos)).toBe(900000)
    expect(totalDicho([{ cuenta: 'efectivo', monto: '800000' }, { cuenta: 'nq1', monto: '0' }], saldos)).toBe(800000)
  })
})
