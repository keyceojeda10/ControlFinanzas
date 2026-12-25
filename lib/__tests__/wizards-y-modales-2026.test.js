// lib/__tests__/wizards-y-modales-2026.test.js
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'

const leer = (ruta) => fs.readFileSync(ruta, 'utf8')

describe('Homologación 2026 · Modales (56) + Wizards (Cliente y Préstamo)', () => {
  it('Modal y HojaInferior comparten asa móvil, X cuadrada y tokens de borde semánticos', () => {
    const modal = leer('components/ui/Modal.jsx')
    const hoja = leer('components/cf/HojaInferior.jsx')

    // Asa en móvil con token de borde
    expect(modal).toContain('var(--cf-border-strong)')
    expect(hoja).toContain('var(--cf-border-strong)')
    // Botón cerrar cuadrado (no circular) y consistente en ambos
    expect(modal).toContain('rounded-[12px]')
    expect(hoja).toContain('borderRadius: 12')
    expect(hoja).toContain("background: 'var(--cf-fill)'")
    // Sin bordes rgba duros en el pie de HojaInferior
    expect(hoja).toContain("borderTop: '1px solid var(--cf-border)'")
  })

  it('ConfirmModal usa botones táctiles parejos en grid y señal visual de tono', () => {
    const confirm = leer('components/ui/ConfirmModal.jsx')
    expect(confirm).toContain('grid grid-cols-2')
    expect(confirm).toContain('aria-hidden="true"')
  })

  it('ReportarGasto usa categorías Obsidiana & Oro sin amarillo ilegible sobre blanco', () => {
    const gasto = leer('components/gastos/ReportarGasto.jsx')
    expect(gasto).not.toContain('bg-[rgba(245,197,24,0.15)]')
    expect(gasto).toContain("background: '#141519', color: '#F5C518'")
    expect(gasto).toContain('subtitle={`Fecha: ${fmtFecha(fecha)}`}')
    expect(gasto).toContain('footer={(')
  })

  it('Stepper usa cápsulas editoriales numeradas con estado Ahora / Listo / Sigue', () => {
    const stepper = leer('components/ui/Stepper.jsx')
    expect(stepper).toContain('data-stepper-editorial="1"')
    expect(stepper).toContain("background: '#141519'")
    expect(stepper).toContain("? '#F5C518'")
  })

  it('Wizard de Nuevo Préstamo usa chips táctiles Obsidiana & Oro en tasa y plazo preservando No sé', () => {
    const nuevo = leer('app/(dashboard)/prestamos/nuevo/page.jsx')
    expect(nuevo).toContain('data-chips-tasa="1"')
    expect(nuevo).toContain('data-chips-plazo="1"')
    expect(nuevo).toContain('>No sé</button>')
  })

  it('ClienteForm agrupa los 3 bloques numerados sobre papel y corrige tildes y contraste de foto', () => {
    const cliente = leer('components/clientes/ClienteForm.jsx')
    expect(cliente).toContain('data-cliente-bloque="1"')
    expect(cliente).toContain('data-cliente-bloque="2"')
    expect(cliente).toContain('data-cliente-bloque="3"')
    expect(cliente).toContain("label: 'Ubicación'")
    expect(cliente).toContain("label: 'Organización'")
    expect(cliente).not.toContain("background: 'color-mix(in srgb, var(--cf-gold) 8%, transparent)'")
  })
})
