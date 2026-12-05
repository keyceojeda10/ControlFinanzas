// Plan 2026-12-04-lucas-super-empleado, Task 7: Lucas crea los préstamos como
// presta ESE negocio. Conteo de producción (4 dic 2026, 60 días): 31 % de los
// préstamos no son «fijo» y 65 negocios mezclan modos; Lucas mandaba 6 campos y
// el servidor ponía «fijo» a todos.
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

vi.mock('@/lib/prisma', () => ({ prisma: {} }))

import { recetasDe } from '@/lib/lucas/como-presta'
import { fechaDelPrestamo, cuerpoDePrestamo, tarjetaDePrestamo, ensayarPrestamo } from '@/lib/lucas/crear-prestamo'
import { entrada, herramientasPara } from '@/lib/lucas/catalogo'
import { correrBucle } from '@/lib/lucas/bucle'
import { buildSystemPrompt } from '@/lib/asistente'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const HOY = '2026-12-05'
const p = (modoInteres, tasaInteres, frecuencia, diasPlazo, extra = {}) => ({ modoInteres, tasaInteres, frecuencia, diasPlazo, seguro: false, sinPlazo: false, ...extra })

describe('recetasDe — cómo presta el negocio', () => {
  it('80 % igual: esa es su receta y no mezcla', () => {
    const r = recetasDe([...Array(8).fill(p('fijo', 20, 'diario', 30)), p('unico', 10, 'mensual', 30), p('unico', 10, 'mensual', 30)])
    expect(r.mezcla).toBe(false)
    expect(r.recetas[0]).toMatchObject({ modo: 'fijo', tasa: 20, frecuencia: 'diario', diasPlazo: 30, veces: 8, pct: 80 })
    expect(r.recetas).toHaveLength(2)
  })
  it('mitad y mitad: mezcla', () => {
    const r = recetasDe([...Array(5).fill(p('fijo', 20, 'diario', 30)), ...Array(5).fill(p('unico', 10, 'mensual', 30))])
    expect(r.mezcla).toBe(true)
  })
  it('máximo tres recetas, de la más usada a la menos', () => {
    const r = recetasDe([p('fijo', 20, 'diario', 30), p('fijo', 20, 'diario', 30), p('saldo', 5, 'mensual', 180), p('manual', 0, 'semanal', 60), p('unico', 10, 'mensual', 30)])
    expect(r.recetas).toHaveLength(3)
    expect(r.recetas[0].veces).toBe(2)
  })
  it('sin préstamos: nada que decir', () => {
    expect(recetasDe([])).toEqual({ recetas: [], mezcla: false, total: 0 })
  })
})

describe('fechaDelPrestamo', () => {
  it('acepta hoy, hace 180 y hace 730 días, sin recortar', () => {
    expect(fechaDelPrestamo(HOY, HOY)).toEqual({ ok: true, fecha: HOY })
    expect(fechaDelPrestamo('2026-06-08', HOY)).toEqual({ ok: true, fecha: '2026-06-08' })
    expect(fechaDelPrestamo('2024-12-05', HOY).ok).toBe(true)
  })
  it('rechaza mañana, hace 731 días y lo que no es fecha', () => {
    expect(fechaDelPrestamo('2026-12-06', HOY).ok).toBe(false)
    expect(fechaDelPrestamo('2024-12-04', HOY).ok).toBe(false)
    expect(fechaDelPrestamo('ayer', HOY).ok).toBe(false)
  })
  it('sin fecha: hoy', () => {
    expect(fechaDelPrestamo(undefined, HOY)).toEqual({ ok: true, fecha: HOY })
  })
})

describe('cuerpoDePrestamo — lo mismo que manda el formulario', () => {
  const base = { clienteId: 'c1aaaaaa', montoPrestado: 300000, tasaInteres: 20, diasPlazo: 30, frecuencia: 'diario', modoInteres: 'fijo' }
  it('siempre idempotente, con el modo y la fecha', () => {
    expect(cuerpoDePrestamo(base, HOY)).toMatchObject({ idempotente: true, modoInteres: 'fijo', fechaInicio: HOY, metodoPago: 'efectivo' })
  })
  it('modo que no existe → error, no «fijo» callado', () => {
    expect(() => cuerpoDePrestamo({ ...base, modoInteres: 'raro' }, HOY)).toThrow(/modo/i)
  })
  it('día de cobro solo donde aplica', () => {
    expect(cuerpoDePrestamo({ ...base, frecuencia: 'semanal', diaCobroSemana: 1 }, HOY).diaCobroSemana).toBe(1)
    expect(cuerpoDePrestamo({ ...base, frecuencia: 'diario', diaCobroSemana: 1 }, HOY)).not.toHaveProperty('diaCobroSemana')
    expect(cuerpoDePrestamo({ ...base, frecuencia: 'mensual', diaCobroMes: 15 }, HOY).diaCobroMes).toBe(15)
    expect(cuerpoDePrestamo({ ...base, frecuencia: 'semanal', diaCobroMes: 15 }, HOY)).not.toHaveProperty('diaCobroMes')
  })
  it('cuota a mano solo en manual y saldo; interés adelantado solo en globo con plazo', () => {
    expect(cuerpoDePrestamo({ ...base, modoInteres: 'manual', cuotaManual: 15000 }, HOY).cuotaManual).toBe(15000)
    expect(cuerpoDePrestamo({ ...base, cuotaManual: 15000 }, HOY)).not.toHaveProperty('cuotaManual')
    expect(cuerpoDePrestamo({ ...base, modoInteres: 'solo_interes', interesAdelantado: true }, HOY).interesAdelantado).toBe(true)
    expect(cuerpoDePrestamo({ ...base, modoInteres: 'solo_interes', sinPlazo: true, interesAdelantado: true }, HOY)).not.toHaveProperty('interesAdelantado')
  })
  it('abierto = globo sin plazo', () => {
    const c = cuerpoDePrestamo({ ...base, modoInteres: 'solo_interes', sinPlazo: true, diasPlazo: undefined }, HOY)
    expect(c).toMatchObject({ sinPlazo: true, modoInteres: 'solo_interes' })
    expect(cuerpoDePrestamo({ ...base, sinPlazo: true }, HOY)).not.toHaveProperty('sinPlazo')
  })
  it('seguro solo con monto', () => {
    expect(cuerpoDePrestamo({ ...base, seguro: true, montoSeguro: 15000 }, HOY)).toMatchObject({ seguro: true, montoSeguro: 15000 })
    expect(cuerpoDePrestamo({ ...base, seguro: true }, HOY)).not.toHaveProperty('seguro')
  })
  it('la plata sale de la cuenta que nombró', () => {
    expect(cuerpoDePrestamo({ ...base, metodoPagoId: 'mpnequi1' }, HOY)).toMatchObject({ metodoPago: 'transferencia', metodoPagoId: 'mpnequi1' })
  })
  it('del cuaderno: ya estaba en la calle, con lo abonado, la fecha real y sin desembolso de hoy', () => {
    const c = cuerpoDePrestamo({ ...base, fechaInicio: '2026-06-08', yaAbonado: 300000, metodoPagoId: 'mpnequi1' }, HOY)
    expect(c).toMatchObject({ yaEstabaEnLaCalle: true, yaAbonado: 300000, fechaInicio: '2026-06-08' })
    expect(c).not.toHaveProperty('metodoPago')
    expect(c).not.toHaveProperty('metodoPagoId')
  })
  it('fecha pasada sin abonos también ya estaba en la calle', () => {
    expect(cuerpoDePrestamo({ ...base, fechaInicio: '2026-12-01' }, HOY).yaEstabaEnLaCalle).toBe(true)
  })
  it('fecha imposible → error', () => {
    expect(() => cuerpoDePrestamo({ ...base, fechaInicio: '2026-12-09' }, HOY)).toThrow(/futur/i)
  })
})

describe('tarjetaDePrestamo — en palabras, con las cifras del servidor', () => {
  const ensayo = { totalAPagar: 360000, cuotaDiaria: 12000, numPeriodos: 30, fechaFin: '2027-01-04T05:00:00.000Z' }
  const campo = (d, label) => d.fields.find((f) => f.label === label)?.value
  it('nombra el modo y lo que significa el %', () => {
    const d = tarjetaDePrestamo({ clienteNombre: 'Lina', montoPrestado: 300000, tasaInteres: 20, diasPlazo: 30, frecuencia: 'diario', modoInteres: 'unico' }, ensayo, HOY)
    expect(d.titulo).toBe('Crear préstamo')
    expect(campo(d, 'Modo')).toBe('De una vez')
    expect(campo(d, 'Interés')).toBe('20 % de todo el préstamo')
    expect(campo(d, 'Total a pagar')).toBe('$360.000')
    expect(campo(d, 'Cuota')).toBe('$12.000 diaria')
    expect(campo(d, 'Sale de')).toBe('Efectivo')
  })
  it('del cuaderno: lo dice, con lo ya pagado y sin sacar plata hoy', () => {
    const d = tarjetaDePrestamo({ clienteNombre: 'Ana', montoPrestado: 500000, tasaInteres: 20, diasPlazo: 30, frecuencia: 'diario', modoInteres: 'fijo', fechaInicio: '2026-06-08', yaAbonado: 300000 }, ensayo, HOY)
    expect(d.titulo).toBe('Préstamo del cuaderno')
    expect(campo(d, 'Ya pagó')).toBe('$300.000')
    expect(campo(d, 'Sale de')).toMatch(/no sale plata hoy/i)
  })
  it('día de cobro y cuenta con su nombre', () => {
    const d = tarjetaDePrestamo({ clienteNombre: 'Ana', montoPrestado: 500000, tasaInteres: 10, diasPlazo: 60, frecuencia: 'semanal', diaCobroSemana: 1, modoInteres: 'fijo', metodoPagoId: 'x', cuentaNombre: 'Nequi' }, ensayo, HOY)
    expect(campo(d, 'Día de cobro')).toBe('Los lunes')
    expect(campo(d, 'Sale de')).toBe('Nequi')
  })
  it('sin ensayo no inventa cifras', () => {
    const d = tarjetaDePrestamo({ clienteNombre: 'Ana', montoPrestado: 500000, tasaInteres: 10, diasPlazo: 60, frecuencia: 'semanal', modoInteres: 'fijo' }, null, HOY)
    expect(campo(d, 'Total a pagar')).toBeUndefined()
  })
})

describe('ensayarPrestamo', () => {
  const base = { clienteId: '@paso1', clienteNombre: 'Ana', montoPrestado: 300000, tasaInteres: 20, diasPlazo: 30, frecuencia: 'diario', modoInteres: 'unico' }
  it('pide el ensayo con el mismo cuerpo, sin idempotente y con soloCalcular', async () => {
    let pedido
    const r = await ensayarPrestamo(base, { hoy: HOY, llamar: async (req) => { pedido = req; return { status: 200, json: { soloCalculo: true, totalAPagar: 360000 } } } })
    expect(pedido).toMatchObject({ method: 'POST', path: '/api/prestamos', body: { soloCalcular: true, idempotente: false, modoInteres: 'unico', clienteId: '@paso1' } })
    expect(r).toEqual({ ok: true, ensayo: { soloCalculo: true, totalAPagar: 360000 } })
  })
  it('lo que el servidor rechaza vuelve como error', async () => {
    const r = await ensayarPrestamo(base, { hoy: HOY, llamar: async () => ({ status: 400, json: { error: 'Esa cuota no alcanza.' } }) })
    expect(r).toEqual({ ok: false, error: 'Esa cuota no alcanza.' })
  })
  it('un cuerpo imposible no llega al servidor', async () => {
    let llamado = false
    const r = await ensayarPrestamo({ ...base, fechaInicio: '2027-01-01' }, { hoy: HOY, llamar: async () => { llamado = true; return { status: 200, json: {} } } })
    expect(r.ok).toBe(false)
    expect(llamado).toBe(false)
  })
})

describe('el servidor ensaya sin escribir', () => {
  const r = leer('app/api/prestamos/route.js')
  it('soloCalcular responde ANTES de la primera escritura', () => {
    const ensayo = r.indexOf('if (body.soloCalcular === true) {')
    expect(ensayo).toBeGreaterThan(0)
    expect(ensayo).toBeLessThan(r.indexOf('await asegurarCapital(prisma, organizationId)'))
    expect(ensayo).toBeGreaterThan(r.indexOf('const { totalAPagar, cuotaDiaria, fechaFin: fechaFinCalc } = calc'))
  })
  it('con un cliente que crea el mismo plan (@pasoN) ensaya igual', () => {
    expect(r).toMatch(/esClienteDeEnsayo/)
  })
})

describe('la ruta del chat', () => {
  const r = leer('app/api/asistente/route.js')
  it('ensaya crear_prestamo y su tarjeta sale de tarjetaDePrestamo con el ensayo', () => {
    expect(r).toMatch(/ensayarPrestamo\(/)
    expect(r).toMatch(/tarjetaDePrestamo\(p\.input, p\.ensayo, hoyNegocio\)/)
  })
  it('un préstamo del cuaderno, aunque sea uno solo, va a la tarjeta del plan', () => {
    expect(r).toMatch(/pasos\.length === 1 && !pasos\[0\]\.delCuaderno/)
  })
})

describe('catálogo', () => {
  it('crear_prestamo es del dueño y manda el cuerpo completo', () => {
    const e = entrada('crear_prestamo')
    expect(e).toMatchObject({ tipo: 'accion' })
    const ll = e.llamada({ clienteId: 'c1aaaaaa', montoPrestado: 1000, tasaInteres: 20, diasPlazo: 30, frecuencia: 'diario', modoInteres: 'unico', fechaInicio: '2026-12-01' })
    expect(ll).toMatchObject({ method: 'POST', path: '/api/prestamos' })
    expect(ll.body).toMatchObject({ idempotente: true, modoInteres: 'unico' })
  })
  it('el dueño ya no ve create_loan; el cobrador no crea préstamos', () => {
    const duenio = herramientasPara('owner').map((t) => t.function.name)
    expect(duenio).toContain('crear_prestamo')
    expect(duenio).not.toContain('create_loan')
    expect(herramientasPara('cobrador').map((t) => t.function.name)).not.toContain('crear_prestamo')
  })
})

describe('el bucle ensaya cada escritura que se puede ensayar', () => {
  const tc = (id, name, input = {}) => ({ id, name, input })
  it('si el ensayo falla, el modelo lo ve y el paso no entra al plan', async () => {
    const respuestas = [
      { toolCalls: [tc('a', 'crear_prestamo', { montoPrestado: 1 })] },
      { textContent: '¿La cuota de cuánto?' },
    ]
    const vistas = []
    const r = await correrBucle({
      mensajes: [{ role: 'user', content: 'u' }],
      llamarModelo: async (x) => { vistas.push(x.mensajes); const s = respuestas.shift() ?? {}; return { textContent: s.textContent ?? '', toolCalls: s.toolCalls ?? [] } },
      ejecutarConsulta: async () => '',
      ensayar: async () => ({ ok: false, error: 'Esa cuota no alcanza a cubrir el interés.' }),
    })
    expect(r).toMatchObject({ tipo: 'texto', texto: '¿La cuota de cuánto?' })
    expect(vistas[1].at(-1).content).toMatch(/no alcanza/)
  })
  it('si un ensayo se rechazó y el modelo termina preguntando, sale la pregunta (no un plan cojo)', async () => {
    const respuestas = [
      { toolCalls: [tc('a', 'create_client', { nombre: 'Rubén' }), tc('b', 'crear_prestamo', { clienteId: '@paso1' })] },
      { textContent: '¿A cuántos días se lo prestaste?' },
    ]
    const r = await correrBucle({
      mensajes: [{ role: 'user', content: 'u' }],
      llamarModelo: async () => { const s = respuestas.shift() ?? {}; return { textContent: s.textContent ?? '', toolCalls: s.toolCalls ?? [] } },
      ejecutarConsulta: async () => '',
      ensayar: async (n) => (n === 'crear_prestamo' ? { ok: false, error: 'El plazo es requerido' } : null),
    })
    expect(r).toMatchObject({ tipo: 'texto', texto: '¿A cuántos días se lo prestaste?' })
    expect(r.meta.rechazos).toEqual([{ tool: 'crear_prestamo', error: 'El plazo es requerido' }])
  })
  it('si el ensayo sale, el paso lleva lo que calculó el servidor', async () => {
    const respuestas = [{ toolCalls: [tc('a', 'crear_prestamo', { montoPrestado: 1 })] }]
    const r = await correrBucle({
      mensajes: [{ role: 'user', content: 'u' }],
      llamarModelo: async () => { const s = respuestas.shift() ?? {}; return { textContent: '', toolCalls: s.toolCalls ?? [] } },
      ejecutarConsulta: async () => '',
      ensayar: async () => ({ ok: true, ensayo: { totalAPagar: 9 } }),
    })
    expect(r.pasos[0]).toMatchObject({ tool: 'crear_prestamo', ensayo: { totalAPagar: 9 } })
  })
})

describe('el prompt sabe cómo presta el negocio', () => {
  it('pinta sus recetas y si mezcla', () => {
    const kpis = { clientesActivos: 1, clientesMora: 0, pctMora: 0, carteraActiva: 0, saldoPorCobrar: 0, capitalEnCalle: 0, capitalDisponible: 0, esperadoHoy: 0, clientesConCobroHoy: 0, clientesCobradosHoy: 0, cobroHoy: 0, cobrosHoyCount: 0, cobroMes: 0, interesGanadoMes: 0, gastosMes: 0, gananciaMes: 0 }
    const ctx = {
      org: { nombre: 'N', country: 'co', plan: 'growth' }, fechaHoy: HOY, kpis, hoy: { faltan: { cuantos: 0, monto: 0, lista: [] }, porCobrador: [] },
      cobradores: [], moraUrgente: [], alertas: {}, tendencia7d: [], rotulos7d: [], cierresCaja: [], gastosDetalle: [], suscripcion: {}, memorias: [],
      ganancias: { interesesYaCobrados: 0, interesesPorCobrar: 0, gananciaTotal: 0, interesesHistoricosRealizados: 0, gananciaTotalAcumulada: 0 },
      comoPresta: { total: 10, mezcla: true, recetas: [{ modo: 'fijo', tasa: 20, frecuencia: 'diario', diasPlazo: 30, seguro: false, sinPlazo: false, veces: 5, pct: 50 }, { modo: 'unico', tasa: 10, frecuencia: 'mensual', diasPlazo: 30, seguro: false, sinPlazo: false, veces: 5, pct: 50 }] },
    }
    const t = buildSystemPrompt(ctx)
    expect(t).toMatch(/CÓMO PRESTA ESTE NEGOCIO/)
    expect(t).toMatch(/Clásico, 20 % mensual, cobro diario, 30 días — 50 %/)
    expect(t).toMatch(/De una vez/)
    expect(t).toMatch(/MEZCLA/)
  })
})

/* Task 7 (examen c08): `ver_gastos` prometía «semana» y /api/gastos solo sabía
   «mes»; con semana caía a «hoy» y Lucas decía «no tienes gastos». */
describe('ver_gastos de la semana', () => {
  it('semana = los últimos 7 días con hoy, en fechas que pone el código', () => {
    const ll = entrada('ver_gastos').llamada({ periodo: 'semana' }, { hoy: '2026-12-05' })
    expect(ll.path).toBe('/api/gastos?desde=2026-11-29&hasta=2026-12-05')
  })
  it('mes sigue siendo mes', () => {
    expect(entrada('ver_gastos').llamada({ periodo: 'mes' }, { hoy: '2026-12-05' }).path).toBe('/api/gastos?periodo=mes')
  })
  it('/api/gastos entiende desde y hasta con rangoManual', () => {
    expect(leer('app/api/gastos/route.js')).toMatch(/rangoManual\(searchParams/)
  })
  it('el consultor le pasa «hoy» a la llamada', () => {
    expect(leer('lib/lucas/consultar.js')).toMatch(/e\.llamada\(input \?\? \{\}, \{ hoy \}\)/)
  })
})

/* La misma clase de fallo: `ingresos` prometía «semana | mes | año», pero en
   /api/reportes/ingresos `periodo` es la AGRUPACIÓN y sin fechas devuelve 30
   días; `plata_por_cuenta` prometía «semana» y la API sabe hoy | mes | todo. */
describe('periodos que la API sí entiende', () => {
  const ing = (periodo) => entrada('ingresos').llamada({ periodo }, { hoy: '2026-12-05' }).path
  it('ingresos: el mes desde el 1, la semana 7 días, el año desde el 1 de enero', () => {
    expect(ing('mes')).toBe('/api/reportes/ingresos?desde=2026-12-01&hasta=2026-12-05')
    expect(ing('semana')).toBe('/api/reportes/ingresos?desde=2026-11-29&hasta=2026-12-05')
    expect(ing('año')).toBe('/api/reportes/ingresos?desde=2026-01-01&hasta=2026-12-05')
  })
  it('ingresos: fechas dichas mandan', () => {
    expect(entrada('ingresos').llamada({ desde: '2026-07-01', hasta: '2026-07-15' }, { hoy: '2026-12-05' }).path).toBe('/api/reportes/ingresos?desde=2026-07-01&hasta=2026-07-15')
  })
  it('plata_por_cuenta ofrece solo lo que la API sabe', () => {
    expect(entrada('plata_por_cuenta').parametros.properties.periodo.enum).toEqual(['todo', 'hoy', 'mes'])
  })
})
