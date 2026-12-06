// Carlos, 5 dic 2026: «no podemos intuir que es clásico, no podemos intuir que es de
// una sola vez… el usuario tiene que decir, personalizar ese préstamo». Si no dijo
// el modo de interés, Lucas pregunta con los botones de modo; no lo escoge.
// Anclado en código, nunca en comentarios.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { modoDicho, cuotaDicha, revisarCuotaDicha } from '@/lib/lucas/crear-prestamo'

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
    expect(r).toMatch(/if \(!modoDicho\(loQueDijo\) && cuotaDicha\(loUltimoQueDijo\) === null\) return \{ ok: false, error: SIN_MODO \}/)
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

/* 6 dic 2026, producción: «500.000 al 20 % y le voy a cobrar 100.000 por seis
   semanas» → «Son seis cuotas semanales de 100.000» → «Cada semana paga 100 pesos
   y ahí va el capital más los intereses incluidos». Lucas preguntó el modo tres
   veces y la persona se fue. Decir la cuota fija la plata: eso ES decir el modo.
   Y ojo: esa cuota la da De una vez (20 % sobre todo = 600 mil ÷ 6), no el
   Clásico (prorratea el 20 % por mes: 650 mil ÷ 6). */
describe('la cuota dicha (6 dic, el bucle del modo)', () => {
  it('lee la cuota en sus palabras', () => {
    expect(cuotaDicha('Son seis cuotas semanales de 100.000')).toBe(100000)
    expect(cuotaDicha('Cada semana paga 100 pesos y ahí va el capital más los intereses incluidos')).toBe(100000)
    expect(cuotaDicha('6 cuotas de 100 mil')).toBe(100000)
    expect(cuotaDicha('que pague 25 mil diarios')).toBe(25000)
    expect(cuotaDicha('cuota de $45.500 cada quincena')).toBe(45500)
  })
  it('un monto prestado o una tasa no son la cuota', () => {
    expect(cuotaDicha('Préstale 500.000 al 20 %')).toBe(null)
    expect(cuotaDicha('Préstale 600 mil a Diana al 20 % semanal a 8 semanas')).toBe(null)
    expect(cuotaDicha('anótale un abono de 10 mil')).toBe(null)
  })
  it('vale la última que dijo', () => {
    expect(cuotaDicha('cuotas de 90 mil\nno, mejor cuotas de 100 mil')).toBe(100000)
  })
  it('con la cuota dicha en lo último que dijo, el modo está dicho (y no con una de hace diez mensajes)', () => {
    const r = sinComentarios(leer('app/api/asistente/route.js'))
    expect(r).toMatch(/if \(!modoDicho\(loQueDijo\) && cuotaDicha\(loUltimoQueDijo\) === null\) return \{ ok: false, error: SIN_MODO \}/)
    expect(r).toMatch(/const loUltimoQueDijo = \[\.\.\.history\.slice\(-10\)\.filter\(\(h\) => h\.role === 'user'\)\.slice\(-2\)/)
  })
  it('«capital e intereses incluidos» sin cuota NO dice el modo (Clásico y De una vez los incluyen)', () => {
    expect(modoDicho('500 mil al 20 % con capital e intereses incluidos')).toBe(false)
  })
})

describe('revisarCuotaDicha: la tarjeta no sale con otra cuota', () => {
  const dijo = '500.000 al 20% a seis semanas\nSon seis cuotas semanales de 100.000'
  it('Clásico da otra cuota: se rechaza y se le dice qué modo la da', () => {
    const e = revisarCuotaDicha({ dijo, ensayo: { cuotaDiaria: 108333.33 } })
    expect(e).toMatch(/100\.000/)
    expect(e).toMatch(/108\.333/)
    expect(e).toMatch(/De una vez/)
    expect(e).toMatch(/cuotaManual/)
    expect(e).toMatch(/No le preguntes el modo/)
  })
  it('De una vez da su cuota: pasa', () => {
    expect(revisarCuotaDicha({ dijo, ensayo: { cuotaDiaria: 100000 } })).toBe(null)
  })
  it('redondeo de centavos o de menos del 1 %: pasa (la tarjeta enseña la cifra exacta)', () => {
    expect(revisarCuotaDicha({ dijo: '7 cuotas de 85 mil', ensayo: { cuotaDiaria: 85714.29 } })).toBe(null)
  })
  it('sin cuota dicha no revisa nada', () => {
    expect(revisarCuotaDicha({ dijo: 'Modo Clásico', ensayo: { cuotaDiaria: 1 } })).toBe(null)
  })
  it('la ruta lo aplica después del ensayo', () => {
    const r = sinComentarios(leer('app/api/asistente/route.js'))
    expect(r).toMatch(/revisarCuotaDicha\(\{ dijo: loUltimoQueDijo, ensayo: r\.ensayo \}\)/)
  })
  it('el prompt: decir la cuota es decir el modo, y no se pregunta dos veces', () => {
    const p = leer('lib/asistente.js')
    expect(p).toMatch(/SI DIJO LA CUOTA/)
    expect(p).toMatch(/Nunca preguntes el modo dos veces seguidas/)
  })
})
