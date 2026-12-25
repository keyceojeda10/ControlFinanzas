// lib/__tests__/centro-whatsapp-2026.test.js
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import {
  clasificarColaWhatsApp,
  construirMensajeCola,
  plantillaMoraPara,
  fechaHoyBogota,
} from '@/lib/whatsapp/cola'

const leer = (ruta) => fs.readFileSync(ruta, 'utf8')

const prestamoBase = (overrides = {}) => ({
  id: 'pr-1',
  estado: 'activo',
  montoPrestado: 500000,
  totalAPagar: 600000,
  totalPagado: 200000,
  cuotaDiaria: 20000,
  frecuencia: 'diario',
  diasPlazo: 30,
  saldoPendiente: 400000,
  fechaInicio: '2026-12-01T12:00:00Z',
  fechaFin: '2026-12-31T12:00:00Z',
  ...overrides,
})

const clienteBase = (overrides = {}) => ({
  id: 'cli-1',
  nombre: 'María Fernanda Rojas',
  telefono: '3105551234',
  ...overrides,
})

describe('#10 · Centro de Cobro WhatsApp (/whatsapp)', () => {
  it('clasifica correctamente Hoy, Mora (suave/firme/crítica), Renovar y cuenta sinTeléfono', () => {
    const res = clasificarColaWhatsApp([
      {
        cliente: clienteBase({ id: 'c1', nombre: 'Ana Hoy' }),
        prestamo: prestamoBase({ id: 'p1' }),
        diasMora: 0,
        montoEnMora: 0,
        cuotaHoy: 20000,
        saldoPendiente: 400000,
        cobroPendienteHoy: true,
        pagoHoy: false,
        porcentaje: 33,
      },
      {
        cliente: clienteBase({ id: 'c2', nombre: 'Pedro Mora 2d' }),
        prestamo: prestamoBase({ id: 'p2' }),
        diasMora: 2,
        montoEnMora: 40000,
        cuotaHoy: 20000,
        saldoPendiente: 300000,
        cobroPendienteHoy: true,
        pagoHoy: false,
        porcentaje: 50,
      },
      {
        cliente: clienteBase({ id: 'c3', nombre: 'Luis Mora 18d' }),
        prestamo: prestamoBase({ id: 'p3' }),
        diasMora: 18,
        montoEnMora: 200000,
        cuotaHoy: 20000,
        saldoPendiente: 250000,
        cobroPendienteHoy: true,
        pagoHoy: false,
        porcentaje: 58,
      },
      {
        cliente: clienteBase({ id: 'c4', nombre: 'Luz Renovar 88%' }),
        prestamo: prestamoBase({ id: 'p4', totalPagado: 528000, saldoPendiente: 72000 }),
        diasMora: 0,
        montoEnMora: 0,
        cuotaHoy: 20000,
        saldoPendiente: 72000,
        cobroPendienteHoy: false,
        pagoHoy: true,
        porcentaje: 88,
      },
      {
        cliente: clienteBase({ id: 'c5', nombre: 'Sin Celular', telefono: '' }),
        prestamo: prestamoBase({ id: 'p5' }),
        diasMora: 0,
        montoEnMora: 0,
        cuotaHoy: 20000,
        saldoPendiente: 400000,
        cobroPendienteHoy: true,
        pagoHoy: false,
        porcentaje: 33,
      },
    ])

    expect(res.hoy).toHaveLength(1)
    expect(res.hoy[0].plantillaId).toBe('recordatorio')
    expect(res.mora).toHaveLength(2)
    // Ordena por severidad (18d primero)
    expect(res.mora[0].plantillaId).toBe('mora_critica')
    expect(res.mora[1].plantillaId).toBe('mora_suave')
    expect(res.renovar).toHaveLength(1)
    expect(res.renovar[0].plantillaId).toBe('renovacion')
    expect(res.sinTelefono).toBe(1)
    expect(res.totales.totalMensajes).toBe(4)
    expect(res.totales.montoCuotasHoy).toBe(20000)
    expect(res.totales.montoMora).toBe(240000)
  })

  it('elige las 3 escalas de mora según días exactos', () => {
    expect(plantillaMoraPara(1).id).toBe('mora_suave')
    expect(plantillaMoraPara(3).id).toBe('mora_suave')
    expect(plantillaMoraPara(4).id).toBe('mora_firme')
    expect(plantillaMoraPara(15).id).toBe('mora_firme')
    expect(plantillaMoraPara(16).id).toBe('mora_critica')
  })

  it('construirMensajeCola genera texto real y enlace wa.me con text= (nunca chat vacío)', () => {
    const item = {
      key: 'hoy:pr-1',
      cola: 'hoy',
      plantillaId: 'recordatorio',
      diasMora: 0,
      montoEnMora: 0,
      saldoPendiente: 400000,
      cliente: clienteBase(),
      prestamo: prestamoBase(),
    }
    const { texto, enlace } = construirMensajeCola(item, { orgNombre: 'Inversiones Norte', country: 'co' })
    expect(texto.length).toBeGreaterThan(20)
    expect(texto).toContain('María Fernanda Rojas')
    // No duplica la línea de referencia del crédito
    expect((texto.match(/\*Crédito de/g) || []).length).toBeLessThanOrEqual(1)
    expect(enlace).toMatch(/^https:\/\/wa\.me\/573105551234\?text=/)
  })

  it('fechaHoyBogota calcula día en -5h', () => {
    // 2026-12-25 02:00 UTC son las 2026-12-24 21:00 en Bogotá
    expect(fechaHoyBogota(new Date('2026-12-25T02:00:00.000Z'))).toBe('2026-12-24')
  })

  it('CentroWhatsApp conecta HojaWhatsApp, Toggle canónico, accesos en Más/BarraLateral y API segura', () => {
    const comp = leer('components/whatsapp/CentroWhatsApp.jsx')
    const mas = leer('components/pantallas/PantallaMas.jsx')
    const barra = leer('components/armazon/BarraLateral.jsx')
    const apiCola = leer('app/api/whatsapp/cola/route.js')
    const apiInteres = leer('app/api/whatsapp/interes-auto/route.js')

    expect(comp).toContain('data-centro-whatsapp="1"')
    expect(comp).toContain('data-boton-rafaga="1"')
    expect(comp).toContain('data-addon-whatsapp-auto="1"')
    expect(comp).toContain('<HojaWhatsApp')
    expect(comp).toContain("from '@/components/ui/Toggle'")
    expect(mas).toContain("whatsapp: '/whatsapp'")
    expect(barra).toContain("href: '/whatsapp'")
    expect(apiCola).toContain('cuentaTransferencia')
    expect(apiInteres).toContain("evento: 'whatsapp_auto_interes'")
  })
})
