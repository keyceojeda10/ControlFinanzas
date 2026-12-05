// Plan 2026-12-04-lucas-super-empleado, Task 4: Lucas consulta varias veces antes
// de contestar y junta las escrituras en un plan; nunca confirma con texto.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { correrBucle } from '@/lib/lucas/bucle'
import { compactar, buscarClienteLegado } from '@/lib/lucas/consultar'
import { tarjetaGenerica } from '@/lib/lucas/tarjeta'
import { entrada } from '@/lib/lucas/catalogo'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const tc = (id, name, input = {}) => ({ id, name, input })

function guionado(respuestas) {
  const llamadas = []
  return {
    llamadas,
    llamarModelo: async (p) => { llamadas.push(p); const r = respuestas.shift() ?? { textContent: '' }; return { textContent: r.textContent ?? '', toolCalls: r.toolCalls ?? [], usage: r.usage } },
  }
}
const base = () => {
  const consultas = []
  const eventos = []
  return {
    consultas, eventos,
    mensajes: [{ role: 'system', content: 's' }, { role: 'user', content: 'u' }],
    ejecutarConsulta: async (nombre, input) => { consultas.push([nombre, input]); return `resultado de ${nombre}` },
    emitir: (e) => eventos.push(e),
    respaldo: async () => null,
  }
}

describe('correrBucle', () => {
  it('consulta → consulta → plan', async () => {
    const b = base()
    const g = guionado([
      { toolCalls: [tc('a', 'buscar_clientes', { buscar: 'Juan' })], usage: { prompt_tokens: 100, completion_tokens: 10 } },
      { toolCalls: [tc('b', 'cobros_de_hoy')], usage: { prompt_tokens: 120, completion_tokens: 5 } },
      { toolCalls: [tc('c', 'register_payment', { prestamoId: 'p', monto: 20000 })], usage: { prompt_tokens: 150, completion_tokens: 20 } },
    ])
    const r = await correrBucle({ ...b, llamarModelo: g.llamarModelo })
    expect(r.tipo).toBe('plan')
    expect(r.pasos).toEqual([{ tool: 'register_payment', input: { prestamoId: 'p', monto: 20000 } }])
    // 4.ª vuelta: después de anotar el paso, el modelo puede seguir; aquí ya no pide nada.
    expect(r.meta.vueltas).toBe(4)
    expect(r.meta.herramientas).toEqual(['buscar_clientes', 'cobros_de_hoy', 'register_payment'])
    expect(r.meta.usage).toEqual({ entrada: 370, salida: 35 })
    expect(b.consultas.map((c) => c[0])).toEqual(['buscar_clientes', 'cobros_de_hoy'])
    // El modelo vio el resultado de cada consulta como mensaje `tool`.
    const tercera = g.llamadas[2].mensajes
    expect(tercera.filter((m) => m.role === 'tool').map((m) => m.content)).toEqual(['resultado de buscar_clientes', 'resultado de cobros_de_hoy'])
    expect(tercera.find((m) => m.role === 'assistant' && m.tool_calls)?.tool_calls[0]).toMatchObject({ id: 'a', type: 'function', function: { name: 'buscar_clientes' } })
  })

  it('varias escrituras en una vuelta = un plan con todas, en orden', async () => {
    const b = base()
    const g = guionado([{ toolCalls: [tc('a', 'create_client', { nombre: 'Juan' }), tc('b', 'create_loan', { clienteId: '@paso1' })] }])
    const r = await correrBucle({ ...b, llamarModelo: g.llamarModelo })
    expect(r.pasos.map((p) => p.tool)).toEqual(['create_client', 'create_loan'])
  })

  it('consulta y escritura en la misma vuelta: la consulta se ejecuta y queda nombrada', async () => {
    const b = base()
    const g = guionado([{ toolCalls: [tc('a', 'buscar_clientes', { buscar: 'Ana' }), tc('b', 'register_expense', { monto: 5 })] }])
    const r = await correrBucle({ ...b, llamarModelo: g.llamarModelo })
    expect(r.tipo).toBe('plan')
    expect(r.consultasDeLaVuelta).toEqual(['buscar_clientes'])
    expect(b.consultas).toHaveLength(1)
  })

  it('escrituras en vueltas seguidas = UN plan con todas (DeepSeek pide de a una)', async () => {
    const b = base()
    const g = guionado([
      { toolCalls: [tc('a', 'create_client', { nombre: 'Camilo' })] },
      { toolCalls: [tc('b', 'create_loan', { clienteId: '@paso1', montoPrestado: 400000 })] },
      { textContent: 'Listo, te dejo la tarjeta.' },
    ])
    const r = await correrBucle({ ...b, llamarModelo: g.llamarModelo })
    expect(r.tipo).toBe('plan')
    expect(r.pasos).toEqual([
      { tool: 'create_client', input: { nombre: 'Camilo' } },
      { tool: 'create_loan', input: { clienteId: '@paso1', montoPrestado: 400000 } },
    ])
    // El modelo supo que su escritura quedó como paso 1 y cómo citarla.
    const vista = g.llamadas[1].mensajes.at(-1)
    expect(vista).toMatchObject({ role: 'tool', tool_call_id: 'a' })
    expect(vista.content).toMatch(/paso 1/)
    expect(vista.content).toMatch(/"@paso1"/)
    expect(b.consultas).toHaveLength(0)
  })

  it('dos escrituras en una vuelta quedan como pasos 1 y 2 y la siguiente es el 3', async () => {
    const b = base()
    const g = guionado([
      { toolCalls: [tc('a', 'register_payment', { monto: 1 }), tc('b', 'register_payment', { monto: 2 })] },
      { toolCalls: [tc('c', 'register_expense', { monto: 3 })] },
    ])
    const r = await correrBucle({ ...b, llamarModelo: g.llamarModelo })
    expect(r.pasos.map((p) => p.input.monto)).toEqual([1, 2, 3])
    expect(g.llamadas[1].mensajes.filter((m) => m.role === 'tool').map((m) => m.content.match(/paso (\d+)/)[1])).toEqual(['1', '2'])
  })

  it('con escrituras en todas las vueltas, al tope devuelve el plan sin otra llamada', async () => {
    const b = base()
    const g = guionado(Array.from({ length: 5 }, (_, k) => ({ toolCalls: [tc(`w${k}`, 'register_expense', { monto: k })] })))
    const r = await correrBucle({ ...b, llamarModelo: g.llamarModelo })
    expect(r.tipo).toBe('plan')
    expect(r.pasos).toHaveLength(5)
    expect(g.llamadas).toHaveLength(5)
  })

  it('una herramienta que no existe vuelve al modelo como error, no como tarjeta', async () => {
    const b = base()
    const g = guionado([{ toolCalls: [tc('a', 'borrar_todo')] }, { textContent: 'Eso no lo puedo hacer.' }])
    const r = await correrBucle({ ...b, llamarModelo: g.llamarModelo })
    expect(r).toMatchObject({ tipo: 'texto', texto: 'Eso no lo puedo hacer.' })
    expect(g.llamadas[1].mensajes.at(-1)).toMatchObject({ role: 'tool', content: expect.stringMatching(/no existe/) })
  })

  it('a la 5.ª vuelta solo de consultas, pide texto con tool_choice none', async () => {
    const b = base()
    const g = guionado([...Array(5).fill(0).map((_, k) => ({ toolCalls: [tc(`t${k}`, 'cobros_de_hoy')] })), { textContent: 'Te faltan 3.' }])
    const r = await correrBucle({ ...b, llamarModelo: g.llamarModelo })
    expect(g.llamadas).toHaveLength(6)
    expect(g.llamadas[5].tool_choice).toBe('none')
    expect(r).toMatchObject({ tipo: 'texto', texto: 'Te faltan 3.' })
  })

  it('texto vacío: reintenta con tool_choice none y luego el respaldo', async () => {
    const b = base()
    const g = guionado([{ textContent: '' }, { textContent: '' }])
    const r = await correrBucle({ ...b, llamarModelo: g.llamarModelo, respaldo: async () => ({ textContent: 'Del respaldo.', toolCalls: [] }) })
    expect(g.llamadas[1].tool_choice).toBe('none')
    expect(r.texto).toBe('Del respaldo.')
  })

  it('sin nada de nadie: pide que lo repita', async () => {
    const b = base()
    const r = await correrBucle({ ...b, llamarModelo: guionado([]).llamarModelo })
    expect(r.texto).toBe('No entendí bien, ¿puedes repetirlo de otra forma?')
  })

  it('texto que suena a «listo, registré» sin plan no se entrega tal cual', async () => {
    const b = base()
    const r = await correrBucle({ ...b, llamarModelo: guionado([{ textContent: 'Listo, registré el pago de Juan.' }]).llamarModelo })
    expect(r.texto).toMatch(/^Para registrar esto necesito que confirmes/)
  })

  it('«la lista» o «está listo para renovar» no es confirmar nada', async () => {
    for (const t of ['¿Quieres que lo registre por $20.000?', 'Aquí está la lista de los 18 en mora.', 'El préstamo de Ana está listo para renovar.', 'Cobrado hoy: $96.000. Ya hecho el 46 %.']) {
      const r = await correrBucle({ ...base(), llamarModelo: guionado([{ textContent: t }]).llamarModelo })
      expect(r.texto).toBe(t)
    }
  })

  it('una pregunta normal pasa tal cual', async () => {
    const b = base()
    const r = await correrBucle({ ...b, llamarModelo: guionado([{ textContent: '¿A cuál de los dos Juan?' }]).llamarModelo })
    expect(r.texto).toBe('¿A cuál de los dos Juan?')
  })

  it('emite un estado legible por cada consulta', async () => {
    const b = base()
    await correrBucle({ ...b, llamarModelo: guionado([{ toolCalls: [tc('a', 'clientes_en_mora')] }, { textContent: 'ok' }]).llamarModelo })
    expect(b.eventos.filter((e) => e.type === 'status').map((e) => e.text)).toContain('Mirando la mora...')
  })
})

describe('compactar', () => {
  it('quita lo que no sirve para contestar y recorta listas largas', () => {
    const t = compactar({ latitud: 1, longitud: 2, fotoUrl: 'x', organizationId: 'o', a: null, pagoHoy: false, lista: Array.from({ length: 40 }, (_, k) => ({ k })) })
    const j = JSON.parse(t)
    expect(j).not.toHaveProperty('latitud')
    expect(j).not.toHaveProperty('fotoUrl')
    expect(j).not.toHaveProperty('a')
    expect(j.pagoHoy).toBe(false)
    expect(j.lista).toHaveLength(31)
    expect(j.lista[30]).toBe('… y 10 más')
  })
  it('nunca pasa de 12.000 caracteres', () => {
    const grande = { filas: Array.from({ length: 30 }, (_, k) => ({ k, texto: 'x'.repeat(800) })) }
    expect(compactar(grande).length).toBeLessThanOrEqual(12000)
  })
})

describe('buscarClienteLegado', () => {
  const db = (clientes) => ({ cliente: { findMany: async () => clientes } })
  const c = (id, nombre) => ({ id, nombre, cedula: id, prestamos: [] })
  it('«Juan Pérez» no trae a Juan Camilo Rojas si hay un Juan Pérez', async () => {
    const t = await buscarClienteLegado(db([c('c1aaaaaa', 'Juan Pérez'), c('c2aaaaaa', 'Juan Camilo Rojas')]), 'o', 'juan perez')
    expect(t).toContain('Juan Pérez')
    expect(t).not.toContain('Juan Camilo')
  })
  it('«Juan» solo sigue trayendo a los dos', async () => {
    const t = await buscarClienteLegado(db([c('c1aaaaaa', 'Juan Pérez'), c('c2aaaaaa', 'Juan Camilo Rojas')]), 'o', 'Juan')
    expect(t).toContain('Juan Pérez')
    expect(t).toContain('Juan Camilo')
  })
  it('si nadie tiene todas las palabras, devuelve lo que encontró', async () => {
    const t = await buscarClienteLegado(db([c('c1aaaaaa', 'Juan Pérez'), c('c2aaaaaa', 'Juan Camilo Rojas')]), 'o', 'Juan Gómez')
    expect(t).toContain('Juan Pérez')
    expect(t).toContain('Juan Camilo')
  })
})

describe('tarjetaGenerica', () => {
  it('nombra la acción y no enseña ids', () => {
    const d = tarjetaGenerica(entrada('anular_pago'), { pagoId: 'cx9abcdef', clienteNombre: 'Ana', monto: 20000 })
    expect(d.titulo).toBe('Anular pago')
    expect(d.fields).toEqual([{ label: 'Cliente', value: 'Ana' }, { label: 'Monto', value: '$20.000' }])
  })
})

describe('la ruta del chat', () => {
  const r = leer('app/api/asistente/route.js')
  it('usa correrBucle con las herramientas del catálogo y ya no lee toolCalls[0]', () => {
    expect(r).toMatch(/correrBucle\(/)
    expect(r).toMatch(/herramientasPara\(isOwner \? 'owner' : 'cobrador'\)/)
    expect(r).not.toMatch(/toolCalls\[0\]/)
  })
  it('20 mensajes de memoria y 1500/800 de salida', () => {
    expect(r).toMatch(/history\.slice\(-20\)/)
    expect(r).toMatch(/max_tokens: isOwner \? 1500 : 800/)
  })
  it('pide el uso de tokens al stream', () => {
    expect(r).toMatch(/stream_options: \{ include_usage: true \}/)
  })
  it('un plan de varios pasos sale como action_plan', () => {
    expect(r).toMatch(/type: 'action_plan'/)
  })
})

describe('dos clientes con el mismo nombre: no se escoge uno a ciegas (Task 18)', () => {
  const DOS = 'Juan Pérez (cédula: 123, cuota: $16.000, saldo: $480.000 [pid:cmpidjuanp001]) [id:cmidjuanp0001] | Juan Camilo Rojas (cédula: 987, cuota: $10.000, saldo: $200.000 [pid:cmpidjuanc001]) [id:cmidjuanc0001]'
  it('un pago a uno de los dos que salieron en la misma búsqueda no entra al plan', async () => {
    const b = base()
    b.ejecutarConsulta = async (nombre) => (nombre === 'lookup_client' ? DOS : 'ok')
    const g = guionado([
      { toolCalls: [tc('a', 'lookup_client', { buscar: 'Juan' })] },
      { toolCalls: [tc('b', 'register_payment', { prestamoId: 'cmpidjuanp001', monto: 20000 })] },
      { textContent: '¿Cuál Juan?' },
    ])
    const r = await correrBucle({ ...b, llamarModelo: g.llamarModelo })
    expect(r.tipo).toBe('texto')
    expect(r.meta.rechazos[0].error).toMatch(/varios clientes/)
  })
  it('con un solo resultado, el pago sigue como siempre', async () => {
    const b = base()
    b.ejecutarConsulta = async (nombre) => (nombre === 'lookup_client' ? DOS.split(' | ')[0] : 'ok')
    const g = guionado([
      { toolCalls: [tc('a', 'lookup_client', { buscar: 'Juan Pérez' })] },
      { toolCalls: [tc('b', 'register_payment', { prestamoId: 'cmpidjuanp001', monto: 20000 })] },
    ])
    const r = await correrBucle({ ...b, llamarModelo: g.llamarModelo })
    expect(r.tipo).toBe('plan')
  })
})
