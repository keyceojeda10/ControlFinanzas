// Plan 2026-12-04-lucas-super-empleado, Task 16: Lucas enseña con lo que la app
// ya tiene (59 videos, 38 guías, el instalador de un toque) en vez de inventar.
// Medido el 5 dic sin herramienta: dijo «búscala en Play Store» y «no tengo
// videos». Anclado en código, nunca en comentarios.
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

vi.mock('@/lib/lucas/llamar', () => ({ llamarRuta: vi.fn() }))

import { ensenar } from '@/lib/lucas/ensenar'
import { crearConsultor } from '@/lib/lucas/consultar'
import { entrada, herramientasPara } from '@/lib/lucas/catalogo'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

describe('ensenar', () => {
  it('con una guía, devuelve su texto para que Lucas explique con lo escrito, sin emojis ni asteriscos', () => {
    const r = ensenar({ guia: 'crear-ruta' }, { rol: 'owner' })
    expect(r.ok).toBe(true)
    expect(r.ayuda.guia).toEqual({ id: 'crear-ruta', titulo: 'Cómo crear una ruta' })
    expect(r.texto).toMatch(/Quién la recorre/)
    expect(r.texto).not.toMatch(/\*/)
    expect(r.texto).not.toMatch(/\p{Extended_Pictographic}/u)
  })

  it('con un video, lo deja con su título y su duración', () => {
    const r = ensenar({ video: 'rutas-lista' }, { rol: 'owner' })
    expect(r.ok).toBe(true)
    expect(r.ayuda.video.id).toBe('rutas-lista')
    expect(r.ayuda.video.titulo).toBe('Rutas: crear, ordenar y recorrer')
    expect(typeof r.ayuda.video.duracion === 'number' || r.ayuda.video.duracion === null).toBe(true)
  })

  it('un video o una guía que no existen son error, no una tarjeta vacía', () => {
    expect(ensenar({ video: 'como-hacerse-rico' }, { rol: 'owner' }).ok).toBe(false)
    expect(ensenar({ guia: 'nada' }, { rol: 'owner' }).ok).toBe(false)
    expect(ensenar({}, { rol: 'owner' }).ok).toBe(false)
  })

  it('al cobrador no se le deja un video que es solo del dueño', () => {
    const r = ensenar({ video: 'capital-capital' }, { rol: 'cobrador' })
    expect(r.ok).toBe(false)
  })

  it('instalar trae el botón, la guía de instalar y el video de instalar, y dice que NO está en tiendas', () => {
    const r = ensenar({ instalar: true }, { rol: 'cobrador' })
    expect(r.ok).toBe(true)
    expect(r.ayuda.instalar).toBe(true)
    expect(r.ayuda.guia?.id).toBe('offline')
    expect(r.ayuda.video?.id).toBe('inicio-instalar')
    expect(r.texto).toMatch(/no está en Play Store ni en App Store/i)
  })
})

describe('ensenar en el catálogo', () => {
  it('es una consulta de los dos roles', () => {
    const e = entrada('ensenar')
    expect(e.tipo).toBe('consulta')
    expect(e.roles).toEqual(['owner', 'cobrador'])
    expect(herramientasPara('cobrador').some((h) => h.function.name === 'ensenar')).toBe(true)
  })
  it('el modelo escoge de listas cerradas: los ids de los videos visibles y de las guías', () => {
    const p = entrada('ensenar').parametros.properties
    expect(p.video.enum).toContain('rutas-lista')
    expect(p.guia.enum).toContain('crear-ruta')
    expect(p.instalar.type).toBe('boolean')
  })
})

describe('el consultor', () => {
  const base = { origin: 'http://x', cookie: '', orgId: 'o1', db: {}, hoy: '2026-12-05' }
  it('deja la ayuda y le pasa la guía al modelo', async () => {
    const dejadas = []
    const c = crearConsultor({ ...base, rol: 'owner', alAyuda: (a) => dejadas.push(a) })
    const t = await c('ensenar', { guia: 'crear-ruta', video: 'rutas-lista' })
    expect(dejadas).toHaveLength(1)
    expect(dejadas[0].video.id).toBe('rutas-lista')
    expect(t).toMatch(/Quién la recorre/)
  })
  it('si no existe, el modelo ve por qué y no deja nada', async () => {
    const dejadas = []
    const c = crearConsultor({ ...base, rol: 'owner', alAyuda: (a) => dejadas.push(a) })
    expect(await c('ensenar', { video: 'nada' })).toMatch(/no existe/i)
    expect(dejadas).toHaveLength(0)
  })
})

describe('la ruta, el chat y la tarjeta', () => {
  it('la ruta emite el evento ayuda y le dice al consultor el rol', () => {
    const r = sinComentarios(leer('app/api/asistente/route.js'))
    expect(r).toMatch(/alAyuda: \(a\) => ayudas\.push\(a\)/)
    expect(r).toMatch(/emitir\(\{ type: 'ayuda', ayuda \}\)/)
    expect(r).toMatch(/rol: rolLucas,/)
  })
  it('el chat pinta AyudaCard y la recuerda', () => {
    const chat = sinComentarios(leer('components/asistente/AsistenteChat.jsx'))
    expect(chat).toMatch(/parsed\.type === 'ayuda'/)
    expect(chat).toMatch(/<AyudaCard ayuda=\{msg\.ayuda\} \/>/)
    expect(chat).toMatch(/m\.type === 'ayuda'/)
  })
  it('la tarjeta abre el video de la app, la guía en su modal y el instalador de un toque', () => {
    const card = sinComentarios(leer('components/asistente/AyudaCard.jsx'))
    expect(card).toMatch(/profe\?\.abrir\(ayuda\.video\.id, \{ via: 'lucas' \}\)/)
    expect(card).toMatch(/<ModalGuia guia=\{guiaAbierta\}/)
    expect(card).toMatch(/pedirInstalar\('lucas'\)/)
  })
  it('los dos prompts mandan usar ensenar y dicen que no está en tiendas', () => {
    const p = sinComentarios(leer('lib/asistente.js'))
    expect((p.match(/ensenar/g) ?? []).length).toBeGreaterThanOrEqual(2)
    expect(p).toMatch(/NO está en Play Store ni en App Store/)
  })
})
