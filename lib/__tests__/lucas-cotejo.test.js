import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const lucas = readFileSync(join(process.cwd(), 'components/pantallas/Lucas.jsx'), 'utf8')
const cuerpo = lucas.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

// Rediseño del 5 dic 2026 (spec 2026-12-05-lucas-identidad-design, Task 10): el
// titular y los dos grupos fijos se cambiaron por los círculos de encargos y
// «Te lo hago ya» con cifras reales; el micrófono gris, por la marca como
// botón de hablarle. Lo que estas pruebas protegían sigue: que se vea que Lucas
// HACE cosas, que haya voz, que Enviar arranque apagado y el descargo.
describe('Lucas dice que HACE cosas, no solo que contesta', () => {
  it('lo primero que se ve son encargos, no preguntas', () => {
    expect(cuerpo).toMatch(/<AccesosCirculos/)
    expect(cuerpo).toMatch(/>\s*Te lo hago ya\s*</)
  })

  it('las sugerencias van en dos grupos: lo que hace y lo que se le pregunta', () => {
    expect(cuerpo).toMatch(/>\s*Te lo hago ya\s*</)
    expect(cuerpo).toMatch(/>\s*Pregúntale\s*</)
  })

  it('el campo invita a escribirle', () => {
    expect(cuerpo).toMatch(/placeholder="Escríbele…"/)
  })
})

describe('el compositor', () => {
  it('tiene voz: el publico teclea poco y va caminando', () => {
    expect(cuerpo).toMatch(/\{voz && <div/)
    // El rótulo «Toca para hablarle» se fue: el botón es un micrófono y se entiende solo (Task 17).
    expect(cuerpo).not.toMatch(/>\s*Toca para hablarle\s*</)
  })

  it('enviar arranca apagado y se enciende al escribir', () => {
    // Un boton dorado sin nada que enviar es una promesa vacia.
    expect(cuerpo).toMatch(/disabled=\{deshabilitado \|\| !listo\}/)
  })

  it('el campo no baja de 16px o iOS hace zoom al enfocar', () => {
    expect(lucas).toMatch(/fontSize: 16,\s*\/\/ menos de 16 y iOS/)
  })

  it('el descargo esta siempre', () => {
    expect(cuerpo).toMatch(/Lucas se puede equivocar/)
    expect(cuerpo).toMatch(/Los números salen de tu app/)
  })
})

describe('lo que NO va aqui', () => {
  it('no hay contador de cuota «200 de 200» en la hoja', () => {
    // Doscientos de que. La spec del 5 dic pone el cupo en el chip de la banda
    // («N de M hoy», o «Sin límite hasta el 31»), no como cifra suelta en la hoja.
    expect(cuerpo).not.toMatch(/\d+\s*de\s*200/)
  })

  it('no hay emojis: los iconos son SVG', () => {
    expect(lucas).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2700}-\u{27BF}]/u)
  })
})
