import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

/* 14 dic 2026. «Esa plata salió de verdad» era falso para los préstamos
 * borrados y vueltos a crear (Prestamos juan: 19 de 20): ahí la plata estaba
 * contada DOS veces. El texto lo dice y dice qué hacer. */
const src = readFileSync('components/capital/CapitalTab.jsx', 'utf8')

describe('«Salió y no volvió» no afirma lo que no sabe', () => {
  it('ya no dice que la plata salió de verdad', () => {
    expect(src).not.toMatch(/Esa plata\s+salió de verdad, así que/)
  })
  it('avisa del caso de borrar y volver a crear', () => {
    expect(src).toMatch(/Si borraste alguno para crearlo de nuevo,\s+esa plata se está contando dos veces/)
  })
})
