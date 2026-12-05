// Spec 2026-12-05-lucas-identidad-design, «La marca»: «la voz», cuatro barras
// que forman una L y una onda de voz; la última, dorada. Plan Task 13.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const BARRAS = [['10', '10', '44'], ['22', '34', '20'], ['34', '42', '12'], ['46', '46', '8']]

describe('MarcaLucas', () => {
  const src = leer('components/lucas/MarcaLucas.jsx')
  it('dibuja las cuatro barras de la spec, de 9 de ancho y radio 4,5', () => {
    for (const [x, y, h] of BARRAS) expect(src).toContain(`[${x}, ${y}, ${h}]`)
    expect(src).toMatch(/width=\{9\}/)
    expect(src).toMatch(/rx=\{4\.5\}/)
    expect(src).toMatch(/viewBox="0 0 64 64"/)
  })
  it('solo la última barra es dorada', () => {
    expect(src).toMatch(/i === 3 \? dorado : tinta/)
    expect(src).toMatch(/var\(--cf-gold\)/)
  })
  it('respira quieta y ecualiza trabajando; es decorativa', () => {
    expect(src).toMatch(/cf-lucas-respira/)
    expect(src).toMatch(/cf-lucas-ecualiza/)
    expect(src).toMatch(/aria-hidden="true"/)
  })
  it('con nombre: «Lucas» en Space Grotesk 700', () => {
    expect(src).toMatch(/>\s*Lucas\s*</)
    expect(src).toMatch(/--font-space-grotesk/)
  })
})

describe('el movimiento', () => {
  const css = leer('app/globals.css')
  it('las dos animaciones existen y se apagan con movimiento reducido', () => {
    expect(css).toMatch(/\.cf-lucas-respira\b/)
    expect(css).toMatch(/\.cf-lucas-ecualiza\b/)
    const reducido = css.slice(css.lastIndexOf('prefers-reduced-motion'))
    expect(reducido).toMatch(/cf-lucas-respira[\s\S]*animation: none|animation: none[\s\S]*cf-lucas-respira/)
  })
})

describe('el icono del sistema y los demás sitios', () => {
  it('el icono de /asistente ya no es el destello: son las barras', () => {
    const ic = leer('components/armazon/iconos.jsx')
    const linea = ic.split('\n').find((l) => l.includes("'/asistente':"))
    expect(linea).not.toMatch(/M12 3l1\.9 5\.1/)
    expect((linea.match(/<rect/g) ?? []).length).toBe(4)
  })
  it('los botones de Lucas del + y de Más pintan la marca', () => {
    const nav = leer('components/layout/BottomNav.jsx')
    expect(nav).toMatch(/<MarcaLucas/)
  })
  it('el «Preguntar a Lucas» del Inicio de PC también', () => {
    expect(leer('app/(dashboard)/dashboard/page.jsx')).toMatch(/<MarcaLucas tam=\{18\} \/>\s*Preguntar a Lucas/)
  })
  it('«Lucas sugiere» de la ficha también', () => {
    expect(leer('components/clientes/LucasSugiere.jsx')).toMatch(/<MarcaLucas/)
  })
})
