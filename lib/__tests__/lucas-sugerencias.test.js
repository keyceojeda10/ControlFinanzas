// Plan 2026-12-04-lucas-super-empleado, Task 14: lo que Lucas propone sale de
// cifras reales mayores que cero, nunca de una lista fija. Máx. 3.
import { describe, it, expect } from 'vitest'
import { sugerencias, capsulaDe } from '@/lib/lucas/sugerencias'

const TODAS = ['register_payment', 'aprobar_gasto', 'ficha_cliente', 'aprobar_prestamo', 'crear_prestamo']
const base = { clientes: 20, faltanHoy: { cuantos: 0, monto: 0 }, moraFuerte: null, gastosPendientes: { cuantos: 0, monto: 0 }, prestamosPorAprobar: 0 }

describe('sugerencias', () => {
  it('sin clientes, lo primero es subir la cartera', () => {
    const s = sugerencias({ ...base, clientes: 0 }, TODAS)
    expect(s[0].texto).toBe('Sube tu cartera')
  })
  it('todo en cero: nada que proponer', () => {
    expect(sugerencias(base, TODAS)).toEqual([])
  })
  it('lo que falta por cobrar hoy, con su cifra', () => {
    const s = sugerencias({ ...base, faltanHoy: { cuantos: 10, monto: 104000 } }, TODAS)
    expect(s[0]).toMatchObject({ texto: 'Anotar los pagos que faltan', detalle: '10 clientes · $104.000' })
  })
  it('la mora fuerte va en rojo y con nombre', () => {
    const s = sugerencias({ ...base, moraFuerte: { nombre: 'Wilson Cárdenas', dias: 19, saldo: 360000 } }, TODAS)
    expect(s[0]).toMatchObject({ texto: 'Llamar a Wilson Cárdenas', detalle: '19 días sin pagar · $360.000', rojo: true, aviso: 'Wilson Cárdenas lleva 19 días sin pagar' })
  })
  it('nunca más de 3, en el orden de la spec', () => {
    const s = sugerencias({ ...base, faltanHoy: { cuantos: 2, monto: 1 }, gastosPendientes: { cuantos: 1, monto: 25000 }, moraFuerte: { nombre: 'A', dias: 20, saldo: 1 }, prestamosPorAprobar: 2 }, TODAS)
    expect(s).toHaveLength(3)
    expect(s.map((x) => x.texto)).toEqual(['Anotar los pagos que faltan', 'Revisar los gastos por aprobar', 'Llamar a A'])
  })
  it('sin la herramienta no se propone (el cobrador no aprueba gastos)', () => {
    const s = sugerencias({ ...base, gastosPendientes: { cuantos: 1, monto: 25000 } }, ['register_payment'])
    expect(s).toEqual([])
  })
})

describe('capsulaDe', () => {
  it('nada que decir: null', () => { expect(capsulaDe([])).toBeNull() })
  it('una sola', () => {
    expect(capsulaDe([{ texto: 'x', detalle: 'd', aviso: 'algo' }])).toEqual({ linea1: '1 cosa para ti', linea2: 'algo' })
  })
  it('varias: el aviso de la más urgente (la roja si hay)', () => {
    const c = capsulaDe([{ texto: 'a', aviso: 'A' }, { texto: 'b', aviso: 'Wilson lleva 19 días sin pagar', rojo: true }, { texto: 'c', aviso: 'C' }])
    expect(c).toEqual({ linea1: '3 cosas para ti', linea2: 'Wilson lleva 19 días sin pagar' })
  })
})
