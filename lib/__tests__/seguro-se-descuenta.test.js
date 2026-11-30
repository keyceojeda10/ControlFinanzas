// Inversiones fénix (30 nov 2026): «yo hice un préstamo de 1.500.000 y de ese
// 1.500.000 yo desconté 75 de seguro… no se me refleja por ningún lado, ni
// cuando hago los cierres del día». PRESTA MIL lo cobra aparte. Decisión de
// Carlos: lo dice cada negocio; por defecto, aparte.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { seguroADescontar, marcaSeguroDescontado, seguroDelAsiento } from '@/lib/dinero/seguro'
import { parejaDeLaEdicion } from '@/lib/dinero/editar-monto'
import { resumirLibro, lineasDeLaBanda } from '@/lib/dinero/conciliacion'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')

describe('cuánto se descuenta', () => {
  it('aparte (por defecto) no descuenta nada', () => {
    expect(seguroADescontar({ seguroSeDescuenta: false, seguro: true, montoSeguro: 75000 })).toBe(0)
    expect(seguroADescontar({ seguroSeDescuenta: undefined, seguro: true, montoSeguro: 75000 })).toBe(0)
  })
  it('descontado: el seguro, redondeado', () => {
    expect(seguroADescontar({ seguroSeDescuenta: true, seguro: true, montoSeguro: 75000 })).toBe(75000)
    expect(seguroADescontar({ seguroSeDescuenta: true, seguro: true, montoSeguro: '10000.4' })).toBe(10000)
  })
  it('sin seguro, o en cero, nada', () => {
    expect(seguroADescontar({ seguroSeDescuenta: true, seguro: false, montoSeguro: 75000 })).toBe(0)
    expect(seguroADescontar({ seguroSeDescuenta: true, seguro: true, montoSeguro: null })).toBe(0)
    expect(seguroADescontar({ seguroSeDescuenta: true, seguro: true, montoSeguro: -5 })).toBe(0)
  })
  it('la marca del asiento se lee de vuelta al peso', () => {
    expect(marcaSeguroDescontado(75000)).toBe(' (descontado seguro $75.000)')
    expect(marcaSeguroDescontado(0)).toBe('')
    expect(seguroDelAsiento(`Desembolso préstamo a Ana${marcaSeguroDescontado(1250000)}`)).toBe(1250000)
    expect(seguroDelAsiento('Desembolso préstamo a Ana')).toBe(0)
    expect(seguroDelAsiento(null)).toBe(0)
  })
})

describe('editar un préstamo con el seguro descontado', () => {
  it('préstamo nuevo: devuelve lo que salió y saca el monto menos el seguro', () => {
    // Prestó 1.500.000 con 75.000 descontados (salieron 1.425.000) y lo sube a 2.000.000.
    expect(parejaDeLaEdicion({ montoAnterior: 1_500_000, montoNuevo: 2_000_000, efectivoAnterior: 1_425_000, seguroNuevo: 75_000, seguroAnterior: 75_000 }))
      .toEqual({ devuelve: 1_425_000, sale: 1_925_000, absorbido: 0 })
  })
  it('renovación sin cambiar nada: los billetes no se mueven (el #51 restaba el seguro dos veces)', () => {
    // Debía 300.000, renovó a 500.000: bruto 200.000, seguro 10.000, salieron 190.000.
    const p = parejaDeLaEdicion({ montoAnterior: 500_000, montoNuevo: 500_000, efectivoAnterior: 190_000, esRenovacion: true, seguroNuevo: 10_000, seguroAnterior: 10_000 })
    expect(p.absorbido).toBe(300_000)
    expect(p.sale).toBe(p.devuelve)
  })
  it('con el seguro aparte, todo como antes', () => {
    expect(parejaDeLaEdicion({ montoAnterior: 500_000, montoNuevo: 500_000, efectivoAnterior: 200_000, esRenovacion: true }))
      .toEqual({ devuelve: 200_000, sale: 200_000, absorbido: 300_000 })
  })
})

describe('la caja: el libro dice cuánto seguro se quedó', () => {
  const asiento = (o) => ({ saldoAnterior: 0, saldoNuevo: 0, createdAt: '2026-11-30T20:00:00Z', ...o })
  const desembolso = asiento({ tipo: 'desembolso', monto: 1_425_000, referenciaId: 'p1', referenciaTipo: 'prestamo', descripcion: `Desembolso préstamo a Geidys${marcaSeguroDescontado(75_000)}`, saldoAnterior: 2_000_000, saldoNuevo: 575_000 })

  it('«Lo que prestaste» es lo que salió, y la línea lleva el seguro aparte sin cambiar la suma', () => {
    const libro = resumirLibro([desembolso], 2_000_000)
    expect(libro.desembolsos).toBe(1_425_000)
    expect(libro.segurosDescontados).toBe(75_000)
    const banda = lineasDeLaBanda({ libro, saldo: 575_000 })
    const prestaste = banda.lineas.find((l) => l.id === 'desembolsos')
    expect(prestaste).toMatchObject({ monto: 1_425_000, seguroDescontado: 75_000 })
    expect(banda.cuadra).toBe(true)
  })

  it('si una edición del mismo día deshace el desembolso, su seguro también sale', () => {
    const reverso = asiento({ tipo: 'ajuste', direccion: 'ingreso', monto: 1_425_000, referenciaId: 'p1', referenciaTipo: 'prestamo', descripcion: 'Reverso desembolso - edición préstamo (anterior $1.425.000)', saldoAnterior: 575_000, saldoNuevo: 2_000_000, createdAt: '2026-11-30T20:05:00Z' })
    const nuevo = asiento({ tipo: 'desembolso', monto: 1_925_000, referenciaId: 'p1', referenciaTipo: 'prestamo', descripcion: `Desembolso actualizado - edición préstamo ($1.925.000)${marcaSeguroDescontado(75_000)}`, saldoAnterior: 2_000_000, saldoNuevo: 75_000, createdAt: '2026-11-30T20:06:00Z' })
    const libro = resumirLibro([desembolso, reverso, nuevo], 2_000_000)
    expect(libro.desembolsos).toBe(1_925_000)
    expect(libro.segurosDescontados).toBe(75_000)
  })

  it('editar tres veces el mismo día: «Lo que prestaste» es el último, sin descuadre (medido en el espejo)', () => {
    let saldo = 2_000_000
    const mov = (tipo, monto, descripcion, i) => {
      const antes = saldo; saldo += tipo === 'desembolso' ? -monto : monto
      return asiento({ tipo, monto, referenciaId: 'e1', referenciaTipo: 'prestamo', descripcion, saldoAnterior: antes, saldoNuevo: saldo, createdAt: `2026-11-30T20:0${i}:00Z` })
    }
    const lista = [
      mov('desembolso', 190_000, `Desembolso préstamo a Lewis${marcaSeguroDescontado(10_000)}`, 0),
      mov('ajuste', 190_000, 'Reverso desembolso - edición préstamo (anterior $190.000)', 1),
      mov('desembolso', 290_000, `Desembolso actualizado - edición préstamo ($290.000)${marcaSeguroDescontado(10_000)}`, 2),
      mov('ajuste', 290_000, 'Reverso desembolso - edición préstamo (anterior $290.000)', 3),
      mov('desembolso', 280_000, `Desembolso actualizado - edición préstamo ($280.000)${marcaSeguroDescontado(20_000)}`, 4),
      mov('ajuste', 280_000, 'Reverso desembolso - edición préstamo (anterior $280.000)', 5),
      mov('desembolso', 300_000, 'Desembolso actualizado - edición préstamo ($300.000)', 6),
    ]
    const libro = resumirLibro(lista, 2_000_000)
    expect(libro.desembolsos).toBe(300_000)
    expect(libro.ajustes).toBe(0)
    expect(libro.segurosDescontados).toBe(0)
  })

  it('aparte: ni rastro', () => {
    const libro = resumirLibro([asiento({ tipo: 'desembolso', monto: 1_500_000, referenciaId: 'p2', referenciaTipo: 'prestamo', descripcion: 'Desembolso préstamo a Ana', saldoAnterior: 2_000_000, saldoNuevo: 500_000 })], 2_000_000)
    expect(libro.segurosDescontados).toBe(0)
    expect(lineasDeLaBanda({ libro, saldo: 500_000 }).lineas.find((l) => l.id === 'desembolsos').seguroDescontado).toBeUndefined()
  })
})

describe('cableado (anclado en el código)', () => {
  it('aprobar, renovar y editar deciden con la misma función', () => {
    expect(leer('app/api/prestamos/[id]/aprobar/route.js')).toMatch(/monto: Number\(prestamo\.montoPrestado\) - seguroDescontado,/)
    expect(leer('app/api/prestamos/[id]/renovar/route.js')).toMatch(/seguroADescontar\(\{ seguroSeDescuenta: orgConfig\?\.seguroSeDescuenta/)
    const editar = leer('app/api/prestamos/[id]/route.js')
    expect(editar).toMatch(/seguroNuevo: seguroNuevoNum,\n\s+seguroAnterior: seguroAnteriorNum,/)
    // Solo si el seguro cambia en ESTA edición: corregir la tasa no mete plata a la caja.
    expect(editar).toMatch(/&& seguroAntes !== seguroDespues && seguroNuevoNum !== seguroAnteriorNum/)
  })
  it('el ajuste está en Configuración y en la API, con su rastro', () => {
    const api = leer('app/api/configuracion/organizacion/route.js')
    expect(api).toMatch(/\.\.\.\(seguroSeDescuenta !== undefined && \{ seguroSeDescuenta: !!seguroSeDescuenta \}\)/)
    expect(api).toMatch(/seguroSeDescuenta: 'El seguro se descuenta de lo que entregas'/)
    expect(leer('app/(dashboard)/configuracion/page.jsx')).toMatch(/>El seguro se descuenta de lo que entregas</)
    expect(leer('prisma/schema.prisma')).toMatch(/seguroSeDescuenta Boolean\s+@default\(false\)/)
  })
  it('las cajas lo enseñan y el flujo del administrador no lo suma', () => {
    expect(leer('components/pantallas/Caja.jsx')).toMatch(/concepto="ya sin el seguro que descontaste"/)
    // En el PC, como detalle (sangrado y gris): no es un sumando más del grupo «Sale».
    expect(leer('components/pantallas/CajaEscritorio.jsx')).toMatch(/<Linea key=\{`\$\{l\.id\}-seguro`\} sub etiqueta="ya sin el seguro que descontaste"/)
    expect(leer('app/(dashboard)/caja/page.jsx')).toMatch(/textoSeguro: formatMoney\(l\.seguroDescontado\)/)
    expect(leer('components/caja/CajaCobradorDetalle.jsx')).toMatch(/const flujoRuta = ruta\.cobradoDia - ruta\.prestadoDia\n/)
  })
})
