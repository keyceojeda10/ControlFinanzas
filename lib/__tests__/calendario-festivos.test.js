// lib/__tests__/calendario-festivos.test.js
//
// Plan «Festivos: aviso, víspera, calendario y botón a mano», tarea 5: el Calendario
// marca los festivos y deja decidir desde ahí.
//
//   · GET /api/calendario: cada día de festivo lleva
//       festivo: { nombre, marcado, deColombia, respuesta }
//     `deColombia` solo si el negocio es de Colombia y el día está en la lista;
//     `marcado` si hay una fila `Festivo` (se compara por su día UTC guardado);
//     `respuesta` es lo que el dueño contestó (o null; si esa tabla falla, null y el
//     calendario sigue: es lo que decide qué ve la gente, no puede dar 500).
//   · La celda dice «festivo» bajo el número y el mes dice «N festivos».
//   · El detalle deja al DUEÑO decidir («No cobro este día» / «Sí cobro» / «Quitar día
//     sin cobro»); el cobrador ve la información y ningún botón.
//
// ⚠ Lo que está en juego es plata ajena: «No cobro este día» crea un `Festivo` y todas
// las cuotas de ese día pasan al siguiente. Por eso se prueba qué manda CADA botón
// (cobra: false o true), no solo que existan.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

/* ══ El servidor, con la sesión y la base simuladas ═════════════════════════════ */
const m = vi.hoisted(() => ({
  session: null,
  plan: 'basic',
  festivos: [],
  respuestas: [],
  respuestasFallan: false,
  dias: {},
  armarCalendario: vi.fn(),
  festivoFindMany: vi.fn(),
  respuestaFindMany: vi.fn(),
}))

vi.mock('next-auth', () => ({ getServerSession: async () => m.session }))
vi.mock('@/lib/auth', () => ({ authOptions: {} }))
vi.mock('@/lib/dinero/pagos-del-calculo', () => ({ pagosDelCalculoPorPrestamo: async () => new Map() }))
vi.mock('@/lib/calendario-cobros', async (importar) => ({
  ...(await importar()),
  armarCalendario: (...args) => m.armarCalendario(...args),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    organization: { findUnique: async () => ({ plan: m.plan, diasSinCobro: [0] }) },
    festivo: {
      findMany: (arg) => {
        m.festivoFindMany(arg)
        return Promise.resolve(m.festivos.filter((f) => f.organizationId === arg.where.organizationId).map(({ fecha, nombre }) => ({ fecha, nombre })))
      },
    },
    festivoRespuesta: {
      findMany: (arg) => {
        m.respuestaFindMany(arg)
        if (m.respuestasFallan) return Promise.reject(new Error('Table FestivoRespuesta doesn\'t exist'))
        const { gte, lte } = arg.where.fecha ?? {}
        return Promise.resolve(m.respuestas
          .filter((r) => r.organizationId === arg.where.organizationId)
          .filter((r) => (!gte || r.fecha >= gte) && (!lte || r.fecha <= lte))
          .map(({ fecha, cobra }) => ({ fecha, cobra })))
      },
    },
    ruta: { findMany: async () => [] },
    cliente: { findMany: async () => [] },
    pago: { groupBy: async () => [], findMany: async () => [] },
  },
}))

/* ══ El navegador: sin jsdom, el componente se pinta con `renderToStaticMarkup` ═══
   Los estados que el componente guarda con `useState` se fijan a mano, EN ESTE ORDEN:
   mes, rutaId, datos, fallo, cargando, elegido, lista, falloLista, guardando,
   falloDecision. Los hooks que no son de estado se vuelven puros para poder también
   llamar al componente como función y tocar sus botones (ver `botones`). */
const previstos = vi.hoisted(() => ({ estados: [], cambios: [], n: 0, onCerrar: null }))
vi.mock('react', async (importar) => {
  const real = await importar()
  return {
    ...real,
    useEffect: () => {},
    useCallback: (f) => f,
    useMemo: (f) => f(),
    // Una ref por pintada: las funciones de ESA pintada la comparten, como en React.
    useRef: (inicial) => ({ current: inicial }),
    useState: (inicial) => {
      const i = previstos.n++
      return [
        previstos.estados.length ? previstos.estados.shift() : inicial,
        (valor) => { previstos.cambios.push([i, valor]) },
      ]
    },
  }
})
/* La hoja de verdad usa refs, medios de pantalla y animaciones: aquí solo importa lo
   que lleva dentro cuando está abierta. */
vi.mock('@/components/cf/HojaInferior', async () => {
  const { createElement: h } = await import('react')
  return {
    default: ({ abierta, titulo, subtitulo, children, onCerrar }) => {
      previstos.onCerrar = onCerrar // para cerrar la hoja desde una prueba
      return abierta ? h('div', { 'data-hoja': '' }, titulo, subtitulo, children) : null
    },
  }
})

import { GET } from '@/app/api/calendario/route'
import CalendarioCobros from '@/components/pantallas/CalendarioCobros'

/* Los comentarios de este repo citan el código y los textos que describen: una
   prueba que busque texto plano se acusa a sí misma. */
const sinNotas = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const leer = (ruta) => sinNotas(readFileSync(join(process.cwd(), ruta), 'utf8'))

/* ══════════════════════════════ EL SERVIDOR ═══════════════════════════════════ */

const sesion = (extra = {}) => ({
  user: { id: 'u1', organizationId: 'org1', rol: 'owner', rutaIds: [], country: 'co', plan: 'basic', ...extra },
})
const dia = (iso) => new Date(`${iso}T00:00:00.000Z`) // cómo se guarda un Festivo: medianoche UTC
const marca = (iso, nombre = 'Día sin cobro', organizationId = 'org1') => ({ organizationId, fecha: dia(iso), nombre })
const respuesta = (iso, cobra, organizationId = 'org1') => ({ organizationId, fecha: dia(iso), cobra })
const cobros = (n, total = 100000) => ({ n, total, cobrado: 0, sinPagar: 0, nCobrado: 0, nSinPagar: 0, nombres: ['Ana'] })

async function pedir(mes = '2026-12') {
  const res = await GET(new Request(`http://localhost/api/calendario?mes=${mes}`))
  return { status: res.status, body: await res.json() }
}

describe('GET /api/calendario: el festivo de cada día', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-28T15:00:00Z')) // sábado 28 nov, Bogotá
    m.session = sesion()
    m.plan = 'basic'
    m.festivos = []
    m.respuestas = []
    m.respuestasFallan = false
    m.dias = {}
    m.armarCalendario.mockReset()
    m.armarCalendario.mockImplementation(() => structuredClone(m.dias))
    m.festivoFindMany.mockClear()
    m.respuestaFindMany.mockClear()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('el 8 dic 2026 de un negocio de Colombia es «Inmaculada Concepción», de Colombia y sin marcar', async () => {
    const { status, body } = await pedir()
    expect(status).toBe(200)
    expect(body.dias['2026-12-08'].festivo).toEqual({
      nombre: 'Inmaculada Concepción', marcado: false, deColombia: true, respuesta: null,
    })
    expect(body.dias['2026-12-25'].festivo).toMatchObject({ nombre: 'Navidad', deColombia: true, marcado: false })
  })

  it('un festivo sin un solo cobro igual sale (con ceros): sin él no habría celda que tocar', async () => {
    const { body } = await pedir()
    expect(body.dias['2026-12-08']).toMatchObject({ n: 0, total: 0, cobrado: 0, sinPagar: 0, nCobrado: 0, nSinPagar: 0, nombres: [] })
  })

  it('al día que ya tenía cobros le añade el festivo sin tocar sus cifras', async () => {
    m.dias = { '2026-12-08': cobros(2, 150000), '2026-12-10': cobros(3, 90000) }
    const { body } = await pedir()
    expect(body.dias['2026-12-08']).toMatchObject({ n: 2, total: 150000, nombres: ['Ana'] })
    expect(body.dias['2026-12-08'].festivo.nombre).toBe('Inmaculada Concepción')
  })

  it('un día normal lleva festivo: null, y un día sin cobros ni festivo no aparece', async () => {
    m.dias = { '2026-12-10': cobros(3, 90000) }
    const { body } = await pedir()
    expect(body.dias['2026-12-10']).toMatchObject({ n: 3, festivo: null })
    expect(body.dias['2026-12-11']).toBeUndefined()
  })

  it('un día marcado a mano (no es festivo de Colombia): marcado, no deColombia, «Día sin cobro»', async () => {
    m.festivos = [marca('2026-12-15')]
    const { body } = await pedir()
    expect(body.dias['2026-12-15'].festivo).toEqual({
      nombre: 'Día sin cobro', marcado: true, deColombia: false, respuesta: null,
    })
  })

  it('un festivo de Colombia que además está marcado: marcado y deColombia, con el nombre guardado', async () => {
    m.festivos = [marca('2026-12-08', 'Mi festivo')]
    const { body } = await pedir()
    expect(body.dias['2026-12-08'].festivo).toEqual({
      nombre: 'Mi festivo', marcado: true, deColombia: true, respuesta: null,
    })
  })

  it('el día guardado manda: la medianoche UTC del 8 es el 8 (no el 7 de las 19:00 de Bogotá)', async () => {
    m.festivos = [marca('2026-12-15')]
    const { body } = await pedir()
    expect(body.dias['2026-12-15'].festivo.marcado).toBe(true)
    expect(body.dias['2026-12-14']).toBeUndefined()
    expect(body.dias['2026-12-16']).toBeUndefined()
  })

  it('fuera de Colombia (país pa) solo salen los días marcados: ni el 8 dic ni la lista de Colombia', async () => {
    m.session = sesion({ country: 'pa' })
    m.festivos = [marca('2026-12-15')]
    const { status, body } = await pedir()
    expect(status).toBe(200)
    expect(body.dias['2026-12-08']).toBeUndefined()
    expect(body.dias['2026-12-25']).toBeUndefined()
    expect(body.dias['2026-12-15'].festivo).toEqual({ nombre: 'Día sin cobro', marcado: true, deColombia: false, respuesta: null })
  })

  it('fuera de Colombia, un día con cobros y sin marca lleva festivo: null', async () => {
    m.session = sesion({ country: 'pa' })
    m.dias = { '2026-12-08': cobros(2) }
    const { body } = await pedir()
    expect(body.dias['2026-12-08']).toMatchObject({ n: 2, festivo: null })
  })

  it('sin país en la sesión se toma Colombia (como el resto de la API)', async () => {
    m.session = sesion({ country: undefined })
    const { body } = await pedir()
    expect(body.dias['2026-12-08'].festivo.deColombia).toBe(true)
  })

  it('`respuesta` es lo que contestó el dueño: sí cobro (true), no cobro (false) o nada (null)', async () => {
    m.respuestas = [respuesta('2026-12-08', true), respuesta('2026-12-25', false)]
    m.festivos = [marca('2026-12-25')]
    const { body } = await pedir()
    expect(body.dias['2026-12-08'].festivo.respuesta).toBe(true)
    expect(body.dias['2026-12-25'].festivo.respuesta).toBe(false)
    m.respuestas = []
    expect((await pedir()).body.dias['2026-12-08'].festivo.respuesta).toBeNull()
  })

  it('⚠ si la tabla de respuestas falla el calendario NO da 500: respuesta null y los festivos siguen', async () => {
    m.respuestasFallan = true
    m.festivos = [marca('2026-12-15')]
    m.dias = { '2026-12-10': cobros(1) }
    const { status, body } = await pedir()
    expect(status).toBe(200)
    expect(body.dias['2026-12-08'].festivo).toEqual({ nombre: 'Inmaculada Concepción', marcado: false, deColombia: true, respuesta: null })
    expect(body.dias['2026-12-15'].festivo.marcado).toBe(true)
    expect(body.dias['2026-12-10'].n).toBe(1)
    expect(console.error).toHaveBeenCalled()
  })

  it('el cobrador recibe la misma información (la pantalla le esconde los botones, no el dato)', async () => {
    m.session = sesion({ rol: 'cobrador', rutaIds: ['r1'] })
    m.festivos = [marca('2026-12-15')]
    const { status, body } = await pedir()
    expect(status).toBe(200)
    expect(body.dias['2026-12-08'].festivo.nombre).toBe('Inmaculada Concepción')
    expect(body.dias['2026-12-15'].festivo.marcado).toBe(true)
  })

  it('multi-negocio: festivos y respuestas de OTRO negocio no se cuelan', async () => {
    m.festivos = [marca('2026-12-15', 'Ajeno', 'org2')]
    m.respuestas = [respuesta('2026-12-08', true, 'org2')]
    const { body } = await pedir()
    expect(body.dias['2026-12-15']).toBeUndefined()
    expect(body.dias['2026-12-08'].festivo.respuesta).toBeNull()
    expect(m.festivoFindMany.mock.calls[0][0].where).toEqual({ organizationId: 'org1' })
    expect(m.respuestaFindMany.mock.calls[0][0].where.organizationId).toBe('org1')
  })

  it('solo los festivos del mes pedido (noviembre trae el 2 y el 16, no el 8 dic)', async () => {
    const { body } = await pedir('2026-11')
    const conFestivo = Object.entries(body.dias).filter(([, d]) => d.festivo).map(([iso]) => iso)
    expect(conFestivo).toEqual(['2026-11-02', '2026-11-16'])
  })

  it('las respuestas se piden solo del mes (rango por día guardado) y con sus campos por nombre', async () => {
    await pedir('2026-12')
    const arg = m.respuestaFindMany.mock.calls[0][0]
    expect(arg.select).toEqual({ fecha: true, cobra: true })
    expect(arg.where.fecha.gte).toEqual(dia('2026-12-01'))
    expect(arg.where.fecha.lte).toEqual(dia('2026-12-31'))
  })

  it('sin el plan que ve lo pasado, los días anteriores a hoy no se marcan (el día queda bloqueado)', async () => {
    m.plan = 'starter'
    m.session = sesion({ plan: 'starter' })
    const { body } = await pedir('2026-11')
    expect(body.conPasado).toBe(false)
    expect(body.dias['2026-11-02']).toBeUndefined()
    expect(body.dias['2026-11-16']).toBeUndefined()
  })

  it('no cambia cómo cuenta el calendario: armarCalendario sigue recibiendo los festivos del negocio', async () => {
    m.festivos = [marca('2026-12-15')]
    await pedir()
    const args = m.armarCalendario.mock.calls[0][0]
    expect(args.festivos).toHaveLength(1)
    expect(new Date(args.festivos[0].fecha).toISOString()).toBe('2026-12-15T00:00:00.000Z')
  })

  it('sin sesión, 401', async () => {
    m.session = null
    expect((await pedir()).status).toBe(401)
  })
})

describe('GET /api/calendario: lo que lee de la base', () => {
  const ruta = leer('app/api/calendario/route.js')

  it('los festivos piden el nombre (sin él un día marcado no podría decir cuál es)', () => {
    expect(ruta).toMatch(/prisma\.festivo\.findMany\(\{\s*where: \{ organizationId \},\s*select: \{ fecha: true, nombre: true \}/)
  })

  it('las respuestas van en su propio try/catch, filtradas por negocio y con `fecha` y `cobra` por nombre', () => {
    expect(ruta).toMatch(/try \{[\s\S]*?prisma\.festivoRespuesta\.findMany\([\s\S]*?\} catch/)
    expect(ruta).toMatch(/select: \{ fecha: true, cobra: true \}/)
    expect(ruta).toMatch(/where: \{ organizationId, fecha: \{ gte:/)
  })

  it('el día de un festivo guardado sale de su día UTC (diaIsoDeFestivo), nunca de la hora local', () => {
    expect(ruta).toMatch(/diaIsoDeFestivo\(/)
    expect(ruta).not.toMatch(/toLocaleDateString|getDate\(\)|getDay\(\)/)
  })

  it('el festivo de Colombia solo cuenta si el negocio es de Colombia', () => {
    expect(ruta).toMatch(/pais === 'co'\s*\?\s*festivoColombiaEn\(/)
  })
})

/* ══════════════════════════════ LA PANTALLA ═══════════════════════════════════ */

const DIA_FESTIVO = { n: 2, total: 150000, cobrado: 0, sinPagar: 0, nCobrado: 0, nSinPagar: 0, nombres: ['Ana', 'Beto'] }
const SIN_COBROS = { n: 0, total: 0, cobrado: 0, sinPagar: 0, nCobrado: 0, nSinPagar: 0, nombres: [] }

const festivoCo = (extra = {}) => ({ nombre: 'Inmaculada Concepción', marcado: false, deColombia: true, respuesta: null, ...extra })
const datosDe = (dias, extra = {}) => ({
  mes: '2026-12', hoy: '2026-11-28', desde: '2026-12-01', hasta: '2026-12-31',
  conPasado: true, tope: '2027-02', rutas: [], dias, ...extra,
})
const DIAS = {
  '2026-12-08': { ...DIA_FESTIVO, festivo: festivoCo() },
  '2026-12-10': { ...DIA_FESTIVO, n: 3, nombres: ['Ana'], festivo: null },
  '2026-12-15': { ...SIN_COBROS, festivo: { nombre: 'Día sin cobro', marcado: true, deColombia: false, respuesta: false } },
  '2026-12-25': { ...SIN_COBROS, festivo: { nombre: 'Navidad', marcado: true, deColombia: true, respuesta: false } },
}

const formatMoney = (v) => `$${Math.round(Number(v) || 0)}`

/** Los estados que el componente guarda, en su orden (ver el aviso de arriba). */
const estadosDe = ({ datos = datosDe(DIAS), rutaId = '', elegido = null, lista = null, guardando = false, falloDecision = false } = {}) => (
  ['2026-12', rutaId, datos, false, false, elegido, lista, false, guardando, falloDecision]
)
const propsDe = (extra = {}) => ({ formatMoney, esCobrador: false, esOwner: true, onIrCliente: () => {}, onVerPlanes: () => {}, ...extra })

function pintar(estados, props = {}) {
  previstos.estados = estados
  previstos.n = 0
  try {
    return renderToStaticMarkup(createElement(CalendarioCobros, propsDe(props)))
  } finally {
    previstos.estados = []
  }
}

/** Los botones de lo que pinta el componente (se baja por los componentes de función). */
function botones(nodo, acc = []) {
  if (nodo == null || typeof nodo === 'boolean' || typeof nodo === 'string' || typeof nodo === 'number') return acc
  if (Array.isArray(nodo)) { nodo.forEach((n) => botones(n, acc)); return acc }
  const { type, props } = nodo
  if (typeof type === 'function') return botones(type(props ?? {}), acc)
  if (type === 'button') acc.push(nodo)
  botones(props?.children, acc)
  return acc
}
const textoDe = (el) => [el.props.children].flat(Infinity).filter((x) => typeof x === 'string').join('')
function botonesDe(estados, props = {}) {
  previstos.estados = estados
  previstos.n = 0
  try {
    return botones(CalendarioCobros(propsDe(props)))
  } finally {
    previstos.estados = []
  }
}
const botonCon = (lista, texto) => lista.find((b) => textoDe(b) === texto)
const FALLO_DECISION = 9 // el lugar de `falloDecision` entre los estados
const ELEGIDO = 5 // el de `elegido`
const LISTA = 6 // el de `lista`
const avisosDeFallo = () => previstos.cambios.filter(([i]) => i === FALLO_DECISION).map(([, v]) => v)

describe('La cuadrícula: la celda y el encabezado del mes', () => {
  it('cada festivo (de Colombia o marcado) dice «festivo» bajo su número; el día normal no', () => {
    const html = pintar(estadosDe())
    expect(html.match(/>festivo<\/span>/g)).toHaveLength(3)
    const celda10 = html.match(/<button[^>]*aria-label="[^"]*10 de diciembre[^"]*"[\s\S]*?<\/button>/)[0]
    expect(celda10).not.toContain('>festivo<')
  })

  it('la celda del festivo lleva el fondo y el borde ámbar (tokens), y la palabra en su tinta', () => {
    const html = pintar(estadosDe())
    const celda8 = html.match(/<button[^>]*aria-label="[^"]*8 de diciembre[^"]*"[\s\S]*?<\/button>/)[0]
    expect(celda8).toContain('var(--cf-gold-tint)')
    expect(celda8).toContain('var(--cf-gold-border)')
    expect(celda8).toContain('var(--cf-gold-text)')
    expect(celda8).not.toMatch(/#[0-9a-fA-F]{3,6}\b/)
  })

  it('un festivo sin un solo cobro se puede tocar (si no, no habría dónde decidir); un día vacío normal no', () => {
    const html = pintar(estadosDe({ datos: datosDe({ '2026-12-25': DIAS['2026-12-25'] }) }))
    const celda25 = html.match(/<button[^>]*aria-label="[^"]*25 de diciembre[^"]*"[^>]*>/)[0]
    const celda11 = html.match(/<button[^>]*aria-label="[^"]*11 de diciembre[^"]*"[^>]*>/)[0]
    expect(celda25).not.toMatch(/\bdisabled\b/)
    expect(celda11).toMatch(/\bdisabled\b/)
  })

  it('el aria-label de la celda nombra el festivo (y dice si no se cobra)', () => {
    const html = pintar(estadosDe())
    expect(html).toMatch(/aria-label="[^"]*8 de diciembre[^"]*festivo Inmaculada Concepción/)
    expect(html).toMatch(/aria-label="[^"]*25 de diciembre[^"]*festivo Navidad[^"]*no se cobra/)
  })

  it('el encabezado del mes cuenta los festivos: «3 festivos»', () => {
    expect(pintar(estadosDe())).toContain('>3 festivos<')
  })

  it('con uno solo es «1 festivo», y con cero la etiqueta no se pinta', () => {
    const uno = pintar(estadosDe({ datos: datosDe({ '2026-12-08': DIAS['2026-12-08'] }) }))
    expect(uno).toContain('>1 festivo<')
    const ninguno = pintar(estadosDe({ datos: datosDe({ '2026-12-10': DIAS['2026-12-10'] }) }))
    expect(ninguno).not.toMatch(/\d+ festivos?</)
  })

  it('un día bloqueado (antes de «desde») no se cuenta ni se marca', () => {
    const dias = { '2026-12-08': DIAS['2026-12-08'], '2026-12-25': DIAS['2026-12-25'] }
    const html = pintar(estadosDe({ datos: datosDe(dias, { desde: '2026-12-10', conPasado: false }) }))
    expect(html.match(/>festivo<\/span>/g)).toHaveLength(1)
    expect(html).toContain('>1 festivo<')
  })
})

describe('El detalle del día: quién decide qué', () => {
  const hoja = (html) => html.slice(html.indexOf('data-hoja'))

  it('festivo de Colombia sin marcar, dueño: «No cobro este día» y «Sí cobro»', () => {
    const html = hoja(pintar(estadosDe({ elegido: '2026-12-08', lista: [] })))
    expect(html).toContain('>No cobro este día<')
    expect(html).toContain('>Sí cobro<')
    expect(html).not.toContain('>Quitar día sin cobro<')
    expect(html).toContain('Inmaculada Concepción')
    expect(html).toContain('Festivo en Colombia')
  })

  it('día marcado (de Colombia o a mano), dueño: «Quitar día sin cobro» y nada más', () => {
    for (const iso of ['2026-12-25', '2026-12-15']) {
      const html = hoja(pintar(estadosDe({ elegido: iso, lista: [] })))
      expect(html).toContain('>Quitar día sin cobro<')
      expect(html).not.toContain('>No cobro este día<')
      expect(html).not.toContain('>Sí cobro<')
    }
  })

  it('día normal, dueño: «No cobro este día» y nada más', () => {
    const html = hoja(pintar(estadosDe({ elegido: '2026-12-10', lista: [] })))
    expect(html).toContain('>No cobro este día<')
    expect(html).not.toContain('>Sí cobro<')
    expect(html).not.toContain('>Quitar día sin cobro<')
  })

  it('el cobrador ve la información del festivo y NINGÚN botón de decisión', () => {
    for (const iso of ['2026-12-08', '2026-12-25', '2026-12-15', '2026-12-10']) {
      const html = hoja(pintar(estadosDe({ elegido: iso, lista: [] }), { esOwner: false, esCobrador: true }))
      expect(html).not.toContain('>No cobro este día<')
      expect(html).not.toContain('>Sí cobro<')
      expect(html).not.toContain('>Quitar día sin cobro<')
    }
    const informado = hoja(pintar(estadosDe({ elegido: '2026-12-08', lista: [] }), { esOwner: false, esCobrador: true }))
    expect(informado).toContain('Inmaculada Concepción')
    expect(informado).toContain('Festivo en Colombia')
  })

  it('sin decir `esOwner` no hay botones (lo seguro es no ofrecer)', () => {
    const html = hoja(pintar(estadosDe({ elegido: '2026-12-08', lista: [] }), { esOwner: undefined }))
    expect(html).not.toContain('>No cobro este día<')
  })

  it('un día marcado dice que no se cobra', () => {
    const marcado = hoja(pintar(estadosDe({ elegido: '2026-12-25', lista: [] })))
    expect(marcado).toContain('Festivo en Colombia · no se cobra')
    const aMano = hoja(pintar(estadosDe({ elegido: '2026-12-15', lista: [] })))
    expect(aMano).toContain('No se cobra ese día')
  })

  it('festivo de Colombia ya contestado «sí cobro»: dice «Se cobra este día» y deja SOLO «No cobro este día»', () => {
    const dias = { '2026-12-08': { ...DIA_FESTIVO, festivo: festivoCo({ respuesta: true }) } }
    const html = hoja(pintar(estadosDe({ datos: datosDe(dias), elegido: '2026-12-08', lista: [] })))
    expect(html).toContain('>Se cobra este día<')
    expect(html).toContain('>No cobro este día<')
    expect(html).not.toContain('>Sí cobro<')
    expect(html).not.toContain('>Quitar día sin cobro<')
  })

  it('sin contestar no dice «Se cobra este día» y sigue con los dos botones; marcado tampoco lo dice', () => {
    const sinContestar = hoja(pintar(estadosDe({ elegido: '2026-12-08', lista: [] })))
    expect(sinContestar).not.toContain('Se cobra este día')
    expect(sinContestar).toContain('>Sí cobro<')
    const dias = { '2026-12-08': { ...DIA_FESTIVO, festivo: festivoCo({ marcado: true, respuesta: true }) } }
    const marcado = hoja(pintar(estadosDe({ datos: datosDe(dias), elegido: '2026-12-08', lista: [] })))
    expect(marcado).not.toContain('Se cobra este día')
    expect(marcado).toContain('>Quitar día sin cobro<')
  })

  it('el cobrador también lee «Se cobra este día», sin ningún botón', () => {
    const dias = { '2026-12-08': { ...DIA_FESTIVO, festivo: festivoCo({ respuesta: true }) } }
    const html = hoja(pintar(estadosDe({ datos: datosDe(dias), elegido: '2026-12-08', lista: [] }), { esOwner: false, esCobrador: true }))
    expect(html).toContain('>Se cobra este día<')
    expect(html).not.toContain('>No cobro este día<')
    expect(html).not.toContain('>Sí cobro<')
  })

  it('un día sin cobros lo dice (el cero es un dato) en vez de dejar la hoja vacía', () => {
    const html = hoja(pintar(estadosDe({ elegido: '2026-12-25', lista: [] })))
    expect(html).toContain('Sin cobros ese día')
  })

  it('el error al guardar se dice dentro de la hoja, con el mensaje de siempre', () => {
    const con = hoja(pintar(estadosDe({ elegido: '2026-12-08', lista: [], falloDecision: true })))
    expect(con).toMatch(/role="alert"[^>]*>No se pudo guardar\. Intenta otra vez\.</)
    const sin = hoja(pintar(estadosDe({ elegido: '2026-12-08', lista: [] })))
    expect(sin).not.toContain('No se pudo guardar')
  })

  it('mientras guarda, los botones quedan apagados (un doble toque no manda dos cosas)', () => {
    const html = hoja(pintar(estadosDe({ elegido: '2026-12-08', lista: [], guardando: true })))
    const btn = html.match(/<button[^>]*>No cobro este día<\/button>/)[0]
    expect(btn).toMatch(/\bdisabled\b/)
  })

  it('los botones miden 44 px y no llevan emojis', () => {
    const html = hoja(pintar(estadosDe({ elegido: '2026-12-08', lista: [] })))
    expect(html.match(/<button[^>]*height:44px[^>]*>(No cobro este día|Sí cobro)</g)).toHaveLength(2)
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u)
  })
})

describe('Los días pasados solo informan (decisión del 28 nov)', () => {
  /* hoy = 10 dic: el 8 ya pasó, el 10 es hoy, el 15 y el 25 vienen. */
  const datos = datosDe(DIAS, { hoy: '2026-12-10' })
  const hoja = (html) => html.slice(html.indexOf('data-hoja'))
  const TEXTOS = ['>No cobro este día<', '>Sí cobro<', '>Quitar día sin cobro<']

  it('un festivo de Colombia pasado: se ve qué fue, y ningún botón (ni para el dueño)', () => {
    const html = hoja(pintar(estadosDe({ datos, elegido: '2026-12-08', lista: [] })))
    expect(html).toContain('Inmaculada Concepción')
    expect(html).toContain('Festivo en Colombia')
    for (const t of TEXTOS) expect(html).not.toContain(t)
  })

  it('un día marcado ya pasado: dice que no se cobra y no se puede quitar', () => {
    const dias = { '2026-12-08': { ...SIN_COBROS, festivo: { nombre: 'Día sin cobro', marcado: true, deColombia: false, respuesta: false } } }
    const html = hoja(pintar(estadosDe({ datos: datosDe(dias, { hoy: '2026-12-10' }), elegido: '2026-12-08', lista: [] })))
    expect(html).toContain('No se cobra ese día')
    for (const t of TEXTOS) expect(html).not.toContain(t)
  })

  it('un día normal ya pasado: sin tarjeta ni botón', () => {
    const dias = { '2026-12-08': { ...DIA_FESTIVO, festivo: null } }
    const html = hoja(pintar(estadosDe({ datos: datosDe(dias, { hoy: '2026-12-10' }), elegido: '2026-12-08', lista: [] })))
    for (const t of TEXTOS) expect(html).not.toContain(t)
    expect(html).not.toContain('¿Ese día no se cobra?')
  })

  it('«Se cobra este día» se lee también en un día pasado', () => {
    const dias = { '2026-12-08': { ...DIA_FESTIVO, festivo: festivoCo({ respuesta: true }) } }
    const html = hoja(pintar(estadosDe({ datos: datosDe(dias, { hoy: '2026-12-10' }), elegido: '2026-12-08', lista: [] })))
    expect(html).toContain('>Se cobra este día<')
    for (const t of TEXTOS) expect(html).not.toContain(t)
  })

  it('hoy mismo todavía se puede decidir (el pasado es lo anterior a hoy)', () => {
    const html = hoja(pintar(estadosDe({ datos, elegido: '2026-12-10', lista: [] })))
    expect(html).toContain('>No cobro este día<')
  })

  it('lo que viene se decide como siempre', () => {
    const futuro = hoja(pintar(estadosDe({ datos, elegido: '2026-12-15', lista: [] })))
    expect(futuro).toContain('>Quitar día sin cobro<')
    const festivo = hoja(pintar(estadosDe({ datos: datosDe({ '2026-12-25': { ...DIA_FESTIVO, festivo: festivoCo({ nombre: 'Navidad' }) } }, { hoy: '2026-12-10' }), elegido: '2026-12-25', lista: [] })))
    expect(festivo).toContain('>No cobro este día<')
    expect(festivo).toContain('>Sí cobro<')
  })

  it('la celda del festivo pasado sigue marcada y se puede abrir para leerlo', () => {
    const html = pintar(estadosDe({ datos }))
    const celda8 = html.match(/<button[^>]*aria-label="[^"]*8 de diciembre[^"]*"[^>]*>/)[0]
    expect(celda8).not.toMatch(/\bdisabled\b/)
    expect(html.match(/>festivo<\/span>/g)).toHaveLength(3)
  })

  it('la pantalla compara con `datos.hoy` (el día del negocio), no con la hora del aparato', () => {
    const componente = leer('components/pantallas/CalendarioCobros.jsx')
    expect(componente).toMatch(/pasado=\{elegido < datos\.hoy\}/)
    expect(componente).toMatch(/const puedeDecidir = esOwner && !pasado/)
    expect(componente).toMatch(/iso < datos\.hoy\)\) return/)
  })
})

describe('Los botones mandan lo que dicen', () => {
  let fetchSimulado
  beforeEach(() => {
    previstos.cambios = []
    fetchSimulado = vi.fn(async () => ({ ok: true, json: async () => ({ success: true, dias: {}, mes: '2026-12' }) }))
    vi.stubGlobal('fetch', fetchSimulado)
  })
  afterEach(() => { vi.unstubAllGlobals() })

  const respuestaEnviada = () => {
    const [url, init] = fetchSimulado.mock.calls[0]
    return { url, metodo: init.method, cuerpo: JSON.parse(init.body) }
  }

  it('«No cobro este día» manda cobra: false con la fecha del día abierto', async () => {
    const lista = botonesDe(estadosDe({ elegido: '2026-12-08', lista: [] }))
    await botonCon(lista, 'No cobro este día').props.onClick()
    expect(respuestaEnviada()).toEqual({ url: '/api/festivos/respuesta', metodo: 'POST', cuerpo: { fecha: '2026-12-08', cobra: false } })
  })

  it('«Sí cobro» manda cobra: true', async () => {
    const lista = botonesDe(estadosDe({ elegido: '2026-12-08', lista: [] }))
    await botonCon(lista, 'Sí cobro').props.onClick()
    expect(respuestaEnviada().cuerpo).toEqual({ fecha: '2026-12-08', cobra: true })
  })

  it('«Quitar día sin cobro» manda cobra: true (el día vuelve a cobrarse)', async () => {
    const lista = botonesDe(estadosDe({ elegido: '2026-12-15', lista: [] }))
    await botonCon(lista, 'Quitar día sin cobro').props.onClick()
    expect(respuestaEnviada().cuerpo).toEqual({ fecha: '2026-12-15', cobra: true })
  })

  it('en un día normal, «No cobro este día» también manda cobra: false', async () => {
    const lista = botonesDe(estadosDe({ elegido: '2026-12-10', lista: [] }))
    await botonCon(lista, 'No cobro este día').props.onClick()
    expect(respuestaEnviada().cuerpo).toEqual({ fecha: '2026-12-10', cobra: false })
  })

  it('tras guardar bien recarga el mes (y la lista del día abierto)', async () => {
    const lista = botonesDe(estadosDe({ elegido: '2026-12-08', lista: [] }))
    await botonCon(lista, 'No cobro este día').props.onClick()
    const urls = fetchSimulado.mock.calls.map(([u]) => String(u))
    expect(urls[0]).toBe('/api/festivos/respuesta')
    expect(urls.slice(1).every((u) => u.startsWith('/api/calendario?'))).toBe(true)
    expect(urls.slice(1).some((u) => !u.includes('dia='))).toBe(true) // el mes
    expect(urls.slice(1).some((u) => u.includes('dia=2026-12-08'))).toBe(true) // la lista del día
    expect(avisosDeFallo()).not.toContain(true) // ningún error pintado
  })

  it('si el servidor dice que no, avisa y NO recarga como si hubiera guardado', async () => {
    fetchSimulado.mockImplementation(async () => ({ ok: false, json: async () => ({ success: false }) }))
    const lista = botonesDe(estadosDe({ elegido: '2026-12-08', lista: [] }))
    previstos.cambios = []
    await botonCon(lista, 'No cobro este día').props.onClick()
    expect(fetchSimulado).toHaveBeenCalledTimes(1)
    expect(avisosDeFallo()).toContain(true)
  })

  it('si la red se cae, avisa igual', async () => {
    fetchSimulado.mockImplementation(async () => { throw new Error('sin red') })
    const lista = botonesDe(estadosDe({ elegido: '2026-12-08', lista: [] }))
    previstos.cambios = []
    await botonCon(lista, 'Sí cobro').props.onClick()
    expect(fetchSimulado).toHaveBeenCalledTimes(1)
    expect(avisosDeFallo()).toContain(true)
  })

  it('en un día pasado no hay botón que tocar, ni para el dueño', () => {
    const lista = botonesDe(estadosDe({ datos: datosDe(DIAS, { hoy: '2026-12-10' }), elegido: '2026-12-08', lista: [] }))
    const textos = lista.map(textoDe)
    for (const t of ['No cobro este día', 'Sí cobro', 'Quitar día sin cobro']) expect(textos).not.toContain(t)
    expect(fetchSimulado).not.toHaveBeenCalled()
  })

  it('con «Se cobra este día» el único botón manda cobra: false', async () => {
    const dias = { '2026-12-08': { ...DIA_FESTIVO, festivo: festivoCo({ respuesta: true }) } }
    const lista = botonesDe(estadosDe({ datos: datosDe(dias), elegido: '2026-12-08', lista: [] }))
    expect(botonCon(lista, 'Sí cobro')).toBeUndefined()
    await botonCon(lista, 'No cobro este día').props.onClick()
    expect(respuestaEnviada().cuerpo).toEqual({ fecha: '2026-12-08', cobra: false })
  })

  it('el cobrador no tiene ni un botón que mande nada', () => {
    const lista = botonesDe(estadosDe({ elegido: '2026-12-08', lista: [] }), { esOwner: false, esCobrador: true })
    const textos = lista.map(textoDe)
    expect(textos).not.toContain('No cobro este día')
    expect(textos).not.toContain('Sí cobro')
    expect(textos).not.toContain('Quitar día sin cobro')
  })
})

/* Revisión final. Guardar tarda: mientras tanto el dueño puede cerrar la hoja o abrir
   otro día. Antes, al terminar, se volvía a abrir el día guardado: la hoja reaparecía
   sola y el siguiente toque —pensado para el otro día— podía desmarcar el equivocado. */
describe('Tras guardar, la hoja sigue siendo la del día que está abierto', () => {
  let fetchSimulado
  let mientrasGuarda
  beforeEach(() => {
    previstos.cambios = []
    mientrasGuarda = () => {}
    fetchSimulado = vi.fn(async (url) => {
      if (url === '/api/festivos/respuesta') mientrasGuarda()
      return { ok: true, json: async () => ({ success: true, dias: {}, mes: '2026-12' }) }
    })
    vi.stubGlobal('fetch', fetchSimulado)
  })
  afterEach(() => { vi.unstubAllGlobals() })

  const urls = () => fetchSimulado.mock.calls.map(([u]) => String(u))
  const cambiosDe = (i) => previstos.cambios.filter(([j]) => j === i).map(([, v]) => v)
  const celda = (lista, inicio) => lista.find((b) => String(b.props['aria-label'] ?? '').startsWith(inicio))

  it('si el dueño cerró la hoja mientras guardaba: recarga el mes y NO la vuelve a abrir', async () => {
    const lista = botonesDe(estadosDe({ elegido: '2026-12-08', lista: [] }))
    mientrasGuarda = () => previstos.onCerrar()
    await botonCon(lista, 'No cobro este día').props.onClick()
    expect(urls()[0]).toBe('/api/festivos/respuesta')
    expect(urls().slice(1).some((u) => u.startsWith('/api/calendario?') && !u.includes('dia='))).toBe(true)
    expect(urls().some((u) => u.includes('dia='))).toBe(false)
    expect(cambiosDe(ELEGIDO)).toEqual([null])
  })

  it('si abrió otro día mientras guardaba: la hoja se queda en ese otro día', async () => {
    const lista = botonesDe(estadosDe({ elegido: '2026-12-08', lista: [] }))
    mientrasGuarda = () => celda(lista, 'jueves 10 de diciembre').props.onClick()
    await botonCon(lista, 'No cobro este día').props.onClick()
    expect(urls().some((u) => u.includes('dia=2026-12-08'))).toBe(false)
    expect(urls().some((u) => u.includes('dia=2026-12-10'))).toBe(true)
    expect(cambiosDe(ELEGIDO)).toEqual(['2026-12-10'])
  })

  it('si el día sigue abierto, se refresca su lista como siempre', async () => {
    const lista = botonesDe(estadosDe({ elegido: '2026-12-08', lista: [] }))
    await botonCon(lista, 'No cobro este día').props.onClick()
    expect(urls().some((u) => u.includes('dia=2026-12-08'))).toBe(true)
    expect(cambiosDe(LISTA).at(-1)).toEqual([])
  })

  it('la lista que llega tarde de un día que ya se cerró no pisa la del día abierto', async () => {
    const lista = botonesDe(estadosDe({ elegido: null }))
    let soltar
    fetchSimulado.mockImplementationOnce(() => new Promise((ok) => { soltar = ok }))
    const lento = celda(lista, 'martes 8 de diciembre').props.onClick()
    celda(lista, 'jueves 10 de diciembre').props.onClick()
    soltar({ ok: true, json: async () => ({ dias: { '2026-12-08': { items: [{ id: 'tarde' }] } } }) })
    await lento
    expect(cambiosDe(LISTA).some((v) => Array.isArray(v) && v.some((x) => x.id === 'tarde'))).toBe(false)
  })

  it('el error de guardar un día no aparece en la hoja de otro', async () => {
    const lista = botonesDe(estadosDe({ elegido: '2026-12-08', lista: [] }))
    fetchSimulado.mockImplementationOnce(async () => {
      celda(lista, 'jueves 10 de diciembre').props.onClick()
      return { ok: false, json: async () => ({ success: false }) }
    })
    await botonCon(lista, 'No cobro este día').props.onClick()
    expect(cambiosDe(FALLO_DECISION)).not.toContain(true)
  })
})

describe('El aviso de error no se queda pegado', () => {
  beforeEach(() => {
    previstos.cambios = []
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ dias: {} }) })))
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it('abrir otro día lo borra', async () => {
    const lista = botonesDe(estadosDe({ elegido: '2026-12-08', lista: [], falloDecision: true }))
    await lista.find((b) => String(b.props['aria-label'] ?? '').startsWith('jueves 10 de diciembre')).props.onClick()
    expect(avisosDeFallo()).toContain(false)
  })

  it('cambiar de mes lo borra', () => {
    const lista = botonesDe(estadosDe({ elegido: '2026-12-08', lista: [], falloDecision: true }))
    lista.find((b) => b.props['aria-label'] === 'Mes siguiente').props.onClick()
    expect(avisosDeFallo()).toContain(false)
  })

  it('cerrar la hoja lo borra', () => {
    botonesDe(estadosDe({ elegido: '2026-12-08', lista: [], falloDecision: true }))
    previstos.onCerrar()
    expect(avisosDeFallo()).toContain(false)
  })
})

/* Revisión final (decidido): marcar un día es para TODO el negocio, aunque el
   calendario esté mirando una sola ruta. Sin decirlo, el dueño cree que solo afecta
   a esa ruta. */
describe('Con una ruta elegida, la decisión dice que es para todas', () => {
  const RUTAS = [{ id: 'r1', nombre: 'Norte' }, { id: 'r2', nombre: 'Sur' }]
  const hoja = (html) => html.slice(html.indexOf('data-hoja'))

  it('festivo de Colombia, ruta elegida: «Aplica a todas las rutas.» bajo los botones', () => {
    const html = hoja(pintar(estadosDe({ datos: datosDe(DIAS, { rutas: RUTAS }), rutaId: 'r1', elegido: '2026-12-08', lista: [] })))
    expect(html).toMatch(/>Sí cobro<\/button><\/div><p[^>]*>Aplica a todas las rutas\.<\/p>/)
  })

  it('día normal y día marcado, ruta elegida: también lo dice', () => {
    for (const iso of ['2026-12-10', '2026-12-15']) {
      const html = hoja(pintar(estadosDe({ datos: datosDe(DIAS, { rutas: RUTAS }), rutaId: 'r2', elegido: iso, lista: [] })))
      expect(html).toContain('>Aplica a todas las rutas.<')
    }
  })

  it('con «Todas» no se dice (ya es todo el negocio)', () => {
    const html = hoja(pintar(estadosDe({ datos: datosDe(DIAS, { rutas: RUTAS }), elegido: '2026-12-08', lista: [] })))
    expect(html).not.toContain('Aplica a todas las rutas')
  })

  it('sin botones (cobrador o día pasado) no se dice', () => {
    const cobrador = hoja(pintar(estadosDe({ datos: datosDe(DIAS, { rutas: RUTAS }), rutaId: 'r1', elegido: '2026-12-08', lista: [] }), { esOwner: false, esCobrador: true }))
    expect(cobrador).not.toContain('Aplica a todas las rutas')
    const pasado = hoja(pintar(estadosDe({ datos: datosDe(DIAS, { rutas: RUTAS, hoy: '2026-12-10' }), rutaId: 'r1', elegido: '2026-12-08', lista: [] })))
    expect(pasado).not.toContain('Aplica a todas las rutas')
  })
})

describe('El cableado: la página y el service worker', () => {
  const componente = leer('components/pantallas/CalendarioCobros.jsx')
  const pagina = leer('app/(dashboard)/calendario/page.jsx')

  it('todas las decisiones van por el mismo POST /api/festivos/respuesta', () => {
    expect(componente).toMatch(/fetch\('\/api\/festivos\/respuesta',\s*\{\s*method: 'POST'/)
    expect(componente).toMatch(/JSON\.stringify\(\{\s*fecha: iso,\s*cobra\s*\}\)/)
  })

  it('los textos de los botones están en el JSX (no solo en un comentario)', () => {
    expect(componente).toMatch(/>No cobro este día</)
    expect(componente).toMatch(/>Sí cobro</)
    expect(componente).toMatch(/>Quitar día sin cobro</)
    expect(componente).toContain('No se pudo guardar. Intenta otra vez.')
  })

  it('la pantalla le pasa al calendario si es el dueño', () => {
    expect(pagina).toMatch(/const \{[^}]*\besOwner\b[^}]*\} = useAuth\(\)/)
    expect(pagina).toMatch(/<CalendarioCobros[^>]*\besOwner=\{esOwner\}/)
  })

  it('el color sale de tokens, no de colores sueltos', () => {
    expect(componente).not.toMatch(/#[0-9a-fA-F]{6}\b/)
    expect(componente).not.toMatch(/\$\{[^}]*color[^}]*\}[0-9a-fA-F]{2}/)
  })

  it('la versión del service worker subió: sin eso la PWA sigue enseñando el calendario viejo', () => {
    const sw = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8')
    const version = Number(sw.match(/^const CACHE_NAME\s*=\s*'cf-v(\d+)'/m)?.[1])
    expect(version).toBeGreaterThanOrEqual(1325)
  })
})
