// lib/__tests__/modo-oscuro-auditoria-2026.test.js
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'

const leer = (ruta) => fs.readFileSync(ruta, 'utf8')

describe('Auditoría Modo Oscuro 2026 · contraste y bordes Obsidiana & Oro', () => {
  it('la tarjeta hero de /configuracion/plan usa fondo oscuro literal (no --cf-pista-fondo que invierte a blanco)', () => {
    const plan = leer('app/(dashboard)/configuracion/plan/page.jsx')
    expect(plan).not.toContain("background: 'var(--cf-pista-fondo)'")
    expect(plan).toContain("background: '#15161A', color: '#FFFFFF'")
  })

  it('los controles Obsidiana activos en ReportarGasto, ClienteForm y ControlCobrador llevan borde dorado sutil en modo oscuro', () => {
    expect(leer('components/gastos/ReportarGasto.jsx')).toContain("border: '1px solid rgba(245,197,24,0.45)'")
    expect(leer('components/clientes/ClienteForm.jsx')).toContain("border: '1px solid rgba(245,197,24,0.42)'")
    expect(leer('components/cobradores/ControlCobrador.jsx')).toContain("border: '1px solid rgba(245,197,24,0.42)'")
  })
})
