// Plan 2026-12-04-lucas-super-empleado, Task 3: un plan de varios pasos con una
// sola confirmación; @pasoN usa lo que creó un paso anterior; reintentar no
// repite lo hecho (Review Focus 2) y el cobrador no ejecuta lo del dueño (RF 4).
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { ejecutarPlan, validarPlan, resolverReferencias } from '@/lib/lucas/ejecutar'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const crearYPrestar = [
  { tool: 'create_client', input: { nombre: 'Juan' } },
  { tool: 'create_loan', input: { clienteId: '@paso1', montoPrestado: 500000 } },
]

describe('resolverReferencias', () => {
  it('cambia @pasoN por el id, también dentro de listas', () => {
    expect(resolverReferencias({ clienteId: '@paso1', clienteIds: ['@paso2', 'cx1'], monto: 5 }, { 1: 'a', 2: 'b' }))
      .toEqual({ clienteId: 'a', clienteIds: ['b', 'cx1'], monto: 5 })
  })
})

describe('validarPlan', () => {
  it('un plan bien hecho pasa', () => {
    expect(validarPlan(crearYPrestar, 'owner')).toEqual({ ok: true })
  })
  it('referencia hacia adelante o al mismo paso: no', () => {
    expect(validarPlan([{ tool: 'create_loan', input: { clienteId: '@paso2' } }, { tool: 'create_client', input: {} }], 'owner').ok).toBe(false)
    expect(validarPlan([{ tool: 'create_loan', input: { clienteId: '@paso1' } }], 'owner').ok).toBe(false)
  })
  it('más de 10 pasos: no', () => {
    expect(validarPlan(Array(11).fill({ tool: 'create_client', input: {} }), 'owner').ok).toBe(false)
  })
  it('vacío o herramienta que no existe: no', () => {
    expect(validarPlan([], 'owner').ok).toBe(false)
    expect(validarPlan([{ tool: 'borrar_todo', input: {} }], 'owner').ok).toBe(false)
  })
  it('una consulta no es un paso', () => {
    expect(validarPlan([{ tool: 'cobros_de_hoy', input: {} }], 'owner').ok).toBe(false)
  })
  it('el cobrador no ejecuta lo del dueño aunque el modelo lo invente', () => {
    expect(validarPlan([{ tool: 'create_loan', input: {} }], 'cobrador').ok).toBe(false)
    expect(validarPlan([{ tool: 'register_payment', input: {} }], 'cobrador').ok).toBe(true)
  })
})

describe('ejecutarPlan', () => {
  it('@paso1 se resuelve con el id que devolvió el paso 1', async () => {
    const vistos = []
    const ejecutarPaso = async (tool, input) => { vistos.push([tool, input]); return tool === 'create_client' ? { ok: true, id: 'cli1' } : { ok: true, id: 'pre1' } }
    const r = await ejecutarPlan({ rol: 'owner', ejecutarPaso, pasos: crearYPrestar })
    expect(vistos[1][1].clienteId).toBe('cli1')
    expect(r.resultados.map((x) => [x.paso, x.ok, x.id])).toEqual([[1, true, 'cli1'], [2, true, 'pre1']])
  })

  it('se detiene en el primer fallo y no corre lo que sigue', async () => {
    const llamados = []
    const ejecutarPaso = async (tool) => { llamados.push(tool); return tool === 'create_loan' ? { ok: false, error: 'sin capital' } : { ok: true, id: 'x' } }
    const r = await ejecutarPlan({ rol: 'owner', ejecutarPaso, pasos: [...crearYPrestar, { tool: 'register_expense', input: { monto: 1 } }] })
    expect(llamados).toEqual(['create_client', 'create_loan'])
    expect(r.resultados).toEqual([
      { paso: 1, ok: true, id: 'x' },
      { paso: 2, ok: false, error: 'sin capital' },
      { paso: 3, ok: false, pendiente: true },
    ])
  })

  it('reintento: lo hecho no se repite y @paso1 sigue resolviendo', async () => {
    const llamados = []
    const ejecutarPaso = async (tool, input) => { llamados.push([tool, input.clienteId]); return { ok: true, id: 'pre1' } }
    const r = await ejecutarPlan({ rol: 'owner', hechos: { 1: 'cli1' }, ejecutarPaso, pasos: crearYPrestar })
    expect(llamados).toEqual([['create_loan', 'cli1']])
    expect(r.resultados[0]).toEqual({ paso: 1, ok: true, id: 'cli1', saltado: true })
  })

  it('un plan inválido no ejecuta nada', async () => {
    let n = 0
    const r = await ejecutarPlan({ rol: 'cobrador', ejecutarPaso: async () => { n++; return { ok: true } }, pasos: crearYPrestar })
    expect(n).toBe(0)
    expect(r.error).toBeTruthy()
  })

  it('un paso que revienta cuenta como fallo, no tumba el plan', async () => {
    const r = await ejecutarPlan({ rol: 'owner', ejecutarPaso: async () => { throw new Error('caída') }, pasos: [crearYPrestar[0]] })
    expect(r.resultados[0]).toMatchObject({ paso: 1, ok: false })
  })
})

describe('la ruta de acción', () => {
  const r = leer('app/api/asistente/accion/route.js')
  it('valida el plan con el rol de la sesión y lo ejecuta con ejecutarPlan', () => {
    expect(r).toMatch(/validarPlan\(pasos, rol\)/)
    expect(r).toMatch(/ejecutarPlan\(\{/)
  })
  it('el switch de las 10 de antes se mudó a acciones-legadas', () => {
    expect(r).not.toMatch(/case 'register_payment':/)
    expect(leer('lib/lucas/acciones-legadas.js')).toMatch(/case 'register_payment':/)
  })
})
