// lib/__tests__/ritual-cierre-resumen-2026.test.js
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import {
  armarResumen,
  armarResumenSemana,
  textoParaCompartirSemana,
} from '@/lib/resumen-del-dia'

const leer = (ruta) => fs.readFileSync(ruta, 'utf8')

describe('Punto #8 · Ritual de Cierre + Resumen Diario y Semanal', () => {
  const payload = {
    cobros: {
      hoy: 1850000,
      cantidadHoy: 24,
      ayer: 1568000,
      mes: 18400000,
      cantidadMes: 210,
      interesGanadoHoy: 445000,
      capitalRecuperadoHoy: 1405000,
      interesGanadoMes: 7420000,
      sparkline7d: [1320000, 1960000, 0, 2240000, 2542000, 1568000, 1850000],
    },
    prestamos: {
      esperadoHoy: 2150000,
      clientesConCobroHoy: 28,
      clientesCobradosHoy: 24,
      capitalEnCalle: 42000000,
      saldoPorCobrar: 51500000,
    },
    finanzas: {
      cajaDisponible: 5240000,
      gastosMes: 300000,
    },
    actividadHoy: {
      prestamos: { cantidad: 2, monto: 900000, lista: [{ id: 'p1', cliente: 'María López', monto: 900000 }] },
      gastos: { cantidad: 2, monto: 45000 },
      retiros: { monto: 0 },
      inyecciones: { monto: 0 },
    },
    detalleDia: {
      pagos: [{ id: 'g1', cliente: 'Juan Pérez', monto: 1850000, medio: 'Efectivo' }],
      sinCobrar: [{ clienteId: 'c2', nombre: 'Rosa Gómez', cuota: 300000, diasMora: 3 }],
      medios: { efectivo: 1400000, transferencia: 450000 },
      semana: [
        { fecha: '2026-12-18', monto: 1320000, cobros: 18 },
        { fecha: '2026-12-19', monto: 1960000, cobros: 26 },
        { fecha: '2026-12-20', monto: 0, cobros: 0 },
        { fecha: '2026-12-21', monto: 2240000, cobros: 29 },
        { fecha: '2026-12-22', monto: 2542000, cobros: 31 },
        { fecha: '2026-12-23', monto: 1568000, cobros: 21 },
        { fecha: '2026-12-24', monto: 1850000, cobros: 24 },
      ],
    },
  }

  it('gananciaNetaHoy es interés cobrado menos gastos (NUNCA recaudado menos gastos)', () => {
    const r = armarResumen(payload, { nombre: 'Carlos Castro' })
    expect(r.gananciaNetaHoy).toBe(445000 - 45000)
    expect(r.gananciaNetaHoy).not.toBe(1850000 - 45000)

    const sinInteres = armarResumen({ cobros: { hoy: 500000 }, actividadHoy: { gastos: { monto: 20000 } } })
    expect(sinInteres.gananciaNetaHoy).toBeNull()
  })

  it('armarResumenSemana agrega los 7 días con promedio, días activos, mejor día y rango', () => {
    const r = armarResumen(payload)
    const s = armarResumenSemana(r)
    expect(s.totalCobrado).toBe(1320000 + 1960000 + 0 + 2240000 + 2542000 + 1568000 + 1850000)
    expect(s.totalCobros).toBe(18 + 26 + 0 + 29 + 31 + 21 + 24)
    expect(s.diasConCobro).toBe(6)
    expect(s.totalDias).toBe(7)
    expect(s.promedioDiario).toBe(Math.round(s.totalCobrado / 7))
    expect(s.mejorDia).toMatchObject({ fecha: '2026-12-22', monto: 2542000, cobros: 31 })
    expect(s.rangoTexto).toContain('18 al 24 de diciembre')
  })

  it('textoParaCompartirSemana lleva solo plata del negocio y CERO nombres de clientes', () => {
    const r = armarResumen(payload)
    const txt = textoParaCompartirSemana(r, (n) => `$${n}`)
    expect(txt).toContain('Resumen semanal')
    expect(txt).toContain('Total cobrado (7 días)')
    expect(txt).toContain('Mejor día')
    expect(txt).toContain('Ganancia acumulada del mes')
    for (const prohibido of ['María', 'Juan', 'Rosa', 'López', 'Pérez', 'Gómez']) {
      expect(txt).not.toContain(prohibido)
    }
  })

  it('la tarjeta PNG usa el logo oficial marcaCF y nunca menciona clientes ni emojis', () => {
    const dibujo = leer('lib/resumen-dibujo.js')
    expect(dibujo).toContain("import { marcaCF, guilloche, encoge, raya } from '@/lib/recibo-dibujo'")
    expect(dibujo).toContain('marcaCF(ctx,')
    expect(dibujo).toContain('Sin datos de clientes')
    expect(dibujo).toContain('gananciaNetaHoy')
    expect(dibujo).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u)
  })

  it('RitualCierreDia y accesos en Caja/Inicio/ResumenDelDia están conectados sin colores rotos en claro', () => {
    const ritual = leer('components/caja/RitualCierreDia.jsx')
    const caja = leer('app/(dashboard)/caja/page.jsx')
    const inicio = leer('app/(dashboard)/dashboard/page.jsx')
    const resumen = leer('components/cf/ResumenDelDia.jsx')

    expect(ritual).toContain('data-ritual-cierre="1"')
    expect(ritual).toContain("background: '#141519'")
    expect(ritual).toContain("color: '#FFFFFF'")
    expect(ritual).not.toMatch(/className=.*text-white/)

    expect(caja).toContain('<RitualCierreDia')
    expect(caja).toContain("id: 'caja-resumen'")
    expect(inicio).toContain('data-abrir-resumen-inicio="desktop"')
    expect(inicio).toContain('data-abrir-resumen-inicio="movil"')
    expect(resumen).toContain('Esta semana')
    expect(resumen).toContain('Tarjeta PNG')
    expect(resumen).toContain('Te quedó libre hoy')
  })
})
