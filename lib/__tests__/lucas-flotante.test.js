// Spec 2026-12-05-lucas-identidad-design, «Por fuera»: el flotante respira
// encima del +, nunca tapa nada y su cápsula sale con moderación. Task 14.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const src = leer('components/lucas/FlotanteLucas.jsx')

describe('FlotanteLucas', () => {
  it('se separa de los fondos negros con un filete claro', () => {
    expect(src).toMatch(/border: '1px solid rgba\(255,255,255,\.18\)'/)
  })
  it('es un círculo de 58 px con la marca', () => {
    expect(src).toMatch(/width: 58/)
    expect(src).toMatch(/<MarcaLucas/)
  })
  it('en el teléfono va justo encima del + de PastillaNav (62 px, a --cf-nav-side del borde, 12 px de aire)', () => {
    expect(src).toMatch(/bottom: 'calc\(var\(--cf-nav-inset\) \+ env\(safe-area-inset-bottom, 0px\) \+ 74px\)'/)
    expect(src).toMatch(/right: 'calc\(var\(--cf-nav-side\) \+ 2px\)'/)
  })
  it('se esconde donde estorba', () => {
    expect(src).toMatch(/RUTAS_SIN_LUCAS/)
    expect(src).toMatch(/PATRON_SIN_LUCAS/)
    expect(src).toMatch(/'\/asistente'/)
    expect(src).toMatch(/aria-modal="true"/)
    expect(src).toMatch(/ocultar/)
  })
  it('la cápsula: una vez por sesión y pantalla, se cierra a los 5 s, con try/catch', () => {
    expect(src).toMatch(/sessionStorage/)
    expect(src).toMatch(/5000/)
    expect(src).toMatch(/try \{/)
    expect(src).toMatch(/capsulaDe\(/)
  })
  it('las sugerencias salen de la ruta de estado', () => {
    expect(src).toMatch(/fetch\('\/api\/asistente\/estado'\)/)
  })
})

describe('el resto del sistema le hace sitio', () => {
  it('el pie reserva 168 px donde hay pastilla', () => {
    expect(leer('components/armazon/Armazon.jsx')).toMatch(/'--cf-hueco-pie': hayPastilla \? '168px'/)
  })
  it('el armazón lo monta donde hay pastilla, y lo esconde con el menú + o una hoja abiertos', () => {
    const a = leer('components/armazon/Armazon.jsx')
    expect(a).toMatch(/<FlotanteLucas/)
    expect(a).toMatch(/hayPastilla && <FlotanteLucas/)
    expect(a).toMatch(/ocultar=\{menuCrear/)
  })
  it('la ruta de estado existe y pide sesión', () => {
    const r = leer('app/api/asistente/estado/route.js')
    expect(r).toMatch(/getServerSession/)
    expect(r).toMatch(/sugerencias\(/)
  })
})
