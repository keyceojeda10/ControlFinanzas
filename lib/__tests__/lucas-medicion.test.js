// Plan 2026-12-04-lucas-super-empleado, Task 8: medir qué se le pide a Lucas,
// qué hace y qué no sabe hacer. Sin esto no hay cómo saber si sirve.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { metaDelMensaje, metaDeLaAccion } from '@/lib/lucas/medir'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')

describe('metaDelMensaje', () => {
  it('lleva rol, plan, vueltas, herramientas, tokens y modelo', () => {
    const m = metaDelMensaje({ rol: 'owner', plan: 'growth', enPrueba: false, modelo: 'deepseek-v4-pro',
      meta: { vueltas: 3, herramientas: ['lookup_client', 'register_payment'], usage: { entrada: 900, salida: 40 }, rechazos: [{ tool: 'crear_prestamo', error: 'x' }] } })
    expect(m).toEqual({ rol: 'owner', plan: 'growth', enPrueba: false, vueltas: 3, herramientas: ['lookup_client', 'register_payment'], tokensEntrada: 900, tokensSalida: 40, rechazos: 1, modelo: 'deepseek-v4-pro' })
  })
  it('sin uso de tokens: null, no 0 (no es lo mismo «no gastó» que «no sé»)', () => {
    const m = metaDelMensaje({ rol: 'cobrador', plan: 'starter', enPrueba: true, modelo: 'x', meta: { vueltas: 1, herramientas: [] } })
    expect(m.tokensEntrada).toBeNull()
    expect(m.tokensSalida).toBeNull()
    expect(m.rechazos).toBe(0)
  })
  it('sin meta (el stream se cortó): vueltas 0 y nada inventado', () => {
    expect(metaDelMensaje({ rol: 'owner', plan: 'growth', enPrueba: false, modelo: 'x' })).toMatchObject({ vueltas: 0, herramientas: [], tokensEntrada: null })
  })
})

describe('metaDeLaAccion', () => {
  const HOY = '2026-12-05'
  it('un plan que salió entero', () => {
    const m = metaDeLaAccion({
      pasos: [{ tool: 'create_client', input: {} }, { tool: 'crear_prestamo', input: { fechaInicio: '2026-10-01', yaAbonado: 200000 } }, { tool: 'crear_prestamo', input: { fechaInicio: HOY } }],
      resultados: [{ paso: 1, ok: true }, { paso: 2, ok: true }, { paso: 3, ok: true }], hoy: HOY,
    })
    expect(m).toEqual({ pasos: ['create_client', 'crear_prestamo', 'crear_prestamo'], ok: true, falloEn: null, cuaderno: 1 })
  })
  it('falló en el paso 2', () => {
    const m = metaDeLaAccion({ pasos: [{ tool: 'a', input: {} }, { tool: 'b', input: {} }], resultados: [{ paso: 1, ok: true }, { paso: 2, ok: false, error: 'x' }], hoy: HOY })
    expect(m).toMatchObject({ ok: false, falloEn: 2, cuaderno: 0 })
  })
})

describe('las rutas anotan', () => {
  it('el chat completa la fila del mensaje y anota lo que Lucas no sabe hacer', () => {
    const r = leer('app/api/asistente/route.js')
    expect(r).toMatch(/metaDelMensaje\(/)
    expect(r).toMatch(/evento\.update\(\{ where: \{ id: mensajeAnotado\.id \}/)
    expect(r).toMatch(/evento: 'lucas_no_puede'/)
  })
  it('la acción anota cada plan o acción confirmada', () => {
    const r = leer('app/api/asistente/accion/route.js')
    expect(r).toMatch(/evento: 'lucas_accion'/)
    expect(r).toMatch(/metaDeLaAccion\(/)
  })
})

/* Task 8 (espejo): «Cámbiame al plan» se contestaba bien pero sin llamar
   no_puedo, y entonces no quedaba anotado lo que Lucas no sabe hacer. */
describe('el prompt pide no_puedo SIEMPRE', () => {
  it('la regla lo exige y dice para qué', () => {
    const src = readFileSync(resolve(__dirname, '../..', 'lib/asistente.js'), 'utf8')
    expect(src).toMatch(/SIEMPRE llama no_puedo[^\n]*queda anotado/)
  })
})
