// Plan 2026-12-04-lucas-super-empleado, Task 11 (examen final, ronda 1: 72/77).
// Los fallos de plata no escribían mal: preguntaba lo que ya sabía. Anclado en código.
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { ensayarPrestamo } from '@/lib/lucas/crear-prestamo'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')

describe('q08: sin plazo, la receta del negocio', () => {
  it('si el servidor pide el plazo, el modelo oye que lo saque de CÓMO PRESTA ESTE NEGOCIO', async () => {
    const r = await ensayarPrestamo(
      { clienteId: 'cmabc12345', clienteNombre: 'Elsa', montoPrestado: 400000, modoInteres: 'fijo', tasaInteres: 20, frecuencia: 'diario' },
      { hoy: '2026-12-05', llamar: async () => ({ status: 400, json: { error: 'El plazo es requerido' } }) },
    )
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/El plazo es requerido/)
    expect(r.error).toMatch(/CÓMO PRESTA ESTE NEGOCIO/)
  })
})

describe('el prompt del dueño', () => {
  const p = leer('lib/asistente.js')
  it('m05/x04: «préstale» a quien ya debe va en la tarjeta, sin preguntar si es aparte', () => {
    expect(p).toMatch(/NO preguntes si es aparte de otro préstamo activo/)
  })
  it('m03: busca por el nombre antes de pedir cédula o teléfono', () => {
    expect(p).toMatch(/ANTES de pedir cédula o teléfono, busca por el nombre con lookup_client/)
  })
})

describe('f02: «súbelos» con una carga en revisión', () => {
  it('el bloque de la carga le dice qué contestar a «súbelos / cárgalos»', () => {
    expect(leer('app/api/asistente/route.js')).toMatch(/Si dice «súbelos», «cárgalos» o «listo», es ESTA carga/)
  })
})

describe('ronda 2', () => {
  const p = leer('lib/asistente.js')
  const reglas = p.split('\n').filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*') && !l.trim().startsWith('/*'))
  it('m01: el prompt no usa «de una vez» por «enseguida» (se lo enseñaba al modelo) y dice que es el modo unico', () => {
    const usos = reglas.filter((l) => /de una vez/i.test(l))
    expect(usos.every((l) => /modoInteres unico|De una vez \(|Clásico, De una vez/.test(l))).toBe(true)
    expect(p).toMatch(/«de una vez al 10 %» = modoInteres unico/)
  })
  it('a03: un monto de tres cifras para prestar se pregunta («¿500 mil?»)', () => {
    expect(p).toMatch(/pregunta «¿500 mil\?»/)
  })
  it('la pista del plazo no empuja a inventar el de un préstamo del cuaderno', async () => {
    const r = await ensayarPrestamo(
      { clienteId: 'cmabc12345', clienteNombre: 'Elsa', montoPrestado: 400000, modoInteres: 'fijo', tasaInteres: 20, frecuencia: 'diario' },
      { hoy: '2026-12-05', llamar: async () => ({ status: 400, json: { error: 'El plazo es requerido' } }) },
    )
    expect(r.error).toMatch(/si viene del cuaderno, pregúntalo/)
  })
})

describe('liquidación: dos formas, ninguna inventada (Task 19, medido en el espejo)', () => {
  it('la herramienta dice cuál cifra usar y que diga las dos si no hay una del negocio', async () => {
    const { entrada } = await import('@/lib/lucas/catalogo')
    const d = entrada('liquidacion').descripcion
    expect(d).toMatch(/mesCompleto\.restanteHoy/)
    expect(d).toMatch(/proporcional\.restanteHoy/)
    expect(d).toMatch(/porDefecto/)
    expect(d).toMatch(/no la recalcules/)
  })
})

describe('liquidación sin forma del negocio: el resultado lo dice (Task 19)', () => {
  it('sin porDefecto, el consultor añade que no hay una del negocio', async () => {
    const llamar = await import('@/lib/lucas/llamar')
    vi.spyOn(llamar, 'llamarRuta').mockResolvedValue({ status: 200, json: { mesCompleto: { restanteHoy: 544000 }, proporcional: { restanteHoy: 480000 } } })
    const { crearConsultor } = await import('@/lib/lucas/consultar')
    const t = await crearConsultor({ origin: 'http://x', cookie: '', orgId: 'o', db: {} })('liquidacion', { prestamoId: 'cmpre1234567' })
    expect(t).toMatch(/no tiene una forma por defecto/)
  })
})

describe('c06: «¿cuánta plata tengo en caja?» es la cifra del Inicio', () => {
  it('el prompt manda dar primero «Capital en caja» y el desglose después', () => {
    expect(leer('lib/asistente.js')).toMatch(/«¿Cuánta plata tengo\?» o «¿cuánto hay en caja\?» es «Capital en caja» de arriba/)
  })
})
