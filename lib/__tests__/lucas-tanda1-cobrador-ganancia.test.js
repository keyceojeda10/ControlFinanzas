import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'

/* Tanda 1 de «Lucas trabajador» (11 dic 2026). Carlos: «Lucas tiene que ser un
 * trabajador: si le piden que cree un cobrador… debería poder hacerlo, y sacar
 * bien las cuentas, lo de la ganancia entre dos fechas».
 * Medido en producción: «la ganancia del 1 de noviembre al 1 de diciembre» →
 * Lucas llamó `ingresos` y dijo que no podía. `ingresos` no trae gastos ni
 * ganancia, y en el plan Inicial la ruta contesta 403 por plan. */

const llamadas = []
let respuesta = { status: 200, json: {} }
vi.mock('@/lib/lucas/llamar', () => ({ llamarRuta: vi.fn(async (_ctx, peticion) => { llamadas.push(peticion); return respuesta }) }))

const { entrada, FUERA_DEL_CATALOGO, CATALOGO } = await import('@/lib/lucas/catalogo')
const { crearConsultor } = await import('@/lib/lucas/consultar')
const { tarjetaGenerica } = await import('@/lib/lucas/tarjeta')
const { opcionesDeInformes } = await import('@/lib/lucas/informes-botones')

const leer = (p) => readFileSync(p, 'utf8')

describe('la ganancia entre dos fechas, con la cuenta del informe «Para el contador»', () => {
  const g = (input) => entrada('ganancia').llamada(input, { hoy: '2026-12-11' }).path
  it('existe, es consulta y solo del dueño', () => {
    const e = CATALOGO.find((x) => x.nombre === 'ganancia')
    expect(e.tipo).toBe('consulta')
    expect(e.roles).toEqual(['owner'])
  })
  it('fechas dichas mandan; sin fechas, el periodo', () => {
    expect(g({ desde: '2026-11-01', hasta: '2026-12-01' })).toBe('/api/reportes/contador?desde=2026-11-01&hasta=2026-12-01')
    expect(g({ periodo: 'mes' })).toBe('/api/reportes/contador?desde=2026-12-01&hasta=2026-12-11')
    expect(g({ periodo: 'semana' })).toBe('/api/reportes/contador?desde=2026-12-05&hasta=2026-12-11')
    expect(g({ periodo: 'año' })).toBe('/api/reportes/contador?desde=2026-01-01&hasta=2026-12-11')
  })
  it('la descripción dice que la ganancia es interés − gastos', () => {
    expect(entrada('ganancia').descripcion).toMatch(/interés cobrado − gastos/)
  })
  it('`ingresos` ya no promete gastos ni ganancia (no los trae) y manda a `ganancia`', () => {
    const d = entrada('ingresos').descripcion
    expect(d).not.toMatch(/Ganancia =/)
    expect(d).toMatch(/ganancia/)
  })
})

describe('el plan sin reportes no es un «no puedo»', () => {
  beforeEach(() => { llamadas.length = 0 })
  it('un 403 por plan le dice al modelo qué contestar', async () => {
    respuesta = { status: 403, json: { error: 'Plan insuficiente', motivo: 'plan', minimo: 1 } }
    const consultar = crearConsultor({ origin: 'http://x', cookie: '', orgId: 'o', db: {} })
    const t = await consultar('ganancia', { desde: '2026-11-01', hasta: '2026-12-01' })
    expect(t).toMatch(/plan/)
    expect(t).toMatch(/Mi plan/)
    expect(t).toMatch(/resumen_del_negocio/)
    expect(t).not.toMatch(/falló/)
  })
  it('otro 403 sigue siendo un fallo', async () => {
    respuesta = { status: 403, json: { error: 'Solo el administrador' } }
    const consultar = crearConsultor({ origin: 'http://x', cookie: '', orgId: 'o', db: {} })
    expect(await consultar('ganancia', { periodo: 'mes' })).toMatch(/falló \(403\)/)
  })
})

describe('crear cobrador, con la contraseña en la tarjeta y nunca en el chat', () => {
  const e = () => entrada('crear_cobrador')
  it('es una acción solo del dueño', () => {
    expect(e().tipo).toBe('accion')
    expect(e().roles).toEqual(['owner'])
  })
  it('el modelo no tiene parámetro de contraseña; la pide la tarjeta (mínimo 6)', () => {
    expect(Object.keys(e().parametros.properties)).not.toContain('password')
    expect(e().pideEnTarjeta).toEqual([{ campo: 'password', rotulo: 'Contraseña para que entre', tipo: 'password', minimo: 6 }])
  })
  it('llama a la misma ruta de la pantalla, con la contraseña que vino de la tarjeta', () => {
    expect(e().llamada({ nombre: 'Pedro', email: 'pedro@x.co', telefono: '3001112233', password: 'secreta1' })).toEqual({
      method: 'POST', path: '/api/cobradores', body: { nombre: 'Pedro', email: 'pedro@x.co', telefono: '3001112233', password: 'secreta1' },
    })
  })
  it('sin contraseña o corta, no se hace', () => {
    expect(() => e().llamada({ nombre: 'Pedro', email: 'pedro@x.co' })).toThrow(/contraseña/i)
    expect(() => e().llamada({ nombre: 'Pedro', email: 'pedro@x.co', password: '123' })).toThrow(/6/)
  })
  it('la tarjeta dice qué se crea, pide la contraseña y nunca la muestra', () => {
    const t = tarjetaGenerica(e(), { nombre: 'Pedro', email: 'pedro@x.co', telefono: '3001112233', password: 'no-deberia-verse' })
    expect(t.titulo).toBe('Crear cobrador')
    expect(t.pide).toEqual(e().pideEnTarjeta)
    expect(JSON.stringify(t.fields)).toContain('pedro@x.co')
    expect(JSON.stringify(t.fields)).not.toContain('no-deberia-verse')
  })
  it('crear cobradores ya no está en lo que Lucas no hace', () => {
    expect(FUERA_DEL_CATALOGO.map((f) => f.que).join(' ')).not.toMatch(/Crear cobradores/)
    expect(entrada('no_puedo').descripcion).not.toMatch(/crear cobradores/)
  })
})

describe('las piezas que la unen', () => {
  it('la ruta del chat quita de la propuesta lo que se pide en la tarjeta y la manda a la tarjeta del plan', () => {
    const src = leer('app/api/asistente/route.js')
    expect(src).toMatch(/sinLoQuePideLaTarjeta\(/)
    expect(src).toMatch(/!pasos\[0\]\.displayData\?\.pide/)
  })
  it('la tarjeta del plan pide los campos y los suma solo al confirmar', () => {
    const src = leer('components/asistente/PlanCard.jsx')
    expect(src).toMatch(/d\.pide/)
    expect(src).toMatch(/input: \{ \.\.\.p\.input, \.\.\.\(secretos\[k \+ 1\] \?\? \{\}\) \}/)
    expect(src).toMatch(/disabled=\{ocupado \|\| faltaLoDeLaTarjeta\}/)
  })
})

describe('el botón «Informe» muestra los informes, no una frase a medias', () => {
  it('los 6 principales, cada uno una frase completa, y «Otro informe» al final', () => {
    const o = opcionesDeInformes()
    expect(o).toHaveLength(7)
    for (const x of o.slice(0, 6)) expect(x.responde).toMatch(/^Sácame el informe «.+» de este mes$/)
    expect(o.map((x) => x.texto)).toContain('Lo que está en la calle')
    expect(o.at(-1)).toEqual({ texto: 'Otro informe', detalle: 'Te digo cuáles más hay', responde: '¿Qué otros informes me puedes sacar?' })
  })
  it('el botón llama a los informes y ya no deja «Hazme un informe de »', () => {
    const src = leer('components/pantallas/Lucas.jsx')
    expect(src).not.toMatch(/Hazme un informe de /)
    expect(src).toMatch(/id: 'informe'[^\n]*onClick: \(\) => onInformes\?\.\(\)/)
    expect(leer('components/asistente/AsistenteChat.jsx')).toMatch(/onInformes: mostrarInformes/)
  })
})
