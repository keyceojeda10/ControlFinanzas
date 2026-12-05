// Carlos, 5 dic 2026: «me pareció muy soso… la gente nunca ha visto a Lucas… deben haber
// pequeños ejemplos interactivos de qué se puede hacer con Lucas, dónde lo pueden
// encontrar… una animación en el botón de Lucas… un regalito que se va inflando,
// temblando y explota, y sale Lucas ahí ubicado donde lo dejamos». Anclado en código.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { DEMOS, DONDE_ESTA } from '@/lib/lucas/regalo-demos'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

describe('los ejemplos de la presentación', () => {
  it('seis escenas: cobrar, preguntar, prestar, cuaderno, informes y aprender', () => {
    expect(DEMOS.map((d) => d.id)).toEqual(['cobrar', 'preguntar', 'prestar', 'cuaderno', 'informe', 'aprender'])
  })
  it('cada una tiene su titular, lo que la persona dice y lo que Lucas contesta', () => {
    for (const d of DEMOS) {
      expect(d.titular.length).toBeGreaterThan(10)
      expect(d.dice.length).toBeGreaterThan(5)
      expect(['tarjeta', 'texto', 'botones', 'cuaderno', 'archivo', 'ayuda']).toContain(d.respuesta.tipo)
    }
  })
  it('prestar enseña que el modo se pregunta con botones (no se adivina)', () => {
    const p = DEMOS.find((d) => d.id === 'prestar')
    expect(p.respuesta.tipo).toBe('botones')
    expect(p.respuesta.opciones.map((o) => o.texto)).toContain('Clásico')
  })
  it('son de mentira y lo dicen: nada de datos de un negocio real', () => {
    expect(JSON.stringify(DEMOS)).not.toMatch(/c[a-z0-9]{20,}/)
  })
  it('dónde está: el flotante, el + y las fichas', () => {
    expect(DONDE_ESTA.map((d) => d.id)).toEqual(['flotante', 'mas', 'fichas'])
  })
})

describe('el video pasa solo, como historias (Carlos: «que vayan pasando como si fuera una diapositiva»)', () => {
  const demo = sinComentarios(leer('components/lucas/DemoLucas.jsx'))
  it('sin pastillas que tocar: una línea de tiempo por escena y barras de progreso', () => {
    expect(demo).not.toMatch(/role="tablist"/)
    expect(demo).toMatch(/en\(t, \(\) => setActual\(\(i\) => \(i \+ 1\) % demos\.length\)\)/)
    expect(demo).toMatch(/className=\{i === actual \? 'cf-demo-barra' : undefined\}/)
  })
  it('se ve escribir la frase letra a letra', () => {
    expect(demo).toMatch(/d\.dice\.slice\(0, letras\)/)
  })
})

describe('la presentación', () => {
  const r = sinComentarios(leer('components/lucas/RegaloLucas.jsx'))
  it('pinta los ejemplos interactivos y dónde está', () => {
    expect(r).toMatch(/<DemoLucas demos=\{/)
    expect(r).toMatch(/DONDE_ESTA\.map/)
    expect(r).toMatch(/>Te presento a Lucas</)
  })
  it('sin emojis', () => {
    expect(leer('components/lucas/RegaloLucas.jsx') + leer('components/lucas/DemoLucas.jsx') + leer('lib/lucas/regalo-demos.js')).not.toMatch(/\p{Extended_Pictographic}/u)
  })
})

describe('el regalito en el botón flotante', () => {
  const r = sinComentarios(leer('components/lucas/RegaloLucas.jsx'))
  it('se dibuja donde está el flotante de verdad y lo esconde mientras', () => {
    expect(r).toMatch(/document\.querySelector\('\.cf-lucas-flotante'\)/)
    expect(r).toMatch(/document\.body\.classList\.add\('cf-regalo-en-curso'\)/)
  })
  it('se infla, tiembla y explota; después Lucas aparece en su sitio', () => {
    const css = leer('app/globals.css')
    expect(css).toMatch(/@keyframes cf-regalo-infla/)
    expect(css).toMatch(/@keyframes cf-regalo-pedazo/)
    expect(css).toMatch(/\.cf-lucas-aparece \{/)
    expect(r).toMatch(/classList\.add\('cf-lucas-aparece'\)/)
  })
  it('con «reducir movimiento» no hay regalito: va derecho a la presentación', () => {
    expect(r).toMatch(/prefers-reduced-motion: reduce/)
  })
})

describe('el regalo y los avisos del día no se pisan (medido el 5 dic)', () => {
  const r = sinComentarios(leer('components/lucas/RegaloLucas.jsx'))
  it('mientras el regalo está pendiente, el cuerpo lo dice', () => {
    expect(r).toMatch(/document\.body\.classList\.add\('cf-regalo-pendiente'\)/)
    expect(r).toMatch(/window\.dispatchEvent\(new CustomEvent\(EVENTO_REGALO_CERRADO/)
  })
  it('el regalito espera a que la página cargue y no haya otra ventana', () => {
    expect(r).toMatch(/document\.querySelector\('\[aria-modal="true"\]'\)/)
    expect(r).toMatch(/setTimeout\(ok, 1200\)/)
  })
  it('«Hoy te toca cobrar» espera al regalo', () => {
    expect(sinComentarios(leer('components/cf/AvisoCobrarHoy.jsx'))).toMatch(/despuesDelRegalo\(/)
  })
  it('la promo de fin de año sale recogida si el regalo está pendiente', () => {
    expect(sinComentarios(leer('components/cf/PromoFinDeAno.jsx'))).toMatch(/regaloPendiente\(\)/)
  })
})

describe('el flotante no abre su cápsula durante el regalo (medido el 5 dic)', () => {
  it('con el regalo pendiente, la cápsula espera a otra pantalla', () => {
    expect(sinComentarios(leer('components/lucas/FlotanteLucas.jsx'))).toMatch(/if \(!vivo \|\| !c \|\| regaloPendiente\(\)\) return/)
  })
  it('el rótulo se pone a la izquierda del regalito en píxeles, no con 100vw', () => {
    const r = sinComentarios(leer('components/lucas/RegaloLucas.jsx'))
    expect(r).not.toMatch(/calc\(100vw/)
    expect(r).toMatch(/right: sitio\.derecha \+ 14/)
  })
})
