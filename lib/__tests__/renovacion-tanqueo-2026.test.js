// lib/__tests__/renovacion-tanqueo-2026.test.js
// Verifica la renovación / tanqueo en 2 toques (Total vs Plata en mano, atajos inteligentes,
// tarjeta Obsidiana unificada, Toggle canónico y pastilla Listo para renovar).

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { efectivoDeLaRenovacion } from '@/lib/dinero/efectivo-renovacion'

const leer = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')
const sinNotas = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:])\/\/.*$/gm, '$1')

const RP = sinNotas(leer('components/prestamos/RenovarPrestamo.jsx'))
const R  = sinNotas(leer('components/pantallas/Renovar.jsx'))
const P  = sinNotas(leer('app/(dashboard)/prestamos/[id]/page.jsx'))

describe('Renovación / Tanqueo 2026', () => {
  it('soporta pensar en Total del crédito o en Plata en mano, manteniendo la resta exacta del servidor', () => {
    expect(R).toContain('Total del crédito')
    expect(R).toContain('Plata en mano')
    expect(RP).toContain("const [modoEntrada, setModoEntrada] = useState('total')")
    // Inversa exacta: si el cliente pide $200.000 en mano con saldo $120.000 y seguro descontado $15.000
    const total = Math.round(120000 + 15000 + 200000)
    expect(efectivoDeLaRenovacion({ monto: total, deuda: 120000, seguro: 15000 }).entrega).toBe(200000)
  })

  it('ofrece atajos inteligentes (Mismo crédito, incremento escalado en mano y Solo saldo)', () => {
    expect(RP).toContain('Mismo (')
    expect(RP).toContain('Solo saldo')
    expect(RP).not.toContain('saldo + 500000')
  })

  it('usa Toggle canónico y elimina el checkbox morado #6366f1 y la caja verde duplicada', () => {
    expect(RP).toContain('<Toggle')
    expect(RP).not.toContain('#6366f1')
    expect(RP).not.toContain('rgba(34,197,94,0.05)')
  })

  it('unifica la ecuación completa dentro del bloque obsidiana de Renovar', () => {
    expect(R).toContain('Crédito nuevo')
    expect(R).toContain('ecuacion.saldo')
    expect(RP).toContain('ecuacion={!soloModo')
  })

  it('muestra la pastilla Listo para renovar solo para clientes cumplidos (≥75%, sin mora, con permiso y no único)', () => {
    expect(P).toContain('data-listo-renovar="1"')
    expect(P).toContain('!puedeGestionarPrestamos || !estaActivo || completado || esUnicoModo')
    expect(P).toContain('pctRed < 75')
    expect(P).toContain('efectivoDeLaRenovacion({ monto: montoPrestadoRedondeado, deuda: deudaRen })')
    expect(P).toContain('montoInicial={montoSugeridoRenovar}')
  })

  it('MetodoPagoSelector usa el diseño horizontal 2026 con cuentas inline y botones seguros type="button"', () => {
    const mp = sinNotas(leer('components/pagos/MetodoPagoSelector.jsx'))
    expect(mp).toContain('type="button"')
    expect(mp).toContain('verChipsCuentas')
    expect(mp).not.toContain('py-5')
    expect(mp).not.toContain("paso === 'medios'")
  })
})
