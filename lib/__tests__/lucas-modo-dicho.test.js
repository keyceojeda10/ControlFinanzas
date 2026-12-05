// Carlos, 5 dic 2026: «no podemos intuir que es clásico, no podemos intuir que es de
// una sola vez… el usuario tiene que decir, personalizar ese préstamo». Si no dijo
// el modo de interés, Lucas pregunta con los botones de modo; no lo escoge.
// Anclado en código, nunca en comentarios.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { modoDicho } from '@/lib/lucas/crear-prestamo'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

describe('modoDicho', () => {
  it('sin modo: «al 20 % semanal a 8 semanas» no dice cómo se cobra el interés', () => {
    expect(modoDicho('Préstale 600 mil a Diana al 20 % semanal a 8 semanas')).toBe(false)
    expect(modoDicho('Préstale 300 mil a Gloria')).toBe(false)
    expect(modoDicho('400 mil al 20 diario desde el 20 de noviembre, lleva 120 mil pagados')).toBe(false)
  })
  it('k02: «anótale de una vez un abono» es «enseguida», no el modo De una vez', () => {
    expect(modoDicho('Préstale 200 mil a Carmen Ríos al 20 % diario 30 días y anótale de una vez un abono de 10 mil')).toBe(false)
    expect(modoDicho('hazlo de una vez')).toBe(false)
    expect(modoDicho('el interés de una vez, al 20')).toBe(true)
    expect(modoDicho('le cobro de una vez el 20 %')).toBe(true)
  })
  it('con el modo dicho en sus palabras', () => {
    for (const t of ['Préstale 500 mil de una vez al 10 %', 'clásico al 20', 'que me pague solo el interés y el capital al final',
      'globo al 10 mensual', 'sobre saldo al 5', 'la cuota se la pongo yo', 'decreciente', 'un préstamo abierto sin plazo']) {
      expect(modoDicho(t), t).toBe(true)
    }
  })
  it('lo que mandan los botones de modo cuenta como dicho', () => {
    expect(modoDicho('Modo Clásico')).toBe(true)
    expect(modoDicho('Modo De una vez')).toBe(true)
    expect(modoDicho('Como siempre: Clásico, 20 % mensual, cobro diario, 30 días')).toBe(true)
    expect(modoDicho('Modo Manual')).toBe(true)
  })
})

describe('el freno en la ruta y el prompt', () => {
  it('crear_prestamo sin modo dicho no se ensaya: se pregunta con los botones de modo', () => {
    const r = sinComentarios(leer('app/api/asistente/route.js'))
    expect(r).toMatch(/if \(!modoDicho\(loQueDijo\)\) return \{ ok: false, error: SIN_MODO \}/)
  })
  it('la receta ya no escoge el modo por la persona', () => {
    const p = leer('lib/asistente.js')
    expect(p).not.toMatch(/presta como la primera \(es como presta casi siempre\)/)
    expect(p).toMatch(/EL MODO DE INTERÉS NO SE ADIVINA/)
  })
})

describe('el orden de las preguntas y buscar primero', () => {
  const p = leer('lib/asistente.js')
  it('si falta el modo y algo más, primero el modo con botones (salvo un monto dudoso)', () => {
    expect(p).toMatch(/Si falta el modo y algo más, pregunta PRIMERO el modo con los botones/)
  })
  it('«préstale a fulano»: primero lo busca', () => {
    expect(p).toMatch(/«Préstale a <nombre>»: lo PRIMERO es lookup_client con ese nombre/)
  })
})
