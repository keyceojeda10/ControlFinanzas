// Carlos, 5 dic 2026 (capturas): en «Cobrar hoy» Lucas no sale; dentro de la ruta
// «Empezar recorrido» lo tapa; y la barra de escribir saca rayados amarillos feos.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { contextoDeLucas } from '@/lib/lucas/contexto'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

describe('el contexto de Lucas en el cobro y en la ruta', () => {
  it('«cobros»: está cobrando la lista de hoy y puede dictar varios pagos', () => {
    const t = contextoDeLucas({ tipo: 'cobros' })
    expect(t).toMatch(/COBRAR HOY/)
    expect(t).toMatch(/varios pagos/)
  })
  it('«ruta»: la ruta con su id, y lo que pregunta es de ESA ruta', () => {
    const t = contextoDeLucas({ tipo: 'ruta', id: 'cmruta123456', nombre: 'Ruta norte' })
    expect(t).toMatch(/RUTA «Ruta norte» \[rutaId:cmruta123456\]/)
  })
  it('una ruta sin id con forma de id no entra', () => {
    expect(contextoDeLucas({ tipo: 'ruta', id: 'x' })).toBe('')
  })
})

describe('Cobrar hoy tiene a Lucas', () => {
  it('su botón va en la barra de abajo, al lado de «Empezar ruta», y abre la hoja con el cobro de hoy', () => {
    const c = sinComentarios(leer('components/pantallas/CobrarHoy.jsx'))
    expect(c).toMatch(/aria-label="Pregúntale a Lucas"/)
    expect(c).toMatch(/<HojaLucas abierta=\{lucas\} onCerrar=\{\(\) => setLucas\(false\)\} contexto=\{\{ tipo: 'cobros' \}\} \/>/)
  })
})

describe('en la ruta, Lucas no queda tapado y sabe de qué ruta se habla', () => {
  it('«Empezar recorrido» deja el hueco de Lucas a la derecha', () => {
    expect(sinComentarios(leer('app/(dashboard)/rutas/[id]/page.jsx'))).toMatch(/paddingRight: 'calc\(var\(--cf-pad-screen\) \+ 72px\)'/)
  })
  it('el flotante, dentro de una ruta, abre la hoja con esa ruta', () => {
    const a = sinComentarios(leer('components/armazon/Armazon.jsx'))
    expect(a).toMatch(/const rutaAbierta = pathname\.match\(\/\^\\\/rutas\\\/\(\[a-z0-9\]\{6,40\}\)\$\/i\)/)
    expect(a).toMatch(/contexto=\{\{ tipo: 'ruta', id: rutaAbierta\[1\], nombre: '' \}\}/)
  })
})

describe('la barra de escribir sin rayados', () => {
  it('el campo no saca su propio rectángulo de foco y la caja enfocada es un borde suave', () => {
    const css = leer('app/globals.css')
    expect(css).toMatch(/\.cf-lucas-caja textarea:focus, \.cf-lucas-caja textarea:focus-visible \{ outline: none !important; box-shadow: none !important; \}/)
    expect(css).not.toMatch(/\.cf-lucas-caja:focus-within \{ border-color: var\(--cf-gold\) !important/)
  })
})
