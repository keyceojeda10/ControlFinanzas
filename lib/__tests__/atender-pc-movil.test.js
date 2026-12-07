import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

/* 7 dic 2026: en PC salían la tabla Y, debajo, las fichas del celular. La
   regla `.at-fichas { display: none }` del media query perdía contra el
   `display: 'flex'` en línea del mismo elemento. Lo que se muestra o se
   esconde por tamaño de pantalla no puede llevar `display` en línea. */
describe('PC = tabla, móvil = fichas, sin pintar las dos', () => {
  const src = readFileSync('app/atender/page.jsx', 'utf8')
  it('ningún elemento at-tabla o at-fichas trae display en línea', () => {
    const marcas = [...src.matchAll(/className="(at-tabla|at-fichas)"([^>]*)>/g)]
    expect(marcas.length).toBeGreaterThanOrEqual(4)
    for (const [, clase, resto] of marcas) expect(resto, clase).not.toMatch(/display\s*:/)
  })
  it('el CSS esconde las fichas en PC y la tabla en móvil', () => {
    expect(src).toMatch(/\.at-fichas \{ display: flex;/)
    const desde = src.indexOf('@media (min-width: 900px) {')
    const bloque = src.slice(desde, src.indexOf('\n        }', desde))
    expect(desde).toBeGreaterThan(-1)
    expect(bloque).toContain('.at-tabla { display: table; }')
    expect(bloque).toContain('.at-fichas { display: none; }')
  })
})
