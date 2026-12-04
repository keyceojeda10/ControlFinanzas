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
    expect(leer('components/onboarding/paso-inicial.js')).toMatch(/paso === 1 \? 2/)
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

/* Espejo, 4 dic 2026: quien crea clientes sin haber contestado «¿quién cobra?»
   (p. ej. por «Clientes» en la barra lateral) queda en el paso 3 sin flujo —el
   servidor da la cartera por traída— y el paso 3 pedía flujo: el Inicio salía en
   blanco. En producción, 30 negocios en ese estado. */
describe('el paso 3 no depende de «¿quién cobra?»', () => {
  it('el paso 2 sin flujo vuelve a «¿quién cobra?» (el 2 no se pinta sin él)', async () => {
    const { pasoInicial } = await import('@/components/onboarding/paso-inicial')
    expect(pasoInicial(0, null)).toBe(0)
    expect(pasoInicial(1, 'solo')).toBe(2)
    expect(pasoInicial(1, null)).toBe(0)
    expect(pasoInicial(2, 'equipo')).toBe(2)
    expect(pasoInicial(2, null)).toBe(0)
    expect(pasoInicial(3, null)).toBe(3)
    expect(pasoInicial(50, 'solo')).toBe(0)
    expect(w).toContain('useState(() => pasoInicial(initialStep, initialFlujo))')
  })

  it('tras recargar no se sabe cuántos cobros hay: no dice «Ver los 0 cobros»', () => {
    expect(w).toContain('const cobrosHoy = importResult?.cobrosHoy ?? null')
  })

  it('se pinta aunque flujo sea null', () => {
    expect(w).toContain('{step === 3 && (() => {')
    expect(w).not.toContain('step === 3 && flujo')
  })
})

describe('la guía de inicio', () => {
  it('ya no pide el capital', () => {
    expect(leer('app/api/onboarding/progreso/route.js')).not.toContain("id: 'registrar-capital'")
  })
})
