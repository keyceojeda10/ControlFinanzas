// lib/__tests__/socios-completo-y-anual-2026.test.js
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import {
  normalizarPorcentajeSocio,
  interesDelSocioEnPrestamo,
  clasificarMovimientosSocio,
  resumenCuentaSocio,
} from '@/lib/dinero/socios-cuenta'

const leer = (ruta) => fs.readFileSync(ruta, 'utf8')

describe('Punto #9 · Socios completo (% por préstamo, 4 movimientos, reparto) + Plan Anual', () => {
  it('clasificarMovimientosSocio separa capital de ganancias: pagarle ganancia NO baja su capital', () => {
    const mov = clasificarMovimientosSocio([
      { tipo: 'aporte', monto: 10_000_000 },
      { tipo: 'utilidad', monto: 1_850_000 },
      { tipo: 'pago', monto: 1_200_000 },
    ])
    expect(mov.capitalAportado).toBe(10_000_000)
    expect(mov.utilidadesAsignadas).toBe(1_850_000)
    expect(mov.totalPagosGanancia).toBe(1_200_000)
    expect(mov.totalRetirosCapital).toBe(0)
    // Ni el reparto ni el pago de ganancia alteran su capital invertido
    expect(mov.capitalInvertido).toBe(10_000_000)
  })

  it('un retiro de capital sí baja capitalInvertido, separado de pagos de ganancia', () => {
    const mov = clasificarMovimientosSocio([
      { tipo: 'aporte', monto: 10_000_000 },
      { tipo: 'pago', monto: 1_000_000 },
      { tipo: 'retiro', monto: 2_500_000 },
    ])
    expect(mov.capitalInvertido).toBe(7_500_000)
    expect(mov.totalPagosGanancia).toBe(1_000_000)
  })

  it('interesDelSocioEnPrestamo aplica % sobre intereses y conserva 100% si es null', () => {
    expect(interesDelSocioEnPrestamo(200_000, 20)).toBe(40_000)
    expect(interesDelSocioEnPrestamo(200_000, 50)).toBe(100_000)
    expect(interesDelSocioEnPrestamo(200_000, null)).toBe(200_000)
    expect(interesDelSocioEnPrestamo(200_000, undefined)).toBe(200_000)
    expect(interesDelSocioEnPrestamo(0, 20)).toBe(0)
    expect(normalizarPorcentajeSocio('')).toBeNull()
    expect(normalizarPorcentajeSocio(150)).toBe(100)
    expect(normalizarPorcentajeSocio(0)).toBe(1)
    expect(normalizarPorcentajeSocio(33.33)).toBe(33.3)
  })

  it('resumenCuentaSocio calcula Le debes sin doble conteo entre reparto y préstamos legados', () => {
    // Caso 1: Préstamo nuevo con 20% pactado + pago parcial
    const c1 = resumenCuentaSocio({
      aportes: [
        { tipo: 'aporte', monto: 5_000_000 },
        { tipo: 'pago', monto: 15_000 },
      ],
      prestamos: [
        { socioPorcentaje: 20, interesesCobrados: 200_000, interesSocio: 40_000 },
      ],
    })
    expect(c1.haGanado).toBe(40_000)
    expect(c1.leDebes).toBe(25_000)
    expect(c1.capitalInvertido).toBe(5_000_000)

    // Caso 2: Negocio con reparto por % (utilidad) + préstamo legado sin socioPorcentaje (trazabilidad)
    const c2 = resumenCuentaSocio({
      aportes: [
        { tipo: 'aporte', monto: 10_000_000 },
        { tipo: 'utilidad', monto: 1_240_000 },
        { tipo: 'pago', monto: 600_000 },
      ],
      prestamos: [
        { socioPorcentaje: null, interesesCobrados: 800_000, interesSocio: 800_000 },
      ],
    })
    // No suma el legado encima del reparto
    expect(c2.haGanado).toBe(1_240_000)
    expect(c2.leDebes).toBe(640_000)
  })

  it('estética, privacidad PNG y conexiones UI de #9 están intactas', () => {
    const dibujo = leer('lib/socio-dibujo.js')
    expect(dibujo).toContain("import { marcaCF, guilloche, encoge, raya } from '@/lib/recibo-dibujo'")
    expect(dibujo).toContain('marcaCF(ctx,')
    expect(dibujo).toContain('Sin datos de clientes')
    expect(dibujo).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u)

    const selector = leer('components/socios/SelectorSocioPrestamo.jsx')
    expect(selector).toContain('data-selector-socio-prestamo="1"')
    expect(selector).toContain('data-preview-reparto-prestamo="1"')

    const plan = leer('app/(dashboard)/configuracion/plan/page.jsx')
    expect(plan).toContain('data-tarjeta-plan-anual="1"')
    expect(plan).toContain('2 meses gratis')

    const listaSocios = leer('app/(dashboard)/socios/page.jsx')
    expect(listaSocios).toContain("fetch('/api/socios/repartir'")
    expect(listaSocios).toContain('Repartir no saca plata de tu caja')

    const fichaSocio = leer('app/(dashboard)/socios/[id]/page.jsx')
    expect(fichaSocio).toContain('data-acciones-socio="1"')
    expect(fichaSocio).toContain('generarPngEstadoCuentaSocio')
    expect(fichaSocio).toContain('Editar datos y % habitual')
  })
})
