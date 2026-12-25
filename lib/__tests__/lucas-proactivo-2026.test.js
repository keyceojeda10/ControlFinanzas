// lib/__tests__/lucas-proactivo-2026.test.js
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { detectarOportunidadesInicio, mensajeRenovacionWA, telefonoWhatsApp } from '@/lib/lucas/oportunidades'

const leer = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')
const fmt = (n) => `$${Math.round(n).toLocaleString('es-CO')}`

describe('#7 Lucas Proactivo · detección determinista de oportunidades', () => {
  it('filtra solo clientes AL DÍA con >=80% pagado y excluye los que están en mora', () => {
    const res = detectarOportunidadesInicio({
      finanzas: { cajaDisponible: 500000 },
      prestamos: { activos: 5, capitalEnCalle: 5000000 },
      alertas: {
        proximosACompletar: [
          { prestamoId: 'p1', clienteNombre: 'Carlos Mendoza', porcentaje: 90, saldoPendiente: 60000, montoPrestado: 500000, alDia: true, diasMora: 0 },
          { prestamoId: 'p2', clienteNombre: 'Cliente En Mora', porcentaje: 92, saldoPendiente: 40000, montoPrestado: 400000, alDia: false, diasMora: 5 },
          { prestamoId: 'p3', clienteNombre: 'Ana Ríos', porcentaje: 84, saldoPendiente: 80000, montoPrestado: 300000, alDia: true, diasMora: 0 },
        ],
      },
    })
    expect(res.renovables.map((x) => x.prestamoId)).toEqual(['p1', 'p3'])
    expect(res.potencialRenovar).toBe(800000)
    // 500k de 5.5M = 9% -> NO dispara alerta de caja quieta
    expect(res.cajaQuieta).toBeNull()
  })

  it('detecta plata quieta en caja solo cuando representa >=30% del capital y hay préstamos activos', () => {
    const res = detectarOportunidadesInicio({
      finanzas: { cajaDisponible: 2400000 },
      prestamos: { activos: 12, capitalEnCalle: 3600000 },
      alertas: { proximosACompletar: [] },
    })
    expect(res.cajaQuieta).toEqual({
      monto: 2400000,
      pctCapital: 40,
      estimado20: 480000,
    })
  })

  it('formatea teléfono de WhatsApp y genera mensaje cordial con nombre, % y cuotas', () => {
    expect(telefonoWhatsApp('300 111-2233', 'co')).toBe('573001112233')
    expect(telefonoWhatsApp('123', 'co')).toBeNull()
    const msg = mensajeRenovacionWA({
      clienteNombre: 'Carlos Mendoza',
      porcentaje: 90,
      cuotasRestantes: 3,
      saldoPendiente: 60000,
      montoPrestado: 500000,
    }, fmt)
    expect(msg).toContain('Hola Carlos')
    expect(msg).toContain('90%')
    expect(msg).toContain('3 cuotas')
  })

  it('el Dashboard y el API resumen conectan OportunidadesLucas y alDia sin duplicar alertas de mora', () => {
    expect(leer('app/api/dashboard/resumen/route.js')).toContain('alDia: !estaEnMora')
    expect(leer('app/(dashboard)/dashboard/page.jsx')).toContain('<OportunidadesLucas')
    expect(leer('components/lucas/OportunidadesLucas.jsx')).toContain('data-lucas-oportunidades="1"')
  })
})
