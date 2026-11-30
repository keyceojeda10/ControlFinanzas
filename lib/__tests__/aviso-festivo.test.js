// lib/__tests__/aviso-festivo.test.js
//
// El aviso del Inicio: «Hoy es festivo» / «Mañana martes 8 es festivo», y el dueño contesta si
// cobra. La decisión de cuándo avisar vive en `avisoDeFestivo` (lib/festivos-colombia.js,
// con sus propias pruebas); aquí se cuida lo que el aviso hace con ella:
//   · los textos y botones, anclados en el JSX (no en un comentario);
//   · que decida con la fecha de Bogotá y con lo que el servidor ya guardó;
//   · que solo lo vea el dueño y nunca rompa el Inicio;
//   · el helper puro que convierte lo que devuelve `GET /api/festivos` en lo que
//     `avisoDeFestivo` espera ('YYYY-MM-DD' del día guardado, jamás la hora local).

import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { avisoDeFestivo } from '@/lib/festivos-colombia'
import { marcadosDeFestivos, respondidosDeRespuestas, diaDeLaFecha, conRespondido } from '@/lib/festivos/aviso'
import AvisoFestivo from '@/components/cf/AvisoFestivo'

/* ── Para pintar el componente de verdad, sin navegador ──
   No hay jsdom: se pinta con `renderToStaticMarkup` y se fijan a mano los estados
   que el componente guarda con `useState` (en este ORDEN: datos, contestado,
   guardando, error) y el día de hoy, que sale de `getLocalDateStr`. `useEffect` no
   corre en el servidor, así que el fetch no sale. */
const previstos = vi.hoisted(() => ({ estados: [], hoy: '2026-12-08' }))
vi.mock('react', async (importar) => {
  const real = await importar()
  return {
    ...real,
    useEffect: () => {},
    useState: (inicial) => [previstos.estados.length ? previstos.estados.shift() : inicial, () => {}],
  }
})
vi.mock('@/lib/i18n', async (importar) => ({
  ...(await importar()),
  getLocalDateStr: () => previstos.hoy,
}))

/* Los comentarios de este repo citan el código y los textos que describen: una
   prueba que busque texto plano se acusa a sí misma. */
const sinNotas = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const leer = (ruta) => sinNotas(readFileSync(join(process.cwd(), ruta), 'utf8'))

const aviso = leer('components/cf/AvisoFestivo.jsx')
const dashboard = leer('app/(dashboard)/dashboard/page.jsx')
const resumen = leer('app/api/dashboard/resumen/route.js')

describe('AvisoFestivo: los textos, tal cual', () => {
  it('el mismo día: título, pregunta y los dos botones', () => {
    expect(aviso).toContain('Hoy es festivo')
    expect(aviso).toContain('¿Tus cobradores salen hoy?')
    expect(aviso).toMatch(/>Hoy no se cobra</)
    expect(aviso).toMatch(/>Sí cobro hoy</)
  })

  it('la víspera: título, pregunta y los dos botones', () => {
    // El título de la víspera lleva el día: «Mañana martes 8 es festivo».
    expect(aviso).toMatch(/const dia = diaDeLaFecha\(aviso\.fecha\)/)
    expect(aviso).toMatch(/\['Mañana',\s*dia,\s*'es festivo'\]/)
    expect(aviso).toContain('¿Cobras?')
    expect(aviso).toMatch(/>No cobro</)
    expect(aviso).toMatch(/>Sí cobro</)
  })

  it('el aviso dice qué pasa si no se cobra', () => {
    expect(aviso).toContain('Si no se cobra, a nadie se le cuenta atraso por hoy y sus cuotas pasan al próximo día de cobro.')
  })

  it('un fallo al guardar se dice y deja los botones', () => {
    expect(aviso).toContain('No se pudo guardar. Intenta otra vez.')
  })
})

describe('AvisoFestivo: cómo decide y qué manda', () => {
  it('decide con avisoDeFestivo y con el día de Bogotá (getLocalDateStr)', () => {
    expect(aviso).toMatch(/avisoDeFestivo\(/)
    expect(aviso).toMatch(/getLocalDateStr\(/)
  })

  it('no mira la hora local del aparato para el día', () => {
    expect(aviso).not.toMatch(/new Date\(\)\.(toISOString|getFullYear|getDate|getMonth)/)
    expect(aviso).not.toMatch(/toLocaleDateString/)
  })

  it('pide los festivos y las respuestas al servidor, él mismo', () => {
    expect(aviso).toMatch(/fetch\('\/api\/festivos'/)
  })

  it('contesta con POST /api/festivos/respuesta { fecha, cobra }', () => {
    expect(aviso).toMatch(/fetch\('\/api\/festivos\/respuesta'/)
    expect(aviso).toMatch(/method: 'POST'/)
    expect(aviso).toMatch(/JSON\.stringify\(\{ fecha: aviso\.fecha, cobra \}\)/)
  })

  it('«no se cobra» manda cobra:false y «sí cobro», cobra:true', () => {
    expect(aviso).toMatch(/contestar\(false\)/)
    expect(aviso).toMatch(/contestar\(true\)/)
  })

  it('tras contestar se esconde (contestado) y recarga el Inicio (onListo)', () => {
    expect(aviso).toMatch(/setContestado\(/)
    expect(aviso).toMatch(/contestado/)
    expect(aviso).toMatch(/onListo\?\.\(\)/)
  })

  it('tras contestar anota la fecha en lo respondido, para que salga la pregunta siguiente', () => {
    expect(aviso).toMatch(/setDatos\(\(?\w+\)? => conRespondido\(\w+, aviso\.fecha\)\)/)
  })

  it('mientras carga, o si algo falla, no pinta nada (return null)', () => {
    expect(aviso).toMatch(/return null/)
    expect(aviso).toMatch(/\.catch\(/)
  })

  it('solo pregunta por Colombia: fuera de él ni siquiera pide los festivos', () => {
    expect(aviso).toMatch(/pais !== 'co'/)
  })
})

describe('AvisoFestivo: el estilo del boceto, con tokens', () => {
  it('tarjeta ámbar con sus tokens y calendario en SVG', () => {
    expect(aviso).toContain('var(--cf-gold-tint)')
    expect(aviso).toContain('var(--cf-gold-border)')
    expect(aviso).toMatch(/<svg/)
  })

  it('botones de 44 px: el principal en tinta, el secundario en blanco con borde', () => {
    expect(aviso).toMatch(/height: 44/)
    expect(aviso).toContain('var(--cf-ink)')
    expect(aviso).toContain('var(--cf-card)')
    expect(aviso).toContain('var(--cf-border-strong)')
  })

  it('sin colores en duro y sin emojis', () => {
    expect(aviso).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(aviso).not.toMatch(/rgba?\(/)
    expect(aviso).not.toMatch(/\p{Extended_Pictographic}/u)
  })
})

describe('el Inicio: solo el dueño, arriba de la hoja', () => {
  it('importa y monta AvisoFestivo solo con esOwner', () => {
    expect(dashboard).toMatch(/import AvisoFestivo from '@\/components\/cf\/AvisoFestivo'/)
    expect(dashboard).toMatch(/esOwner && [^<]*<AvisoFestivo/)
  })

  it('le pasa el país, los días sin cobro del negocio y recarga con loadDashboard', () => {
    expect(dashboard).toMatch(/<AvisoFestivo[^>]*pais=\{country\}/)
    expect(dashboard).toMatch(/<AvisoFestivo[^>]*diasSinCobro=\{data\.diasSinCobro\}/)
    expect(dashboard).toMatch(/<AvisoFestivo[^>]*onListo=\{\(\) => loadDashboard\(\)\}/)
  })

  it('lo monta antes de la rama de carga que pinta el Panel (para todo dueño con datos)', () => {
    const aviso_ = dashboard.indexOf('<AvisoFestivo')
    // `\b`: sin él, `<Panel` también casaría con `<PanelDinero`.
    const panel = dashboard.search(/<Panel\b/)
    expect(aviso_).toBeGreaterThan(-1)
    expect(panel).toBeGreaterThan(-1)
    expect(aviso_).toBeLessThan(panel)
  })

  it('el país sale de useAuth (con su respaldo), no de una sesión que puede ser null', () => {
    expect(dashboard).toMatch(/const \{[^}]*\bcountry\b[^}]*\} = useAuth\(\)/)
  })
})

describe('el resumen del Inicio trae los días sin cobro del negocio', () => {
  it('diasSinCobro sale de la organización, parseado y [] si no hay', () => {
    expect(resumen).toMatch(/import \{[^}]*parsearDiasSinCobro[^}]*\} from '@\/lib\/dias-sin-cobro'/)
    expect(resumen).toMatch(/diasSinCobro: parsearDiasSinCobro\(org\?\.diasSinCobro\) \?\? \[\]/)
  })
})

describe('marcadosDeFestivos: el día guardado, nunca la hora local', () => {
  it('la medianoche UTC guardada es ese día, aunque en Bogotá aún sea el anterior', () => {
    // 2026-12-08T00:00:00.000Z son las 19:00 del 7 de diciembre en Bogotá.
    expect(marcadosDeFestivos([{ id: 1, fecha: '2026-12-08T00:00:00.000Z', nombre: 'x' }])).toEqual(['2026-12-08'])
  })

  it('acepta también un Date', () => {
    expect(marcadosDeFestivos([{ fecha: new Date(Date.UTC(2026, 11, 25)) }])).toEqual(['2026-12-25'])
  })

  it('una fecha rota se salta, no lanza (en el render sería pantalla en blanco)', () => {
    expect(() => marcadosDeFestivos([{ fecha: 'basura' }, { fecha: null }, {}, null, 7])).not.toThrow()
    expect(marcadosDeFestivos([{ fecha: 'basura' }, { fecha: null }, {}, null, 7, { fecha: '2026-12-08T00:00:00.000Z' }]))
      .toEqual(['2026-12-08'])
  })

  it('lo que no es lista da lista vacía', () => {
    expect(marcadosDeFestivos(undefined)).toEqual([])
    expect(marcadosDeFestivos(null)).toEqual([])
    expect(marcadosDeFestivos({})).toEqual([])
  })
})

describe('respondidosDeRespuestas: las fechas que el dueño ya contestó', () => {
  it('saca la fecha de cada respuesta, conteste lo que conteste', () => {
    expect(respondidosDeRespuestas([
      { fecha: '2026-12-08', cobra: false },
      { fecha: '2026-12-25', cobra: true },
    ])).toEqual(['2026-12-08', '2026-12-25'])
  })

  it('lo que no es una fecha en texto se salta; lo que no es lista da []', () => {
    expect(respondidosDeRespuestas([{ fecha: 5 }, null, {}, { fecha: '2026-12-08' }])).toEqual(['2026-12-08'])
    expect(respondidosDeRespuestas(undefined)).toEqual([])
  })
})

describe('de punta a punta con avisoDeFestivo (8 dic 2026, martes)', () => {
  const base = { pais: 'co', diasSinCobro: [] }

  it('el día de Inmaculada, sin contestar: avisa «hoy»', () => {
    expect(avisoDeFestivo({ ...base, hoy: '2026-12-08', marcados: [], respondidos: [] }))
      .toEqual({ cuando: 'hoy', fecha: '2026-12-08', nombre: 'Inmaculada Concepción' })
  })

  it('la víspera (lunes 7), sin contestar: avisa «mañana»', () => {
    expect(avisoDeFestivo({ ...base, hoy: '2026-12-07', marcados: [], respondidos: [] }))
      .toEqual({ cuando: 'manana', fecha: '2026-12-08', nombre: 'Inmaculada Concepción' })
  })

  it('con el festivo ya guardado (como lo manda GET /api/festivos), no vuelve a preguntar', () => {
    const marcados = marcadosDeFestivos([{ id: 1, fecha: '2026-12-08T00:00:00.000Z', nombre: 'Inmaculada Concepción' }])
    expect(avisoDeFestivo({ ...base, hoy: '2026-12-08', marcados, respondidos: [] })).toBeNull()
    expect(avisoDeFestivo({ ...base, hoy: '2026-12-07', marcados, respondidos: [] })).toBeNull()
  })

  it('con «sí cobro» contestado (no hay Festivo, sí hay respuesta), tampoco', () => {
    const respondidos = respondidosDeRespuestas([{ fecha: '2026-12-08', cobra: true }])
    expect(avisoDeFestivo({ ...base, hoy: '2026-12-08', marcados: [], respondidos })).toBeNull()
  })

  it('fuera de Colombia no avisa', () => {
    expect(avisoDeFestivo({ ...base, pais: 'mx', hoy: '2026-12-08', marcados: [], respondidos: [] })).toBeNull()
  })
})

describe('AvisoFestivo pintado (estados fijados a mano)', () => {
  const sinNada = { marcados: [], respondidos: [] }
  /** Pinta el aviso con `datos` y `hoy`; el resto de opciones fija contestado, guardando, error y país. */
  const pintar = (opciones) => {
    const { hoy, datos = sinNada, contestado = null, guardando = false, error = '', pais = 'co' } = opciones
    // `undefined` explícito (el resumen viejo) no es lo mismo que no decir nada: un
    // valor por defecto lo taparía.
    const diasSinCobro = 'diasSinCobro' in opciones ? opciones.diasSinCobro : []
    previstos.hoy = hoy
    previstos.estados = [datos, contestado, guardando, error]
    return renderToStaticMarkup(createElement(AvisoFestivo, { pais, diasSinCobro, onListo: () => {} }))
  }

  it('el mismo día: título, pregunta, botones y la línea del atraso', () => {
    const html = pintar({ hoy: '2026-12-08' })
    expect(html).toContain('Hoy es festivo')
    expect(html).toContain('Inmaculada Concepción. ¿Tus cobradores salen hoy?')
    expect(html).toContain('>Hoy no se cobra<')
    expect(html).toContain('>Sí cobro hoy<')
    expect(html).toContain('Si no se cobra, a nadie se le cuenta atraso por hoy y sus cuotas pasan al próximo día de cobro.')
    expect(html).not.toContain('Mañana')
  })

  it('la víspera: título, «<Nombre>. ¿Cobras?» y los botones cortos', () => {
    const html = pintar({ hoy: '2026-12-07' })
    expect(html).toContain('>Mañana martes 8 es festivo<')
    expect(html).toContain('aria-label="Mañana martes 8 es festivo"')
    expect(html).toContain('Inmaculada Concepción. ¿Cobras?')
    expect(html).toContain('>No cobro<')
    expect(html).toContain('>Sí cobro<')
    expect(html).toContain('por mañana')
    expect(html).not.toContain('Hoy es festivo')
    expect(html).not.toContain('>Hoy no se cobra<')
  })

  it('festivo tras el domingo cerrado: el sábado dice «El lunes 10 es festivo», sin «mañana»', () => {
    const html = pintar({ hoy: '2027-05-08', diasSinCobro: [0] })
    expect(html).toContain('>El lunes 10 es festivo<')
    expect(html).toContain('aria-label="El lunes 10 es festivo"')
    expect(html).toContain('>No cobro<')
    expect(html).toContain('>Sí cobro<')
    expect(html).toContain('a nadie se le cuenta atraso por ese día')
    expect(html).not.toContain('Mañana')
    expect(html).not.toContain('por mañana')
  })

  it('fin de año: la víspera del 1 de enero (31 dic) dice «Mañana viernes 1 es festivo»', () => {
    const html = pintar({ hoy: '2026-12-31' })
    expect(html).toContain('>Mañana viernes 1 es festivo<')
    expect(html).toContain('Año Nuevo. ¿Cobras?')
  })

  it('los dos botones miden 44 px y la tarjeta es la ámbar del boceto', () => {
    const html = pintar({ hoy: '2026-12-08' })
    expect(html.match(/height:44px/g)).toHaveLength(2)
    expect(html).toContain('background:var(--cf-gold-tint)')
    expect(html).toContain('border:1px solid var(--cf-gold-border)')
  })

  it('hoy manda sobre mañana: el 2 de abril (Jueves Santo) pregunta por hoy, no por el Viernes Santo', () => {
    const html = pintar({ hoy: '2026-04-02' })
    expect(html).toContain('Hoy es festivo')
    expect(html).toContain('Jueves Santo')
  })

  it('mientras el servidor no ha contestado, no pinta nada', () => {
    expect(pintar({ hoy: '2026-12-08', datos: null })).toBe('')
  })

  it('sin saber los días sin cobro (resumen viejo en caché), no pregunta', () => {
    expect(pintar({ hoy: '2026-12-08', diasSinCobro: undefined })).toBe('')
  })

  it('un día cualquiera, no pinta nada', () => {
    expect(pintar({ hoy: '2026-12-09' })).toBe('')
  })

  it('ya contestado ese día (estado local), se esconde sin esperar al servidor', () => {
    expect(pintar({ hoy: '2026-12-08', contestado: '2026-12-08' })).toBe('')
  })

  it('festivos seguidos: contestado el Jueves Santo, el aviso pasa a la víspera del Viernes Santo', () => {
    // El estado que deja `contestar` al guardar bien: la fecha anotada en `respondidos`.
    const despues = conRespondido(sinNada, '2026-04-02')
    const html = pintar({ hoy: '2026-04-02', datos: despues, contestado: '2026-04-02' })
    expect(html).toContain('>Mañana viernes 3 es festivo<')
    expect(html).toContain('Viernes Santo. ¿Cobras?')
    expect(html).toContain('>No cobro<')
    expect(html).not.toContain('Hoy es festivo')
  })

  it('...y antes de contestar sigue preguntando por el Jueves Santo', () => {
    expect(pintar({ hoy: '2026-04-02' })).toContain('Hoy es festivo')
  })

  it('contestado también el viernes, ya no queda nada que preguntar', () => {
    const despues = conRespondido(conRespondido(sinNada, '2026-04-02'), '2026-04-03')
    expect(pintar({ hoy: '2026-04-02', datos: despues, contestado: '2026-04-03' })).toBe('')
  })

  it('lo contestado ayer no esconde la pregunta de hoy', () => {
    expect(pintar({ hoy: '2026-12-08', contestado: '2026-12-07' })).toContain('Hoy es festivo')
  })

  it('con el festivo marcado o contestado en el servidor, no pregunta', () => {
    expect(pintar({ hoy: '2026-12-08', datos: { marcados: ['2026-12-08'], respondidos: [] } })).toBe('')
    expect(pintar({ hoy: '2026-12-08', datos: { marcados: [], respondidos: ['2026-12-08'] } })).toBe('')
    expect(pintar({ hoy: '2026-12-07', datos: { marcados: ['2026-12-08'], respondidos: [] } })).toBe('')
  })

  it('un festivo en un día que el negocio no cobra (sábado 25 dic 2027), no pregunta', () => {
    expect(pintar({ hoy: '2027-12-25', diasSinCobro: [6] })).toBe('')
    expect(pintar({ hoy: '2027-12-25', diasSinCobro: [0] })).toContain('Hoy es festivo')
  })

  it('fuera de Colombia, no pinta nada', () => {
    expect(pintar({ hoy: '2026-12-08', pais: 'mx' })).toBe('')
  })

  it('si no se pudo guardar, lo dice y deja los dos botones', () => {
    const html = pintar({ hoy: '2026-12-08', error: 'No se pudo guardar. Intenta otra vez.' })
    expect(html).toContain('role="alert"')
    expect(html).toContain('No se pudo guardar. Intenta otra vez.')
    expect(html).toContain('>Hoy no se cobra<')
    expect(html).toContain('>Sí cobro hoy<')
  })

  it('mientras guarda, los botones no se pueden volver a tocar', () => {
    const html = pintar({ hoy: '2026-12-08', guardando: true })
    expect(html.match(/disabled=""/g)).toHaveLength(2)
  })
})

describe('diaDeLaFecha: «martes 8», sin mirar la zona del aparato', () => {
  it('día de la semana en minúscula y número del día', () => {
    expect(diaDeLaFecha('2026-12-08')).toBe('martes 8')
    expect(diaDeLaFecha('2026-04-03')).toBe('viernes 3')
    expect(diaDeLaFecha('2026-11-16')).toBe('lunes 16')
    expect(diaDeLaFecha('2027-12-25')).toBe('sábado 25')
  })

  it('cruza el fin de año y el 29 de febrero sin correrse', () => {
    expect(diaDeLaFecha('2027-01-01')).toBe('viernes 1')
    expect(diaDeLaFecha('2028-02-29')).toBe('martes 29')
  })

  it('una fecha que no existe o no es texto da cadena vacía, no lanza', () => {
    expect(() => diaDeLaFecha('basura')).not.toThrow()
    expect(diaDeLaFecha('basura')).toBe('')
    expect(diaDeLaFecha('2026-02-30')).toBe('')
    expect(diaDeLaFecha(null)).toBe('')
    expect(diaDeLaFecha(undefined)).toBe('')
    expect(diaDeLaFecha(20261208)).toBe('')
  })
})

describe('conRespondido: anotar la fecha que el dueño acaba de contestar', () => {
  const datos = { marcados: ['2026-12-08'], respondidos: ['2026-11-02'] }

  it('añade la fecha a respondidos y no toca marcados ni el original', () => {
    const nuevo = conRespondido(datos, '2026-04-02')
    expect(nuevo.respondidos).toEqual(['2026-11-02', '2026-04-02'])
    expect(nuevo.marcados).toEqual(['2026-12-08'])
    expect(datos.respondidos).toEqual(['2026-11-02'])
  })

  it('no la repite si ya estaba', () => {
    expect(conRespondido(datos, '2026-11-02').respondidos).toEqual(['2026-11-02'])
  })

  it('sin datos (aún no cargaron) deja null, no inventa nada', () => {
    expect(conRespondido(null, '2026-04-02')).toBeNull()
    expect(conRespondido(undefined, '2026-04-02')).toBeNull()
  })

  it('con datos a medias, no lanza', () => {
    expect(conRespondido({}, '2026-04-02')).toEqual({ respondidos: ['2026-04-02'] })
  })

  it('jueves y viernes santos: el siguiente aviso es el de mañana, y luego ninguno', () => {
    const base = { pais: 'co', diasSinCobro: [], hoy: '2026-04-02', marcados: [] }
    const tras1 = conRespondido({ marcados: [], respondidos: [] }, '2026-04-02')
    expect(avisoDeFestivo({ ...base, respondidos: tras1.respondidos }))
      .toEqual({ cuando: 'manana', fecha: '2026-04-03', nombre: 'Viernes Santo' })
    const tras2 = conRespondido(tras1, '2026-04-03')
    expect(avisoDeFestivo({ ...base, respondidos: tras2.respondidos })).toBeNull()
  })
})
