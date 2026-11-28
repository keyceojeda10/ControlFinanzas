// lib/__tests__/cobros-hoy-festivo.test.js
//
// Plan «Festivos: aviso, víspera, calendario y botón a mano», tarea 4: «Cobros de hoy»
// dice si hoy no se cobra y deja marcarlo.
//
//   · Hoy marcado → «Hoy es festivo: no se cobra» (o «Hoy no se cobra» si no es festivo
//     de Colombia), «Las cuotas de hoy pasan al <día>.» y, solo para el dueño, «Deshacer».
//   · Hoy sin marcar → el dueño ve «No cobro hoy»; el cobrador no ve nada.
//   · Quien lee el día de cobro es `proximoDiaDeCobro` (con los días sin cobro y los
//     demás festivos marcados); esto solo lo pinta y manda lo que el dueño toca.
//
// Dos cosas se cuidan aparte: que la pantalla pase de verdad lo que el componente
// necesita (la lista se recarga al cambiar, `diasSinCobro` llega) y que el servidor ya
// deje fuera de «lo de hoy» los días marcados, porque de eso depende que, tras
// marcar, la lista quede vacía y no «mintiendo».

import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import HoyNoSeCobra from '@/components/cf/HoyNoSeCobra'

/* ── Para pintar el componente de verdad, sin navegador ──
   No hay jsdom: se pinta con `renderToStaticMarkup`, se fijan a mano los estados que
   el componente guarda con `useState` (en este ORDEN: festivos, guardando, error) y
   el día de hoy, que sale de `getLocalDateStr`. `useEffect` no corre en el servidor,
   así que el fetch no sale. */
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

const componente = leer('components/cf/HoyNoSeCobra.jsx')
const pagina = leer('app/(dashboard)/cobros-hoy/page.jsx')
const servidor = leer('app/api/cobros-hoy/route.js')

/* Un festivo como lo devuelve `GET /api/festivos`: el ISO de su medianoche UTC. */
const festivo = (dia, id = `f-${dia}`) => ({ id, fecha: `${dia}T00:00:00.000Z`, nombre: 'Festivo' })

/** Pinta el componente con los estados fijados: festivos, guardando, error. */
function pintar({ hoy = '2026-12-08', festivos = null, guardando = false, error = '', pais = 'co', esOwner = true, diasSinCobro = [0] } = {}) {
  previstos.hoy = hoy
  previstos.estados = [festivos, guardando, error]
  try {
    return renderToStaticMarkup(createElement(HoyNoSeCobra, { esOwner, diasSinCobro, pais, onCambio: () => {} }))
  } finally {
    previstos.estados = []
  }
}

describe('HoyNoSeCobra: los textos y las llamadas, tal cual', () => {
  it('con hoy marcado: los dos títulos y el cuerpo', () => {
    expect(componente).toContain('Hoy es festivo: no se cobra')
    expect(componente).toContain('Hoy no se cobra')
    expect(componente).toContain('Las cuotas de hoy pasan al ')
  })

  it('«Deshacer» y «No cobro hoy» son botones, con su pregunta', () => {
    expect(componente).toMatch(/>Deshacer</)
    expect(componente).toMatch(/>No cobro hoy</)
    expect(componente).toContain('¿Hoy no salen a cobrar?')
  })

  it('un fallo al guardar se dice y deja los botones', () => {
    expect(componente).toContain('No se pudo guardar. Intenta otra vez.')
  })

  it('marcar es contestar «no cobro» a la respuesta de hoy (cobra: false)', () => {
    expect(componente).toMatch(/fetch\('\/api\/festivos\/respuesta',\s*\{\s*method: 'POST'/)
    expect(componente).toMatch(/JSON\.stringify\(\{\s*fecha: hoy,\s*cobra: false\s*\}\)/)
  })

  it('deshacer quita el festivo de hoy por su id (DELETE /api/festivos/[id])', () => {
    expect(componente).toMatch(/fetch\(`\/api\/festivos\/\$\{festivoHoy\.id\}`,\s*\{\s*method: 'DELETE'/)
  })

  it('lee los festivos de /api/festivos, sin caché', () => {
    expect(componente).toMatch(/fetch\('\/api\/festivos',\s*\{\s*cache: 'no-store'/)
  })

  it('tras marcar o deshacer avisa a la pantalla para que recargue la lista', () => {
    expect(componente.match(/onCambio\?\.\(\)/g)?.length).toBeGreaterThanOrEqual(2)
  })
})

describe('HoyNoSeCobra: cómo decide', () => {
  it('«hoy» es el día de Bogotá (getLocalDateStr), no la hora del aparato', () => {
    expect(componente).toMatch(/getLocalDateStr\(pais\)/)
    expect(componente).not.toMatch(/new Date\(\)/)
    expect(componente).not.toMatch(/Date\.now\(/)
  })

  it('el día al que pasan las cuotas sale de proximoDiaDeCobro y se dice con diaDeLaFecha', () => {
    expect(componente).toMatch(/proximoDiaDeCobro\(\{\s*desde: hoy,\s*diasSinCobro,\s*festivos: /)
    expect(componente).toMatch(/diaDeLaFecha\(/)
  })

  it('el título de festivo solo para Colombia (festivoColombiaEn + country co)', () => {
    expect(componente).toMatch(/pais === 'co'\s*&&\s*!!festivoColombiaEn\(hoy\)/)
  })

  it('los festivos guardados se leen por su día UTC (marcadosDeFestivos), no por la hora local', () => {
    expect(componente).toMatch(/marcadosDeFestivos\(/)
    expect(componente).not.toMatch(/toLocaleDateString|getDate\(\)|getDay\(\)/)
  })

  it('no inventa otra ruta: marcar y deshacer pasan por las del servidor, no por POST /api/festivos', () => {
    expect(componente).not.toMatch(/fetch\('\/api\/festivos',\s*\{\s*method/)
  })

  it('los hooks van ANTES de cualquier return (si no, pantalla en blanco al aparecer el aviso)', () => {
    const primerReturn = componente.indexOf('return null')
    expect(primerReturn).toBeGreaterThan(0)
    const ultimoHook = Math.max(
      componente.lastIndexOf('useState('),
      componente.lastIndexOf('useEffect('),
      componente.lastIndexOf('useCallback('),
    )
    expect(ultimoHook).toBeGreaterThan(0)
    expect(ultimoHook).toBeLessThan(primerReturn)
  })
})

describe('HoyNoSeCobra: hoy marcado', () => {
  it('festivo de Colombia: título largo, el día al que pasan y «Deshacer» para el dueño', () => {
    // El 8 de dic. 2026 (martes) es la Inmaculada Concepción.
    const html = pintar({ hoy: '2026-12-08', festivos: [festivo('2026-12-08')] })
    expect(html).toContain('Hoy es festivo: no se cobra')
    expect(html).toContain('Las cuotas de hoy pasan al miércoles 9.')
    expect(html).toMatch(/>Deshacer</)
    expect(html).not.toMatch(/No cobro hoy/)
  })

  it('el cobrador ve el aviso pero ningún botón', () => {
    const html = pintar({ hoy: '2026-12-08', festivos: [festivo('2026-12-08')], esOwner: false })
    expect(html).toContain('Hoy es festivo: no se cobra')
    expect(html).toContain('Las cuotas de hoy pasan al miércoles 9.')
    expect(html).not.toMatch(/Deshacer/)
    expect(html).not.toMatch(/<button/)
  })

  it('un día cualquiera marcado a mano: «Hoy no se cobra»', () => {
    // El miércoles 9 no es festivo en Colombia.
    const html = pintar({ hoy: '2026-12-09', festivos: [festivo('2026-12-09')] })
    expect(html).toContain('Hoy no se cobra')
    expect(html).not.toContain('Hoy es festivo')
    expect(html).toContain('Las cuotas de hoy pasan al jueves 10.')
  })

  it('un festivo de Colombia en otro país no se dice «festivo»', () => {
    const html = pintar({ hoy: '2026-12-08', festivos: [festivo('2026-12-08')], pais: 'mx' })
    expect(html).toContain('Hoy no se cobra')
    expect(html).not.toContain('Hoy es festivo')
  })

  it('salta los días sin cobro: sábado marcado con domingo cerrado pasa al lunes', () => {
    const html = pintar({ hoy: '2026-12-12', festivos: [festivo('2026-12-12')], diasSinCobro: [0] })
    expect(html).toContain('Las cuotas de hoy pasan al lunes 14.')
  })

  it('salta también los otros días marcados (festivos seguidos)', () => {
    const html = pintar({
      hoy: '2026-12-08',
      festivos: [festivo('2026-12-08'), festivo('2026-12-09')],
    })
    expect(html).toContain('Las cuotas de hoy pasan al jueves 10.')
  })

  it('un festivo de OTRO día no marca hoy', () => {
    const html = pintar({ hoy: '2026-12-09', festivos: [festivo('2026-12-08')] })
    expect(html).not.toContain('pasan al')
    expect(html).toContain('No cobro hoy')
  })

  it('el día guardado manda, no la hora: la medianoche UTC del 8 sigue siendo el 8', () => {
    // 2026-12-08T00:00Z son las 19:00 del 7 en Bogotá: no puede correr el aviso al 7.
    const html = pintar({ hoy: '2026-12-07', festivos: [festivo('2026-12-08')] })
    expect(html).not.toContain('pasan al')
  })
})

describe('HoyNoSeCobra: un día normal', () => {
  it('el dueño ve la pregunta y el botón «No cobro hoy»', () => {
    const html = pintar({ hoy: '2026-12-09', festivos: [] })
    expect(html).toContain('¿Hoy no salen a cobrar?')
    expect(html).toMatch(/>No cobro hoy</)
    expect(html).not.toMatch(/Deshacer/)
  })

  it('el cobrador no ve nada', () => {
    expect(pintar({ hoy: '2026-12-09', festivos: [], esOwner: false })).toBe('')
  })

  it('un día que el negocio no cobra de todos modos (domingo cerrado) no ofrece el botón', () => {
    // El 13 de dic. 2026 es domingo.
    expect(pintar({ hoy: '2026-12-13', festivos: [], diasSinCobro: [0] })).toBe('')
  })

  it('«No cobro hoy» mide 44 px', () => {
    const html = pintar({ hoy: '2026-12-09', festivos: [] })
    expect(html).toMatch(/<button[^>]*height:44px/)
  })
})

describe('HoyNoSeCobra: nunca rompe Cobros de hoy', () => {
  it('mientras carga (o si el servidor no contestó) no pinta nada', () => {
    expect(pintar({ festivos: null })).toBe('')
    expect(pintar({ festivos: null, esOwner: false })).toBe('')
  })

  it('sin saber qué días no se cobra no se inventa el día al que pasan', () => {
    previstos.hoy = '2026-12-08'
    previstos.estados = [[festivo('2026-12-08')], false, '']
    const html = renderToStaticMarkup(createElement(HoyNoSeCobra, { esOwner: true, pais: 'co', onCambio: () => {} }))
    previstos.estados = []
    expect(html).toBe('')
  })

  it('un festivo mal formado en la lista no lo tumba', () => {
    expect(() => pintar({
      hoy: '2026-12-09',
      festivos: [{ id: 'x', fecha: 'basura' }, null, festivo('2026-12-09')],
    })).not.toThrow()
  })

  it('un fallo al guardar se dice (con el botón aún ahí)', () => {
    const html = pintar({ hoy: '2026-12-09', festivos: [], error: 'No se pudo guardar. Intenta otra vez.' })
    expect(html).toContain('No se pudo guardar. Intenta otra vez.')
    expect(html).toMatch(/role="alert"/)
    expect(html).toMatch(/>No cobro hoy</)
  })

  it('un fallo al deshacer se dice (con el aviso aún ahí)', () => {
    const html = pintar({ hoy: '2026-12-08', festivos: [festivo('2026-12-08')], error: 'No se pudo guardar. Intenta otra vez.' })
    expect(html).toContain('No se pudo guardar. Intenta otra vez.')
    expect(html).toContain('Hoy es festivo: no se cobra')
  })

  it('mientras guarda, los botones quedan desactivados', () => {
    expect(pintar({ hoy: '2026-12-09', festivos: [], guardando: true })).toMatch(/<button[^>]*disabled/)
    expect(pintar({ hoy: '2026-12-08', festivos: [festivo('2026-12-08')], guardando: true })).toMatch(/<button[^>]*disabled/)
  })
})

describe('Cobros de hoy: lo que la pantalla le pasa', () => {
  it('monta HoyNoSeCobra con el rol, el país, los días sin cobro y la recarga de la lista', () => {
    expect(pagina).toMatch(/import HoyNoSeCobra from '@\/components\/cf\/HoyNoSeCobra'/)
    expect(pagina).toMatch(/<HoyNoSeCobra\b/)
    const uso = pagina.slice(pagina.indexOf('<HoyNoSeCobra'), pagina.indexOf('/>', pagina.indexOf('<HoyNoSeCobra')))
    expect(uso).toMatch(/esOwner=\{esOwner\}/)
    // El país sale de `country` de useAuth. Era `user?.country`, pero useAuth NO devuelve
    // `user`: llegaba undefined, el componente caía en 'co' y un negocio de Panamá veía
    // «Hoy es festivo: no se cobra» el 8 de diciembre (visto en el espejo, T6).
    expect(uso).toMatch(/pais=\{country\}/)
    expect(pagina).toMatch(/const \{[^}]*\bcountry\b[^}]*\} = useAuth\(\)/)
    expect(uso).toMatch(/diasSinCobro=\{data\?\.diasSinCobro\}/)
    expect(uso).toMatch(/onCambio=\{fetchCobros\}/)
  })

  it('va arriba de la lista de cobros', () => {
    expect(pagina.indexOf('<HoyNoSeCobra')).toBeGreaterThan(0)
    expect(pagina.indexOf('<HoyNoSeCobra')).toBeLessThan(pagina.indexOf('<CobrarHoy'))
  })
})

describe('/api/cobros-hoy: el servidor ya deja fuera los días marcados', () => {
  it('lee los festivos de la organización', () => {
    expect(servidor).toMatch(/prisma\.festivo\.findMany\(\{\s*where: \{ organizationId \}/)
  })

  it('«hoy no se cobra» y «no toca hoy» cuentan los festivos marcados', () => {
    expect(servidor).toMatch(/_hoySinCobro = esHoySinCobro\(diasExcluidos\) \|\| esHoyFestivo\(festivos\)/)
    expect(servidor).toMatch(/pendienteEste = !_hoySinCobro && tieneCobroPendienteHoy\(p, diasExcluidosPrestamo, festivos\)/)
  })

  it('devuelve los días sin cobro del negocio (parseados) para que la pantalla diga a qué día pasan', () => {
    expect(servidor).toMatch(/parsearDiasSinCobro/)
    expect(servidor).toMatch(/diasSinCobro: parsearDiasSinCobro\(org\?\.diasSinCobro\) \?\? \[\]/)
  })
})
