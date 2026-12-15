import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { leerAnulado, anuladosParaReemplazar, marcaDeFecha } from '@/lib/dinero/reemplazo-anulado'

/* 14 dic 2026. Simón pintura (Prestamos juan): anotó $100.000 como abono a
 * capital el 5 dic, lo anuló el 11 (día cerrado → «NO se quitó del capital») y
 * lo registró de nuevo HOY como pago normal: la plata contada dos veces. Se
 * corrigió a mano devolviendo el pago a su fecha y quitando el asiento doble. */

const DETALLE = 'Anuló pago de 100000 (capital) del préstamo pre1. NO se quitó del capital: el cobro entró otro día y esa caja ya se cuadró'

describe('lo que dice el registro de la anulación', () => {
  it('monto, tipo y la fecha en que se cobró', () => {
    const f = new Date('2026-12-05T23:55:37.000Z')
    expect(leerAnulado(DETALLE + marcaDeFecha(f))).toEqual({ monto: 100000, tipo: 'capital', prestamoId: 'pre1', fechaPago: f })
  })
  it('sin la fecha (anulados de antes) no se puede reemplazar', () => {
    expect(leerAnulado(DETALLE)).toBeNull()
  })
  it('el lector del Historial sigue entendiendo la frase con la fecha al final', async () => {
    const { leerSuceso, montoDeDetalle } = await import('@/lib/adaptadores/actividad')
    const detalle = DETALLE + marcaDeFecha(new Date('2026-12-05T23:55:37Z'))
    expect(leerSuceso({ accion: 'anular_pago', detalle }).detalle).toBe('Abono a capital de $100.000 · no se quitó de la caja: entró otro día')
    expect(montoDeDetalle(detalle)).toBe(0)
  })
})

function dbFalsa(logs) {
  return {
    actividadLog: {
      findMany: async () => logs,
      findFirst: async ({ where }) => logs.find((l) => l.entidadId === where.entidadId && l.detalle?.includes(where.detalle.contains)) ?? null,
    },
  }
}

describe('anuladosParaReemplazar', () => {
  const f = new Date('2026-12-05T23:55:37.000Z')
  const anul = (id, prestamo = 'pre1') => ({ entidadId: id, createdAt: new Date(), userId: 'u1', detalle: DETALLE.replace('pre1', prestamo) + marcaDeFecha(f) })
  it('ofrece el anulado de un día cerrado de ESTE préstamo', async () => {
    const r = await anuladosParaReemplazar(dbFalsa([anul('pg1')]), { organizationId: 'o', prestamoId: 'pre1' })
    expect(r).toEqual([expect.objectContaining({ id: 'pg1', monto: 100000, fechaPago: f })])
  })
  it('no ofrece el de otro préstamo ni el que ya se reemplazó', async () => {
    const hecho = { entidadId: 'pg2', createdAt: new Date(), userId: 'u1', detalle: 'Pago anulado reemplazado por pgX' }
    const r = await anuladosParaReemplazar(dbFalsa([anul('pg1', 'otro'), anul('pg2'), hecho]), { organizationId: 'o', prestamoId: 'pre1' })
    expect(r).toEqual([])
  })
})

describe('el servidor', () => {
  const anular = readFileSync('app/api/pagos/[id]/route.js', 'utf8')
  const pagar = readFileSync('app/api/prestamos/[id]/pagos/route.js', 'utf8')
  it('la anulación de un día cerrado deja escrita la fecha del cobro', () => {
    expect(anular).toMatch(/marcaDeFecha\(pago\.fechaPago\)/)
  })
  it('el pago que reemplaza vuelve a la fecha del anulado', () => {
    expect(pagar).toMatch(/fechaDelPago = anulado\.fechaPago/)
  })
  it('y su asiento no mueve la bolsa: esa plata ya se contó', () => {
    expect(pagar).toMatch(/noMueveCapital: !!anulado/)
  })
  it('y deja la marca para no ofrecerlo otra vez', () => {
    expect(pagar).toMatch(/entidadId: anulado\.id, detalle: `\$\{TEXTO_PAGO_REEMPLAZADO\}/)
  })
})

describe('el recibo del pago que reemplaza', () => {
  const hoja = readFileSync('components/prestamos/RegistrarPago.jsx', 'utf8')
  it('lleva la fecha del pago anulado, no la de hoy', () => {
    expect(hoja).toMatch(/const fechaDelRecibo = reemplazo\.reemplazaAnulado \? anuladoReciente\.fechaPago : new Date\(\)\.toISOString\(\)/)
    const unSoloPago = hoja.slice(hoja.indexOf('const pagoId = data.saldoAntesDelPagoId'))
    expect(unSoloPago).toMatch(/const pagoParaWA = \{ id: pagoId, montoPagado: m, tipo, fechaPago: fechaDelRecibo,/)
  })
  it('y la pantalla de cobro hecho dice el día, no la hora de ahora', () => {
    expect(hoja).toMatch(/cuando=\{pagoGuardado\.reemplazaAnulado \? anuladoReciente\?\.delDia :/)
  })
})

/* La app corta a los 8 s. Con señal mala el servidor guardaba el pago que
 * reemplaza, el teléfono no recibía respuesta y lo metía en la cola: recibo
 * con la fecha de hoy y, si el envío no llegó, la cola lo subía como un pago
 * nuevo de hoy — la plata contada dos veces otra vez. */
describe('sin señal, el pago que reemplaza sigue siendo el mismo', () => {
  const hoja = readFileSync('components/prestamos/RegistrarPago.jsx', 'utf8')
  const cola = readFileSync('lib/offline.js', 'utf8')
  const pagar = readFileSync('app/api/prestamos/[id]/pagos/route.js', 'utf8')
  it('la copia de la cola lleva cuál anulado reemplaza', () => {
    expect(hoja).toMatch(/guardarPagoPendiente\(\{\n\s+prestamoId,\n\s+\.\.\.entrada,\n\s+\.\.\.reemplazo,/)
  })
  it('y el recibo sin señal también dice la fecha del anulado', () => {
    expect(hoja).toMatch(/const pagoOffline = \{ montoPagado: m, tipo, fechaPago: fechaDelRecibo, offline: true \}/)
  })
  it('la cola lo sube al servidor', () => {
    expect(cola).toMatch(/\.\.\.\(pago\.reemplazaAnulado \? \{ reemplazaAnulado: pago\.reemplazaAnulado \} : \{\}\)/)
  })
  it('y el servidor lo acepta aunque venga de la cola', () => {
    expect(pagar).toMatch(/if \(typeof reemplazaAnulado === 'string' && reemplazaAnulado\) \{/)
  })
})
