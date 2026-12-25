// lib/__tests__/control-cobrador-2026.test.js
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import {
  distanciaMetros,
  formatearDistancia,
  analizarAnomaliasGPS,
  calcularLiquidacionCobrador,
  textoLiquidacionWhatsApp,
} from '@/lib/cobradores/auditoria-gps'

const leer = (ruta) => fs.readFileSync(ruta, 'utf8')

describe('#11 · Antifraude GPS y Liquidación de comisiones de cobradores', () => {
  it('calcula distancia Haversine exacta en metros y maneja coordenadas nulas', () => {
    // ~1.11 km al norte en Bogotá (0.01 grado latitud)
    const d = distanciaMetros(4.6500, -74.0600, 4.6600, -74.0600)
    expect(d).toBeGreaterThan(1050)
    expect(d).toBeLessThan(1170)
    expect(distanciaMetros(null, -74, 4.6, -74)).toBeNull()
    expect(distanciaMetros(0, 0, 4.6, -74)).toBeNull()
    expect(formatearDistancia(350)).toBe('350 m')
    expect(formatearDistancia(1450)).toBe('1,5 km')
  })

  it('detecta cobros lejos del cliente (>400m) y ráfagas sospechosas (3+ en <=60s)', () => {
    const t0 = new Date('2026-12-25T14:00:00Z').getTime()
    const res = analizarAnomaliasGPS([
      {
        id: 'p1',
        prestamoId: 'pr-1',
        montoPagado: 20000,
        fechaPago: new Date(t0).toISOString(),
        latitud: 4.6500,
        longitud: -74.0600,
        cliente: { id: 'c1', nombre: 'María Rojas', latitud: 4.6700, longitud: -74.0600 }, // ~2.2km lejos
      },
      {
        id: 'p2',
        prestamoId: 'pr-2',
        montoPagado: 30000,
        fechaPago: new Date(t0 + 10_000).toISOString(),
        latitud: 4.6501,
        longitud: -74.0601,
        cliente: { id: 'c2', nombre: 'Juan Pérez', latitud: 4.6502, longitud: -74.0601 }, // cerca
      },
      {
        id: 'p3',
        prestamoId: 'pr-3',
        montoPagado: 25000,
        fechaPago: new Date(t0 + 25_000).toISOString(),
        latitud: 4.6501,
        longitud: -74.0601,
        cliente: { id: 'c3', nombre: 'Carlos Gómez', latitud: 4.6501, longitud: -74.0602 }, // cerca
      },
    ])

    expect(res.resumen.totalPagos).toBe(3)
    expect(res.resumen.conGps).toBe(3)
    expect(res.resumen.lejos).toBe(1)
    expect(res.resumen.rafagas).toBe(1)
    expect(res.resumen.nivelRiesgo).toBe('alto')
    expect(res.alertas.some((a) => a.tipo === 'lejos' && a.distanciaM > 1500)).toBe(true)
    expect(res.alertas.some((a) => a.tipo === 'rafaga' && a.cantidad === 3)).toBe(true)
  })

  it('reporta nivel bajo cuando todos los cobros están cerca y espaciados', () => {
    const t0 = new Date('2026-12-25T14:00:00Z').getTime()
    const res = analizarAnomaliasGPS([
      {
        id: 'p1',
        prestamoId: 'pr-1',
        montoPagado: 20000,
        fechaPago: new Date(t0).toISOString(),
        latitud: 4.6500,
        longitud: -74.0600,
        cliente: { id: 'c1', nombre: 'Ana', latitud: 4.6503, longitud: -74.0602 },
      },
      {
        id: 'p2',
        prestamoId: 'pr-2',
        montoPagado: 20000,
        fechaPago: new Date(t0 + 600_000).toISOString(),
        latitud: 4.6600,
        longitud: -74.0600,
        cliente: { id: 'c2', nombre: 'Luis', latitud: 4.6601, longitud: -74.0601 },
      },
    ])

    expect(res.resumen.nivelRiesgo).toBe('bajo')
    expect(res.alertas).toHaveLength(0)
  })

  it('calcula liquidación al peso (base + % comisión + bono − gastos opcionales) y arma resumen WA', () => {
    const liq = calcularLiquidacionCobrador({
      recaudado: 2500000,
      gastosAprobados: 65000,
      sueldoBase: 300000,
      porcentajeComision: 5,
      bonoMeta: 50000,
      descontarGastos: true,
    })

    expect(liq.comision).toBe(125000)
    expect(liq.bruto).toBe(475000)
    expect(liq.descuentoGastos).toBe(65000)
    expect(liq.totalAPagar).toBe(410000)

    const txt = textoLiquidacionWhatsApp({
      cobradorNombre: 'Diego Morales',
      periodoLabel: 'Últimos 7 días',
      liquidacion: liq,
      orgNombre: 'Inversiones Norte',
    })
    expect(txt).toContain('Diego Morales')
    expect(txt).toContain('Comisión (5%)')
    expect(txt).toContain('Total a pagar:')
  })

  it('ficha de cobrador carga ControlCobrador solo para dueños y API excluye abono previo', () => {
    const pagina = leer('app/(dashboard)/cobradores/[id]/page.jsx')
    const api = leer('app/api/cobradores/[id]/control/route.js')
    const comp = leer('components/cobradores/ControlCobrador.jsx')

    expect(pagina).toContain("dynamic(() => import('@/components/cobradores/ControlCobrador')")
    expect(pagina).toContain('<ControlCobrador')
    expect(api).toContain("if (session.user.rol !== 'owner')")
    expect(api).toContain('SIN_ABONO_PREVIO')
    expect(comp).toContain('data-control-cobrador="1"')
    expect(comp).toContain("from '@/components/ui/Toggle'")
  })
})
