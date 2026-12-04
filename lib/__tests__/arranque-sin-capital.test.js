import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/* El arranque ya no pregunta el capital (Carlos, 4 dic 2026): se pregunta al
   entregar el primer préstamo nuevo. Plan 2026-12-04-capital-correcto, Task 5.
   La numeración de pasos está guardada en la base: el 1 queda sin usar. */

const leer = (p) => readFileSync(join(process.cwd(), p), 'utf8')
const w = leer('components/onboarding/OnboardingWizard.jsx')

describe('asistente de arranque sin el capital', () => {
  it('de «¿quién cobra?» se pasa directo a traer la cartera', () => {
    expect(w).toContain('persistStep(2, tipo)')
    expect(w).not.toContain('<WizardCapital')
  })

  it('quien quedó guardado en el paso 1 entra al 2', () => {
    expect(w).toMatch(/initialStep === 1 \? 2/)
  })

  it('son 3 pasos', () => {
    expect(w).toContain('{ current: step === 0 ? 1 : 2, total: 3 }')
  })

  it('«Volver» desde la cartera va a «¿quién cobra?»', () => {
    expect(w).toMatch(/if \(step === 2\) \{\s*setStep\(0\)/)
  })

  it('la lista de la derecha ya no dice «Cuánto vas a prestar»', () => {
    expect(w).not.toContain("{ texto: 'Cuánto vas a prestar', hecho: true }")
  })
})

describe('la guía de inicio', () => {
  it('ya no pide el capital', () => {
    expect(leer('app/api/onboarding/progreso/route.js')).not.toContain("id: 'registrar-capital'")
  })
})
