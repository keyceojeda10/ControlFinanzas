// lib/__tests__/festivos-respuesta.test.js
//
// Plan «Festivos: aviso, víspera, calendario y botón a mano», tarea 2: guardar
// lo que el dueño contesta al aviso de un festivo.
//
//   «no cobro»  → nace el `Festivo` (todos los cálculos de plazos ya lo respetan)
//                 y se apunta la respuesta.
//   «sí cobro»  → se quita el `Festivo` si lo había y se apunta la respuesta: así
//                 el aviso no vuelve a preguntar.
//
// ⚠ Dos cosas están en juego: (1) que ninguna ruta toque lo de OTRO negocio (todo
// filtra por la organización de la sesión y solo el dueño actúa) y (2) que tocar
// dos veces, o desde dos teléfonos, deje UNA sola fila (la plata de plazos y mora
// cuelga de esa fila).
//
// Las rutas se prueban de verdad (se llaman sus handlers); lo que se simula es la
// sesión y la base. La base simulada respeta lo que importa: la restricción única
// (organizationId, fecha) y que un `where` con organizationId solo casa con las de
// ese negocio. Si una ruta se olvidara del filtro, la fila ajena SÍ saldría.

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'

const m = vi.hoisted(() => {
  const db = { festivos: [], respuestas: [], seq: 0, carrera: null, siempreP2002: null, falla: null, ajenas: [] }
  const llaveOrg = (w = {}) => w.organizationId_fecha ?? null
  const mismaFecha = (a, b) => new Date(a).getTime() === new Date(b).getTime()

  // Un `where` como el de Prisma: id, organizationId, fecha y la llave compuesta.
  const casa = (fila, where = {}) => {
    const k = llaveOrg(where)
    if (k) return fila.organizationId === k.organizationId && mismaFecha(fila.fecha, k.fecha)
    if (where.id !== undefined && fila.id !== where.id) return false
    if (where.organizationId !== undefined && fila.organizationId !== where.organizationId) return false
    if (where.fecha !== undefined && !mismaFecha(fila.fecha, where.fecha)) return false
    return true
  }

  const p2002 = () => Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })

  const tabla = (clave, prefijo) => {
    const filas = () => db[clave]
    return {
      findMany: vi.fn(async ({ where = {}, orderBy } = {}) => {
        const r = filas().filter((f) => casa(f, where)).map((f) => ({ ...f }))
        if (orderBy?.fecha === 'asc') r.sort((a, b) => new Date(a.fecha) - new Date(b.fecha))
        return r
      }),
      findFirst: vi.fn(async ({ where = {} } = {}) => {
        const f = filas().find((x) => casa(x, where))
        return f ? { ...f } : null
      }),
      create: vi.fn(async ({ data }) => {
        if (filas().some((f) => f.organizationId === data.organizationId && mismaFecha(f.fecha, data.fecha))) throw p2002()
        const fila = { id: `${prefijo}${++db.seq}`, createdAt: new Date(), ...data }
        filas().push(fila)
        return { ...fila }
      }),
      upsert: vi.fn(async ({ where, update = {}, create }) => {
        if (db.siempreP2002 === clave) throw p2002()
        if (db.falla === clave) throw new Error('La base se cayó a mitad')
        // «El otro teléfono llegó primero»: su fila ya está cuando esta falla. Es de
        // OTRA transacción (ya confirmada): un rollback de esta no la quita.
        if (db.carrera === clave) {
          db.carrera = null
          const ajena = { id: `${prefijo}${++db.seq}`, createdAt: new Date(), ...create }
          filas().push(ajena)
          db.ajenas.push({ clave, fila: ajena })
          throw p2002()
        }
        const f = filas().find((x) => casa(x, where))
        if (f) {
          Object.assign(f, update)
          return { ...f }
        }
        const fila = { id: `${prefijo}${++db.seq}`, createdAt: new Date(), ...create }
        filas().push(fila)
        return { ...fila }
      }),
      delete: vi.fn(async ({ where }) => {
        const i = filas().findIndex((x) => casa(x, where))
        if (i < 0) throw Object.assign(new Error('No record'), { code: 'P2025' })
        return filas().splice(i, 1)[0]
      }),
      deleteMany: vi.fn(async ({ where = {} } = {}) => {
        const antes = filas().length
        db[clave] = filas().filter((f) => !casa(f, where))
        return { count: antes - db[clave].length }
      }),
    }
  }

  const festivo = tabla('festivos', 'f')
  const festivoRespuesta = tabla('respuestas', 'r')
  // Una transacción interactiva de verdad: si la función lanza, lo que escribió se
  // deshace (vuelve la foto de antes) y el error sube. Lo que otro confirmó mientras
  // tanto (`ajenas`) se queda.
  const $transaction = vi.fn(async (fn) => {
    const foto = { festivos: db.festivos.map((f) => ({ ...f })), respuestas: db.respuestas.map((r) => ({ ...r })) }
    try {
      return await fn({ festivo, festivoRespuesta })
    } catch (err) {
      for (const clave of ['festivos', 'respuestas']) {
        const otras = db.ajenas.filter((a) => a.clave === clave && !foto[clave].some((f) => f.id === a.fila.id)).map((a) => a.fila)
        db[clave] = [...foto[clave], ...otras]
      }
      throw err
    }
  })

  return {
    db,
    getServerSession: vi.fn(),
    prisma: { festivo, festivoRespuesta, $transaction },
  }
})

vi.mock('next-auth', () => ({ getServerSession: (...a) => m.getServerSession(...a) }))
vi.mock('@/lib/auth', () => ({ authOptions: {} }))
vi.mock('@/lib/prisma', () => ({ prisma: m.prisma }))

const { fechaDeFestivo, esDiaIsoReal } = await import('@/lib/festivos/normalizar')
const { upsertSeguro } = await import('@/lib/festivos/upsert-seguro')
const { GET, POST } = await import('@/app/api/festivos/route')
const { POST: POST_RESPUESTA } = await import('@/app/api/festivos/respuesta/route')
const { DELETE } = await import('@/app/api/festivos/[id]/route')

const raiz = path.resolve(__dirname, '..', '..')
const leer = (f) => readFileSync(path.join(raiz, f), 'utf8')
// Los comentarios de este repo citan a los clientes: se busca solo en el código.
const sinNotas = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

const DUENO = { user: { id: 'u1', organizationId: 'o1', rol: 'owner' } }
const COBRADOR = { user: { id: 'u2', organizationId: 'o1', rol: 'cobrador' } }
const DUENO_AJENO = { user: { id: 'u9', organizationId: 'o2', rol: 'owner' } }

const D8 = new Date(Date.UTC(2026, 11, 8)) // 8 dic 2026: Inmaculada Concepción

const peticion = (cuerpo, crudo = false) =>
  new Request('http://localhost/api/festivos/respuesta', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: crudo ? cuerpo : JSON.stringify(cuerpo),
  })

const responder = (cuerpo) => POST_RESPUESTA(peticion(cuerpo))
const borrar = (id) => DELETE(new Request('http://localhost/api/festivos/x', { method: 'DELETE' }), { params: Promise.resolve({ id }) })

beforeEach(() => {
  m.db.festivos = []
  m.db.respuestas = []
  m.db.seq = 0
  m.db.carrera = null
  m.db.siempreP2002 = null
  m.db.falla = null
  m.db.ajenas = []
  vi.clearAllMocks()
  m.getServerSession.mockResolvedValue(DUENO)
})

describe('fechaDeFestivo (la normalización compartida)', () => {
  it('«2026-12-08» queda en medianoche UTC de ese día, como el POST de siempre', () => {
    expect(fechaDeFestivo('2026-12-08').getTime()).toBe(Date.UTC(2026, 11, 8))
  })

  it('una fecha con hora cae en el día UTC que ya caía antes (sin hora)', () => {
    expect(fechaDeFestivo('2026-12-08T03:30:00.000Z').getTime()).toBe(Date.UTC(2026, 11, 8))
    // 8 dic 23:00 en Bogotá ya es 9 dic 04:00 UTC: así lo guardaba el POST.
    expect(fechaDeFestivo('2026-12-08T23:00:00-05:00').getTime()).toBe(Date.UTC(2026, 11, 9))
  })

  it('acepta también un Date (el que guarda la base)', () => {
    expect(fechaDeFestivo(new Date(Date.UTC(2026, 11, 8, 15))).getTime()).toBe(Date.UTC(2026, 11, 8))
  })

  it('una fecha que no existe da una fecha inválida (NaN), no una inventada', () => {
    expect(Number.isNaN(fechaDeFestivo('no-es-fecha').getTime())).toBe(true)
  })
})

describe('esDiaIsoReal', () => {
  it('acepta un día real entre 2000 y 2100', () => {
    for (const d of ['2000-01-01', '2026-12-08', '2028-02-29', '2100-12-31']) expect(esDiaIsoReal(d), d).toBe(true)
  })

  it('rechaza lo que no es un día real o cae fuera de 2000-2100', () => {
    for (const d of ['1999-12-31', '2101-01-01', '0026-01-01', '9999-12-31', '2027-02-29', '2026-13-01', '2026-12-08T10:00:00Z', '8/12/2026', '', null, undefined, 20261208]) {
      expect(esDiaIsoReal(d), String(d)).toBe(false)
    }
  })
})

describe('POST /api/festivos/respuesta: quién y con qué', () => {
  it('sin sesión: 401', async () => {
    m.getServerSession.mockResolvedValue(null)
    expect((await responder({ fecha: '2026-12-08', cobra: false })).status).toBe(401)
    expect(m.db.festivos).toHaveLength(0)
  })

  it('un cobrador no contesta: 403 y no se escribe nada', async () => {
    m.getServerSession.mockResolvedValue(COBRADOR)
    const r = await responder({ fecha: '2026-12-08', cobra: false })
    expect(r.status).toBe(403)
    expect(m.db.festivos).toHaveLength(0)
    expect(m.db.respuestas).toHaveLength(0)
  })

  it('JSON roto: 400', async () => {
    expect((await POST_RESPUESTA(peticion('{no es json', true))).status).toBe(400)
  })

  it.each([
    ['sin fecha', { cobra: false }],
    ['fecha numérica', { fecha: 20261208, cobra: false }],
    ['con hora', { fecha: '2026-12-08T10:00:00Z', cobra: false }],
    ['con barras', { fecha: '8/12/2026', cobra: false }],
    ['mes 13', { fecha: '2026-13-01', cobra: false }],
    ['31 de febrero', { fecha: '2026-02-31', cobra: false }],
    ['29 de febrero sin bisiesto', { fecha: '2027-02-29', cobra: false }],
    ['día cero', { fecha: '2026-12-00', cobra: false }],
    ['año antes de 2000', { fecha: '1999-12-31', cobra: false }],
    ['año 0026', { fecha: '0026-01-01', cobra: false }],
    ['año después de 2100', { fecha: '2101-01-01', cobra: false }],
    ['año 9999', { fecha: '9999-12-31', cobra: false }],
  ])('fecha mal formada (%s): 400 y no se escribe nada', async (_n, cuerpo) => {
    const r = await responder(cuerpo)
    expect(r.status).toBe(400)
    expect(m.db.festivos).toHaveLength(0)
    expect(m.db.respuestas).toHaveLength(0)
  })

  it('los extremos del rango (2000 y 2100) sí valen', async () => {
    expect((await responder({ fecha: '2000-01-01', cobra: false })).status).toBe(200)
    expect((await responder({ fecha: '2100-12-31', cobra: false })).status).toBe(200)
    expect(m.db.festivos).toHaveLength(2)
  })

  it('el 29 de febrero de un año bisiesto sí es un día real', async () => {
    const r = await responder({ fecha: '2028-02-29', cobra: false })
    expect(r.status).toBe(200)
    expect(m.db.festivos[0].fecha.getTime()).toBe(Date.UTC(2028, 1, 29))
  })

  it.each([
    ['cobra ausente', { fecha: '2026-12-08' }],
    ['cobra «false» en texto', { fecha: '2026-12-08', cobra: 'false' }],
    ['cobra 0', { fecha: '2026-12-08', cobra: 0 }],
    ['cobra null', { fecha: '2026-12-08', cobra: null }],
  ])('cobra que no es booleano (%s): 400 y no se escribe nada', async (_n, cuerpo) => {
    const r = await responder(cuerpo)
    expect(r.status).toBe(400)
    expect(m.db.festivos).toHaveLength(0)
    expect(m.db.respuestas).toHaveLength(0)
  })
})

describe('POST /api/festivos/respuesta: «no cobro»', () => {
  it('crea el Festivo en Date.UTC del día, con el nombre de la lista, y apunta la respuesta', async () => {
    const r = await responder({ fecha: '2026-12-08', cobra: false })
    expect(r.status).toBe(200)
    const j = await r.json()
    expect(j.ok).toBe(true)

    expect(m.db.festivos).toHaveLength(1)
    const f = m.db.festivos[0]
    expect(f.organizationId).toBe('o1')
    expect(f.fecha.getTime()).toBe(Date.UTC(2026, 11, 8))
    expect(f.nombre).toBe('Inmaculada Concepción')
    expect(j.festivo).toEqual({ id: f.id, fecha: '2026-12-08', nombre: 'Inmaculada Concepción' })

    expect(m.db.respuestas).toHaveLength(1)
    const rp = m.db.respuestas[0]
    expect(rp.organizationId).toBe('o1')
    expect(rp.fecha.getTime()).toBe(Date.UTC(2026, 11, 8))
    expect(rp.cobra).toBe(false)
    expect(rp.usuarioId).toBe('u1')
  })

  it('un día que no es festivo de la lista se llama «Día sin cobro»', async () => {
    const j = await (await responder({ fecha: '2026-12-09', cobra: false })).json()
    expect(j.festivo.nombre).toBe('Día sin cobro')
    expect(m.db.festivos[0].nombre).toBe('Día sin cobro')
  })

  // Visto en el espejo (T6): un negocio de Panamá marcó el 8 de diciembre y su
  // Calendario decía «Inmaculada Concepción · No se cobra ese día». Los nombres de la
  // lista de Colombia son solo para `country === 'co'`.
  it.each(['pa', 'ar', 'mx'])('fuera de Colombia (%s) el día marcado se llama «Día sin cobro», no el festivo colombiano', async (country) => {
    m.getServerSession.mockResolvedValue({ user: { ...DUENO.user, country } })
    const j = await (await responder({ fecha: '2026-12-08', cobra: false })).json()
    expect(j.festivo.nombre).toBe('Día sin cobro')
    expect(m.db.festivos[0].nombre).toBe('Día sin cobro')
  })

  it('en Colombia (country co) lleva el nombre de la lista', async () => {
    m.getServerSession.mockResolvedValue({ user: { ...DUENO.user, country: 'co' } })
    const j = await (await responder({ fecha: '2026-12-25', cobra: false })).json()
    expect(j.festivo.nombre).toBe('Navidad')
  })

  it('dos veces seguidas: 200 las dos y UN solo Festivo y UNA sola respuesta', async () => {
    const a = await responder({ fecha: '2026-12-08', cobra: false })
    const b = await responder({ fecha: '2026-12-08', cobra: false })
    expect(a.status).toBe(200)
    expect(b.status).toBe(200)
    expect(m.db.festivos).toHaveLength(1)
    expect(m.db.respuestas).toHaveLength(1)
    expect((await a.json()).festivo.id).toBe((await b.json()).festivo.id)
  })

  it('dos veces a la vez desde dos teléfonos: si el otro llegó primero, también es 200 y queda una fila', async () => {
    m.db.carrera = 'festivos'
    const r = await responder({ fecha: '2026-12-08', cobra: false })
    expect(r.status).toBe(200)
    expect(m.db.festivos).toHaveLength(1)
    expect(m.db.respuestas).toHaveLength(1)
    expect((await r.json()).festivo.id).toBe(m.db.festivos[0].id)
  })

  it('la respuesta que choca con otra igual (P2002) tampoco da error', async () => {
    m.db.carrera = 'respuestas'
    const r = await responder({ fecha: '2026-12-08', cobra: false })
    expect(r.status).toBe(200)
    expect(m.db.respuestas).toHaveLength(1)
    expect(m.db.respuestas[0].cobra).toBe(false)
  })

  it('si la base insiste en P2002 (la otra fila ya está), se da por bueno', async () => {
    await responder({ fecha: '2026-12-08', cobra: false })
    m.db.siempreP2002 = 'respuestas'
    const r = await responder({ fecha: '2026-12-08', cobra: false })
    expect(r.status).toBe(200)
    expect(m.db.festivos).toHaveLength(1)
  })

  it('un Festivo que el dueño ya había marcado a mano conserva su nombre', async () => {
    m.db.festivos.push({ id: 'fm', organizationId: 'o1', fecha: D8, nombre: 'Fiesta del barrio', createdAt: new Date() })
    const j = await (await responder({ fecha: '2026-12-08', cobra: false })).json()
    expect(m.db.festivos).toHaveLength(1)
    expect(m.db.festivos[0].nombre).toBe('Fiesta del barrio')
    expect(j.festivo).toEqual({ id: 'fm', fecha: '2026-12-08', nombre: 'Fiesta del barrio' })
  })

  it('el negocio sale de la sesión, no del cuerpo', async () => {
    await responder({ fecha: '2026-12-08', cobra: false, organizationId: 'o2' })
    expect(m.db.festivos[0].organizationId).toBe('o1')
    expect(m.db.respuestas[0].organizationId).toBe('o1')
  })
})

describe('POST /api/festivos/respuesta: «sí cobro»', () => {
  it('sobre un día marcado: borra el Festivo y apunta la respuesta', async () => {
    await responder({ fecha: '2026-12-08', cobra: false })
    expect(m.db.festivos).toHaveLength(1)

    const r = await responder({ fecha: '2026-12-08', cobra: true })
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ ok: true, festivo: null })
    expect(m.db.festivos).toHaveLength(0)
    expect(m.db.respuestas).toHaveLength(1)
    expect(m.db.respuestas[0].cobra).toBe(true)
  })

  it('sobre un día sin marcar: 200, nada que borrar, y la respuesta queda', async () => {
    const r = await responder({ fecha: '2026-12-08', cobra: true })
    expect(r.status).toBe(200)
    expect(m.prisma.festivo.deleteMany).not.toHaveBeenCalled()
    expect(m.db.respuestas).toHaveLength(1)
    expect(m.db.respuestas[0].cobra).toBe(true)
  })

  it('dos veces seguidas: 200 las dos y una sola respuesta', async () => {
    await responder({ fecha: '2026-12-08', cobra: false })
    const a = await responder({ fecha: '2026-12-08', cobra: true })
    const b = await responder({ fecha: '2026-12-08', cobra: true })
    expect(a.status).toBe(200)
    expect(b.status).toBe(200)
    expect(m.db.respuestas).toHaveLength(1)
    expect(m.db.festivos).toHaveLength(0)
  })

  it('cambiar de idea: no cobro, sí cobro, no cobro. Gana la última y no se duplica nada', async () => {
    await responder({ fecha: '2026-12-08', cobra: false })
    await responder({ fecha: '2026-12-08', cobra: true })
    await responder({ fecha: '2026-12-08', cobra: false })
    expect(m.db.festivos).toHaveLength(1)
    expect(m.db.respuestas).toHaveLength(1)
    expect(m.db.respuestas[0].cobra).toBe(false)
  })
})

// Revisión final: el Festivo y la respuesta se escribían por separado. Si la respuesta
// fallaba, la pantalla decía «No se pudo guardar» (500) pero el día YA estaba marcado
// (o desmarcado) y las cuotas de ese día ya se habían movido.
describe('POST /api/festivos/respuesta: las dos escrituras, o ninguna', () => {
  it('«no cobro» y falla la respuesta: 500 y NO queda el Festivo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    m.db.falla = 'respuestas'
    const r = await responder({ fecha: '2026-12-08', cobra: false })
    expect(r.status).toBe(500)
    expect(m.db.festivos).toHaveLength(0)
    expect(m.db.respuestas).toHaveLength(0)
  })

  it('«sí cobro» sobre un día marcado y falla la respuesta: 500 y el Festivo sigue (con su respuesta de antes)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await responder({ fecha: '2026-12-08', cobra: false })
    m.db.falla = 'respuestas'
    const r = await responder({ fecha: '2026-12-08', cobra: true })
    expect(r.status).toBe(500)
    expect(m.db.festivos).toHaveLength(1)
    expect(m.db.respuestas).toHaveLength(1)
    expect(m.db.respuestas[0].cobra).toBe(false)
  })

  it('si falla el Festivo, tampoco queda la respuesta', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    m.db.falla = 'festivos'
    const r = await responder({ fecha: '2026-12-08', cobra: false })
    expect(r.status).toBe(500)
    expect(m.db.festivos).toHaveLength(0)
    expect(m.db.respuestas).toHaveLength(0)
  })

  it('el camino normal va en UNA transacción y deja las dos filas', async () => {
    const r = await responder({ fecha: '2026-12-08', cobra: false })
    expect(r.status).toBe(200)
    expect(m.prisma.$transaction).toHaveBeenCalledTimes(1)
    expect(m.db.festivos).toHaveLength(1)
    expect(m.db.respuestas).toHaveLength(1)
  })

  it('el código escribe el Festivo y la respuesta con el `tx` de la transacción, no con `prisma` suelto', () => {
    const codigo = sinNotas(leer('app/api/festivos/respuesta/route.js'))
    expect(codigo).toMatch(/prisma\.\$transaction\(async \(tx\) =>/)
    expect(codigo).toMatch(/tx\.festivo\.upsert\(/)
    expect(codigo).toMatch(/tx\.festivo\.deleteMany\(/)
    expect(codigo).not.toMatch(/prisma\.festivo\.(upsert|deleteMany)\(/)
  })
})

describe('POST /api/festivos/respuesta: otro negocio no se toca', () => {
  const ajeno = () => {
    m.db.festivos.push({ id: 'fx', organizationId: 'o2', fecha: D8, nombre: 'De otro', createdAt: new Date() })
    m.db.respuestas.push({ id: 'rx', organizationId: 'o2', fecha: D8, cobra: false, usuarioId: 'u9', createdAt: new Date() })
  }

  it('«sí cobro» del negocio 1 no borra el Festivo ni cambia la respuesta del negocio 2', async () => {
    ajeno()
    const r = await responder({ fecha: '2026-12-08', cobra: true })
    expect(r.status).toBe(200)
    expect(m.db.festivos.map((f) => f.id)).toEqual(['fx'])
    expect(m.db.respuestas.find((x) => x.id === 'rx').cobra).toBe(false)
    expect(m.db.respuestas.filter((x) => x.organizationId === 'o1')).toHaveLength(1)
  })

  it('«no cobro» del negocio 1 crea el suyo y deja el del 2 como estaba', async () => {
    ajeno()
    await responder({ fecha: '2026-12-08', cobra: false })
    expect(m.db.festivos).toHaveLength(2)
    expect(m.db.festivos.find((f) => f.id === 'fx').nombre).toBe('De otro')
    expect(m.db.respuestas.find((x) => x.id === 'rx').usuarioId).toBe('u9')
  })

  it('un dueño de otro negocio no deshace el festivo del primero', async () => {
    await responder({ fecha: '2026-12-08', cobra: false })
    m.getServerSession.mockResolvedValue(DUENO_AJENO)
    await responder({ fecha: '2026-12-08', cobra: true })
    expect(m.db.festivos.filter((f) => f.organizationId === 'o1')).toHaveLength(1)
    expect(m.db.respuestas.find((x) => x.organizationId === 'o1').cobra).toBe(false)
  })
})

describe('DELETE /api/festivos/[id] (Deshacer)', () => {
  const marcado = () => m.db.festivos.push({ id: 'f1', organizationId: 'o1', fecha: D8, nombre: 'Inmaculada Concepción', createdAt: new Date() })

  it('borra el Festivo y deja la respuesta «sí cobra» para que el aviso no vuelva', async () => {
    marcado()
    const r = await borrar('f1')
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ success: true, ok: true })
    expect(m.db.festivos).toHaveLength(0)
    expect(m.db.respuestas).toHaveLength(1)
    expect(m.db.respuestas[0]).toMatchObject({ organizationId: 'o1', cobra: true, usuarioId: 'u1' })
    expect(m.db.respuestas[0].fecha.getTime()).toBe(Date.UTC(2026, 11, 8))
  })

  it('si ya había una respuesta «no cobro» de ese día, pasa a «sí cobra» (una sola fila)', async () => {
    await responder({ fecha: '2026-12-08', cobra: false })
    const id = m.db.festivos[0].id
    await borrar(id)
    expect(m.db.respuestas).toHaveLength(1)
    expect(m.db.respuestas[0].cobra).toBe(true)
  })

  it('si otro toque creó la respuesta a la vez (P2002), igual queda «sí cobra» y es 200', async () => {
    marcado()
    m.db.carrera = 'respuestas'
    const r = await borrar('f1')
    expect(r.status).toBe(200)
    expect(m.db.festivos).toHaveLength(0)
    expect(m.db.respuestas).toHaveLength(1)
    expect(m.db.respuestas[0].cobra).toBe(true)
  })

  it('si la tabla de respuestas falla, igual se quita el festivo y la respuesta es la de siempre', async () => {
    marcado()
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    m.prisma.festivoRespuesta.upsert.mockRejectedValueOnce(new Error("Table 'FestivoRespuesta' doesn't exist"))
    const r = await borrar('f1')
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ success: true, ok: true })
    expect(m.db.festivos).toHaveLength(0)
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })

  it('si el cliente de Prisma aún no conoce el modelo, también se quita el festivo', async () => {
    marcado()
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const original = m.prisma.festivoRespuesta
    m.prisma.festivoRespuesta = undefined
    try {
      const r = await borrar('f1')
      expect(r.status).toBe(200)
      expect(await r.json()).toEqual({ success: true, ok: true })
      expect(m.db.festivos).toHaveLength(0)
      expect(error).toHaveBeenCalled()
    } finally {
      m.prisma.festivoRespuesta = original
      error.mockRestore()
    }
  })

  it('si falla el borrado del festivo en sí, sigue siendo 500', async () => {
    marcado()
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    m.prisma.festivo.delete.mockRejectedValueOnce(new Error('caída'))
    expect((await borrar('f1')).status).toBe(500)
    error.mockRestore()
  })

  it('un cobrador no deshace: 403 y todo igual', async () => {
    marcado()
    m.getServerSession.mockResolvedValue(COBRADOR)
    expect((await borrar('f1')).status).toBe(403)
    expect(m.db.festivos).toHaveLength(1)
    expect(m.db.respuestas).toHaveLength(0)
  })

  it('un festivo de otro negocio: 404, sigue ahí y no se apunta ninguna respuesta', async () => {
    marcado()
    m.getServerSession.mockResolvedValue(DUENO_AJENO)
    const r = await borrar('f1')
    expect(r.status).toBe(404)
    expect(m.db.festivos).toHaveLength(1)
    expect(m.db.respuestas).toHaveLength(0)
  })

  it('un id que no existe: 404 como siempre', async () => {
    expect((await borrar('nada')).status).toBe(404)
    expect(m.db.respuestas).toHaveLength(0)
  })
})

describe('GET /api/festivos', () => {
  it('sigue devolviendo festivos y esHoyFestivo, y ahora también las respuestas en «YYYY-MM-DD»', async () => {
    m.db.festivos.push({ id: 'f1', organizationId: 'o1', fecha: D8, nombre: 'Inmaculada Concepción', createdAt: new Date() })
    m.db.respuestas.push(
      { id: 'r1', organizationId: 'o1', fecha: D8, cobra: false, usuarioId: 'u1', createdAt: new Date() },
      { id: 'r2', organizationId: 'o1', fecha: new Date(Date.UTC(2026, 11, 25)), cobra: true, usuarioId: 'u1', createdAt: new Date() },
    )
    const j = await (await GET(new Request('http://localhost/api/festivos'))).json()
    expect(j.success).toBe(true)
    expect(j.festivos).toHaveLength(1)
    expect(j.festivos[0].id).toBe('f1')
    expect(typeof j.esHoyFestivo).toBe('boolean')
    expect(j.respuestas).toEqual([
      { fecha: '2026-12-08', cobra: false },
      { fecha: '2026-12-25', cobra: true },
    ])
  })

  it('sin respuestas devuelve una lista vacía, no undefined', async () => {
    const j = await (await GET(new Request('http://localhost/api/festivos'))).json()
    expect(j.respuestas).toEqual([])
    expect(j.festivos).toEqual([])
  })

  it('un cobrador también las lee (la mira para saber si el día está marcado)', async () => {
    m.db.respuestas.push({ id: 'r1', organizationId: 'o1', fecha: D8, cobra: false, usuarioId: 'u1', createdAt: new Date() })
    m.getServerSession.mockResolvedValue(COBRADOR)
    const j = await (await GET(new Request('http://localhost/api/festivos'))).json()
    expect(j.respuestas).toEqual([{ fecha: '2026-12-08', cobra: false }])
  })

  it('solo las de su negocio', async () => {
    m.db.respuestas.push({ id: 'rx', organizationId: 'o2', fecha: D8, cobra: true, usuarioId: 'u9', createdAt: new Date() })
    const j = await (await GET(new Request('http://localhost/api/festivos'))).json()
    expect(j.respuestas).toEqual([])
  })

  it('si las respuestas no se pueden leer (p. ej. la tabla aún no existe), los festivos salen igual y respuestas es []', async () => {
    m.db.festivos.push({ id: 'f1', organizationId: 'o1', fecha: D8, nombre: 'Inmaculada Concepción', createdAt: new Date() })
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    m.prisma.festivoRespuesta.findMany.mockRejectedValueOnce(new Error("Table 'FestivoRespuesta' doesn't exist"))

    const r = await GET(new Request('http://localhost/api/festivos'))
    expect(r.status).toBe(200)
    const j = await r.json()
    expect(j.success).toBe(true)
    expect(j.festivos.map((f) => f.id)).toEqual(['f1'])
    expect(typeof j.esHoyFestivo).toBe('boolean')
    expect(j.respuestas).toEqual([])
    // No se traga el fallo: queda en el log.
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })

  it('si el cliente de Prisma aún no conoce el modelo (generate sin correr), tampoco rompe', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const original = m.prisma.festivoRespuesta
    m.prisma.festivoRespuesta = undefined
    try {
      const r = await GET(new Request('http://localhost/api/festivos'))
      expect(r.status).toBe(200)
      expect((await r.json()).respuestas).toEqual([])
    } finally {
      m.prisma.festivoRespuesta = original
      error.mockRestore()
    }
  })

  it('si fallan los festivos (lo que de verdad importa), sigue siendo 500', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    m.prisma.festivo.findMany.mockRejectedValueOnce(new Error('caída'))
    const r = await GET(new Request('http://localhost/api/festivos'))
    expect(r.status).toBe(500)
    error.mockRestore()
  })

  it('lee fecha y cobra explícitamente (un select que no los pide los deja undefined en silencio)', async () => {
    m.db.respuestas.push({ id: 'r1', organizationId: 'o1', fecha: D8, cobra: false, usuarioId: 'u1', createdAt: new Date() })
    await GET(new Request('http://localhost/api/festivos'))
    const arg = m.prisma.festivoRespuesta.findMany.mock.calls[0][0]
    expect(arg.where).toEqual({ organizationId: 'o1' })
    if (arg.select) expect(arg.select).toMatchObject({ fecha: true, cobra: true })
  })
})

describe('POST /api/festivos (el de siempre, sin cambios de comportamiento)', () => {
  const crear = (cuerpo) =>
    POST(new Request('http://localhost/api/festivos', { method: 'POST', body: JSON.stringify(cuerpo) }))

  it('crea el festivo en Date.UTC del día, con el nombre recortado', async () => {
    const r = await crear({ fecha: '2026-12-08', nombre: '  Mi festivo  ' })
    expect(r.status).toBe(201)
    expect(m.db.festivos[0].fecha.getTime()).toBe(Date.UTC(2026, 11, 8))
    expect(m.db.festivos[0].nombre).toBe('Mi festivo')
  })

  it('sin nombre queda null; repetido es 409; fecha inválida es 400; cobrador es 403', async () => {
    expect((await crear({ fecha: '2026-12-08' })).status).toBe(201)
    expect(m.db.festivos[0].nombre).toBeNull()
    expect((await crear({ fecha: '2026-12-08' })).status).toBe(409)
    expect((await crear({ fecha: 'nada' })).status).toBe(400)
    expect((await crear({})).status).toBe(400)
    m.getServerSession.mockResolvedValue(COBRADOR)
    expect((await crear({ fecha: '2026-12-09' })).status).toBe(403)
  })
})

describe('POST /api/festivos (marcar a mano) deja la respuesta «no cobro»', () => {
  const crear = (cuerpo) =>
    POST(new Request('http://localhost/api/festivos', { method: 'POST', body: JSON.stringify(cuerpo) }))

  it('crea el festivo y apunta FestivoRespuesta { cobra: false } de ese día', async () => {
    const r = await crear({ fecha: '2026-12-08', nombre: 'Mi festivo' })
    expect(r.status).toBe(201)
    expect(m.db.festivos).toHaveLength(1)
    expect(m.db.respuestas).toHaveLength(1)
    expect(m.db.respuestas[0]).toMatchObject({ organizationId: 'o1', cobra: false, usuarioId: 'u1' })
    expect(m.db.respuestas[0].fecha.getTime()).toBe(Date.UTC(2026, 11, 8))
  })

  it('un día marcado nunca convive con una respuesta «sí cobra»: la pisa', async () => {
    m.db.respuestas.push({ id: 'r1', organizationId: 'o1', fecha: D8, cobra: true, usuarioId: 'u1', createdAt: new Date() })
    expect((await crear({ fecha: '2026-12-08' })).status).toBe(201)
    expect(m.db.respuestas).toHaveLength(1)
    expect(m.db.respuestas[0].cobra).toBe(false)
  })

  it('si la tabla de respuestas falla, el festivo se crea igual (201) y queda el error en el log', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    m.prisma.festivoRespuesta.upsert.mockRejectedValueOnce(new Error("Table 'FestivoRespuesta' doesn't exist"))
    const r = await crear({ fecha: '2026-12-08' })
    expect(r.status).toBe(201)
    expect((await r.json()).festivo.fecha).toBeTruthy()
    expect(m.db.festivos).toHaveLength(1)
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })

  it('si el cliente de Prisma aún no conoce el modelo, el festivo se crea igual', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const original = m.prisma.festivoRespuesta
    m.prisma.festivoRespuesta = undefined
    try {
      expect((await crear({ fecha: '2026-12-08' })).status).toBe(201)
      expect(m.db.festivos).toHaveLength(1)
    } finally {
      m.prisma.festivoRespuesta = original
      error.mockRestore()
    }
  })

  it('un cobrador no marca nada: 403, sin festivo y sin respuesta', async () => {
    m.getServerSession.mockResolvedValue(COBRADOR)
    expect((await crear({ fecha: '2026-12-08' })).status).toBe(403)
    expect(m.db.festivos).toHaveLength(0)
    expect(m.db.respuestas).toHaveLength(0)
  })

  it('una fecha inválida: 400 y ninguna respuesta', async () => {
    expect((await crear({ fecha: 'nada' })).status).toBe(400)
    expect(m.db.respuestas).toHaveLength(0)
  })

  it('marcar a mano un día que otro negocio ya había contestado no toca al otro', async () => {
    m.db.respuestas.push({ id: 'rx', organizationId: 'o2', fecha: D8, cobra: true, usuarioId: 'u9', createdAt: new Date() })
    await crear({ fecha: '2026-12-08' })
    expect(m.db.respuestas.find((x) => x.id === 'rx').cobra).toBe(true)
    expect(m.db.respuestas.filter((x) => x.organizationId === 'o1')).toHaveLength(1)
  })
})

describe('upsertSeguro', () => {
  const choque = () => Object.assign(new Error('x'), { code: 'P2002' })

  it('devuelve lo que da el upsert y no repite si salió bien', async () => {
    const hacer = vi.fn(async () => 'ok')
    expect(await upsertSeguro(hacer)).toBe('ok')
    expect(hacer).toHaveBeenCalledTimes(1)
  })

  it('un choque P2002 se repite una vez y vale la segunda', async () => {
    const hacer = vi.fn().mockRejectedValueOnce(choque()).mockResolvedValueOnce('ok')
    expect(await upsertSeguro(hacer)).toBe('ok')
    expect(hacer).toHaveBeenCalledTimes(2)
  })

  it('si insiste, lee la fila que ganó (o null) en vez de fallar', async () => {
    const hacer = vi.fn().mockRejectedValue(choque())
    expect(await upsertSeguro(hacer, async () => 'ganadora')).toBe('ganadora')
    expect(await upsertSeguro(hacer)).toBeNull()
    expect(hacer).toHaveBeenCalledTimes(4)
  })

  it('cualquier otro error sube, sin repetir', async () => {
    const hacer = vi.fn().mockRejectedValue(Object.assign(new Error('caída'), { code: 'P1001' }))
    await expect(upsertSeguro(hacer)).rejects.toThrow('caída')
    expect(hacer).toHaveBeenCalledTimes(1)
  })
})

describe('Una sola normalización de fecha', () => {
  it('las rutas normalizan con fechaDeFestivo y ninguna reescribe Date.UTC a mano', () => {
    for (const f of ['app/api/festivos/route.js', 'app/api/festivos/respuesta/route.js']) {
      const codigo = sinNotas(leer(f))
      expect(codigo, f).toContain('fechaDeFestivo(')
      expect(codigo, f).not.toContain('Date.UTC(')
    }
    // El DELETE y el POST de siempre apuntan la respuesta por el ayudante común, y es
    // ese el que normaliza el día con la misma función.
    expect(sinNotas(leer('app/api/festivos/[id]/route.js'))).toContain('apuntarRespuestaSiPuede(')
    expect(sinNotas(leer('app/api/festivos/route.js'))).toContain('apuntarRespuestaSiPuede(')
    const ayudante = sinNotas(leer('lib/festivos/respuesta.js'))
    expect(ayudante).toContain('fechaDeFestivo(')
    expect(ayudante).not.toContain('Date.UTC(')
  })

  it('la ruta de respuesta pide el festivo de la lista de Colombia para ponerle nombre', () => {
    expect(sinNotas(leer('app/api/festivos/respuesta/route.js'))).toContain('festivoColombiaEn(')
  })
})
