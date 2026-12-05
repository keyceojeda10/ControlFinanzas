// Plan 2026-12-04-lucas-super-empleado, Task 18. Carlos, 5 dic 2026: «¿le puede dar
// como unas tarjetas o unos botones para que seleccione el modo de interés?… u otras
// opciones en cualquier otro proceso». Anclado en código, nunca en comentarios.
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

vi.mock('@/lib/lucas/llamar', () => ({ llamarRuta: vi.fn(async () => ({ status: 200, json: [{ id: 'cmnequi0001', nombre: 'Nequi', activo: true }, { id: 'cmbanco0002', nombre: 'Bancolombia' }] })) }))

import { armarOpciones } from '@/lib/lucas/opciones'
import { crearConsultor } from '@/lib/lucas/consultar'
import { entrada } from '@/lib/lucas/catalogo'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')
const RECETAS = { recetas: [{ modo: 'fijo', tasa: 20, frecuencia: 'diario', diasPlazo: 30, sinPlazo: false, seguro: false, pct: 60 }], mezcla: true }

describe('armarOpciones', () => {
  it('modo: «Como siempre» con la receta del negocio primero, y luego los modos con lo que son', () => {
    const r = armarOpciones({ tipo: 'modo', pregunta: '¿Cómo se lo presto?' }, { comoPresta: RECETAS })
    expect(r.ok).toBe(true)
    expect(r.opciones[0].texto).toBe('Como siempre')
    expect(r.opciones[0].detalle).toBe('Clásico · 20 % mensual · cobro diario · 30 días')
    expect(r.opciones[0].responde).toMatch(/Clásico/)
    expect(r.opciones.map((o) => o.texto)).toEqual(['Como siempre', 'Clásico', 'De una vez', 'Globo', 'Sobre saldo', 'Manual'])
    expect(r.opciones.find((o) => o.texto === 'De una vez').detalle).toMatch(/una sola vez/)
  })
  it('modo sin préstamos recientes: solo los modos', () => {
    const r = armarOpciones({ tipo: 'modo', pregunta: '¿Cómo?' }, { comoPresta: { recetas: [] } })
    expect(r.opciones[0].texto).toBe('Clásico')
  })
  it('cuenta: Efectivo y las cuentas del negocio', () => {
    const r = armarOpciones({ tipo: 'cuenta', pregunta: '¿De dónde sale?' }, { cuentas: [{ nombre: 'Nequi' }, { nombre: 'Bancolombia' }] })
    expect(r.opciones.map((o) => o.texto)).toEqual(['Efectivo', 'Nequi', 'Bancolombia'])
    expect(r.opciones[1].responde).toBe('Sale de Nequi')
  })
  it('libre: de 2 a 6, cortas y sin ids', () => {
    const r = armarOpciones({ tipo: 'libre', pregunta: '¿Cuál Juan?', opciones: [
      { texto: 'Juan Pérez', detalle: 'Cédula 123456 [id:cmx9tww8n000wwre2mqiyappq]' },
      { texto: 'Juan Camilo Rojas cmx9txih9001ewre27hpt8qlb', detalle: 'Cédula 987654' },
    ] }, {})
    expect(r.ok).toBe(true)
    expect(JSON.stringify(r.opciones)).not.toMatch(/cmx9t|\[id:/)
    expect(r.opciones[0].responde).toBe('Juan Pérez (Cédula 123456)')
  })
  it('libre con una sola opción o con más de seis no sirve', () => {
    expect(armarOpciones({ tipo: 'libre', pregunta: '¿?', opciones: [{ texto: 'A' }] }, {}).ok).toBe(false)
    expect(armarOpciones({ tipo: 'libre', pregunta: '¿?', opciones: Array.from({ length: 7 }, (_, i) => ({ texto: `O${i}` })) }, {}).ok).toBe(false)
  })
  it('un texto larguísimo se corta', () => {
    const r = armarOpciones({ tipo: 'libre', pregunta: '¿?', opciones: [{ texto: 'x'.repeat(200) }, { texto: 'y' }] }, {})
    expect(r.opciones[0].texto.length).toBeLessThanOrEqual(60)
  })
})

describe('ofrecer_opciones en el catálogo y el consultor', () => {
  it('es una consulta de los dos roles', () => {
    const e = entrada('ofrecer_opciones')
    expect(e.tipo).toBe('consulta')
    expect(e.roles).toEqual(['owner', 'cobrador'])
    expect(e.parametros.properties.tipo.enum).toEqual(['modo', 'cuenta', 'libre'])
  })
  it('cuenta pide las cuentas a /api/metodos-pago y deja los botones', async () => {
    const dejadas = []
    const c = crearConsultor({ origin: 'http://x', cookie: '', orgId: 'o', db: {}, alOpciones: (o) => dejadas.push(o) })
    const t = await c('ofrecer_opciones', { tipo: 'cuenta', pregunta: '¿De dónde sale la plata?' })
    expect(dejadas[0].opciones.map((o) => o.texto)).toEqual(['Efectivo', 'Nequi', 'Bancolombia'])
    expect(t).toMatch(/solo la pregunta/i)
  })
})

describe('la ruta, el chat y los prompts', () => {
  it('la ruta emite el evento opciones y le pasa la receta al consultor', () => {
    const r = sinComentarios(leer('app/api/asistente/route.js'))
    expect(r).toMatch(/alOpciones: \(o\) => \{ opciones = o \}/)
    expect(r).toMatch(/emitir\(\{ type: 'opciones', \.\.\.opciones \}\)/)
    expect(r).toMatch(/comoPresta: ctx\?\.comoPresta/)
  })
  it('el chat pinta los botones y solo los del último mensaje se tocan', () => {
    const chat = sinComentarios(leer('components/asistente/AsistenteChat.jsx'))
    expect(chat).toMatch(/parsed\.type === 'opciones'/)
    expect(chat).toMatch(/<OpcionesLucas opciones=\{msg\.opciones\} activas=\{i === messages\.length - 1 && !loading\} onElegir=\{\(o\) => sendMessage\(o\.responde\)\} \/>/)
    expect(chat).toMatch(/m\.type === 'opciones'/)
  })
  it('los dos prompts mandan preguntar con botones', () => {
    const p = sinComentarios(leer('lib/asistente.js'))
    expect((p.match(/ofrecer_opciones/g) ?? []).length).toBeGreaterThanOrEqual(2)
  })
})

describe('los botones no piden permiso (examen x05, 5 dic)', () => {
  it('la herramienta y el prompt dicen que «¿lo hago?» lo contesta la tarjeta', async () => {
    const { entrada: e } = await import('@/lib/lucas/catalogo')
    expect(e('ofrecer_opciones').descripcion).toMatch(/NO la uses para pedir permiso/)
    expect(leer('lib/asistente.js')).toMatch(/Si falta el modo, tu pregunta SON los botones de modo/)
  })
})

describe('el historial de los botones no se repite como respuesta (examen b04, 5 dic)', () => {
  it('se resume como nota entre corchetes, no como frase de Lucas', () => {
    const c = leer('components/asistente/AsistenteChat.jsx')
    expect(c).toMatch(/content: `\[Nota: le mostré botones para escoger: \$\{/)
    expect(c).not.toMatch(/content: `Te di a escoger:/)
  })
})
