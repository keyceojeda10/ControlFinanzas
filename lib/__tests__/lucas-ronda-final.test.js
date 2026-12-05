// Plan 2026-12-04-lucas-super-empleado, Task 11 (examen final, ronda 1: 72/77).
// Los fallos de plata no escribían mal: preguntaba lo que ya sabía. Anclado en código.
import { describe, it, expect } from 'vitest'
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
