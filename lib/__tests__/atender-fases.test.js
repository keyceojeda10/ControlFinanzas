import { describe, it, expect } from 'vitest'
import {
  faseDe, usoLaApp, elegible, enHoy, proximoPropuesto, historialDe, ordenarFilas, contarPorFase, tiraDe, sumarDias, unaPorPersona,
} from '@/lib/seguimiento/fases'

const base = { pago: false, clientes: 0, diasCobro: 0, diasParaVencer: 10, noLeInteresa: false, noContestoSeguidos: 0 }

describe('faseDe: una sola fase por negocio, la de mayor prioridad', () => {
  it('0 clientes es Sin cargar; 1–5 es Cargando', () => {
    expect(faseDe({ ...base, clientes: 0 })).toBe('sin_cargar')
    expect(faseDe({ ...base, clientes: 1 })).toBe('cargando')
    expect(faseDe({ ...base, clientes: 5 })).toBe('cargando')
  })
  it('6+ clientes con cobros en 0–2 días es Probando', () => {
    expect(faseDe({ ...base, clientes: 6, diasCobro: 0 })).toBe('probando')
    expect(faseDe({ ...base, clientes: 40, diasCobro: 2 })).toBe('probando')
  })
  it('cobros en 3+ días distintos es Usando, tenga los clientes que tenga', () => {
    expect(faseDe({ ...base, clientes: 3, diasCobro: 3 })).toBe('usando')
  })
  it('Usando o Probando que vence en ≤3 días es Vence pronto', () => {
    expect(faseDe({ ...base, clientes: 20, diasCobro: 5, diasParaVencer: 3 })).toBe('vence_pronto')
    expect(faseDe({ ...base, clientes: 8, diasCobro: 0, diasParaVencer: 0 })).toBe('vence_pronto')
    // Cargando que vence pronto sigue siendo Cargando.
    expect(faseDe({ ...base, clientes: 2, diasParaVencer: 1 })).toBe('cargando')
    expect(faseDe({ ...base, clientes: 20, diasCobro: 5, diasParaVencer: 4 })).toBe('usando')
  })
  it('vencida hace ≤14 días sin pagar es Vencida; más de 14, Perdida', () => {
    expect(faseDe({ ...base, clientes: 35, diasCobro: 11, diasParaVencer: -1 })).toBe('vencida')
    expect(faseDe({ ...base, clientes: 0, diasParaVencer: -14 })).toBe('vencida')
    expect(faseDe({ ...base, clientes: 35, diasCobro: 11, diasParaVencer: -15 })).toBe('perdida')
  })
  it('«No le interesa» o 3 «No contestó» seguidos es Perdida', () => {
    expect(faseDe({ ...base, clientes: 30, diasCobro: 6, noLeInteresa: true })).toBe('perdida')
    expect(faseDe({ ...base, clientes: 30, diasCobro: 6, noContestoSeguidos: 3 })).toBe('perdida')
    expect(faseDe({ ...base, clientes: 30, diasCobro: 6, noContestoSeguidos: 2 })).toBe('usando')
  })
  it('Pagó gana a todo', () => {
    expect(faseDe({ ...base, pago: true, diasParaVencer: -30, noLeInteresa: true })).toBe('pago')
  })
  it('sin suscripción (diasParaVencer null) no es Vencida', () => {
    expect(faseDe({ ...base, clientes: 7, diasParaVencer: null })).toBe('probando')
  })
})

describe('usoLaApp y elegible: quién puede salir en «Hoy»', () => {
  it('Vencida que usó sale; Vencida que nunca usó, no', () => {
    expect(usoLaApp({ clientes: 0, diasCobro: 1 })).toBe(true)
    expect(usoLaApp({ clientes: 6, diasCobro: 0 })).toBe(true)
    expect(usoLaApp({ clientes: 3, diasCobro: 0 })).toBe(false)
    expect(elegible({ fase: 'vencida', clientes: 35, diasCobro: 11, diasDesdeRegistro: 20 })).toBe(true)
    expect(elegible({ fase: 'vencida', clientes: 2, diasCobro: 0, diasDesdeRegistro: 20 })).toBe(false)
  })
  it('Cargando hasta 5 días de registro; Sin cargar hasta 2', () => {
    expect(elegible({ fase: 'cargando', clientes: 3, diasCobro: 0, diasDesdeRegistro: 5 })).toBe(true)
    expect(elegible({ fase: 'cargando', clientes: 3, diasCobro: 0, diasDesdeRegistro: 6 })).toBe(false)
    expect(elegible({ fase: 'sin_cargar', clientes: 0, diasCobro: 0, diasDesdeRegistro: 2 })).toBe(true)
    expect(elegible({ fase: 'sin_cargar', clientes: 0, diasCobro: 0, diasDesdeRegistro: 3 })).toBe(false)
  })
  it('Perdida y Pagó nunca salen en «Hoy»', () => {
    expect(elegible({ fase: 'perdida', clientes: 40, diasCobro: 9, diasDesdeRegistro: 1 })).toBe(false)
    expect(elegible({ fase: 'pago', clientes: 40, diasCobro: 9, diasDesdeRegistro: 1 })).toBe(false)
  })
})

describe('proximoPropuesto: la fecha que propone la fase', () => {
  const hoy = '2026-12-06'
  it('Vencida y Vence pronto: mañana. Usando y Probando: 2 días. Cargando: 3', () => {
    expect(proximoPropuesto({ fase: 'vencida', hoy })).toBe('2026-12-07')
    expect(proximoPropuesto({ fase: 'vence_pronto', hoy })).toBe('2026-12-07')
    expect(proximoPropuesto({ fase: 'usando', hoy })).toBe('2026-12-08')
    expect(proximoPropuesto({ fase: 'probando', hoy })).toBe('2026-12-08')
    expect(proximoPropuesto({ fase: 'cargando', hoy })).toBe('2026-12-09')
  })
  it('«No contestó» es mañana sea la fase que sea; «No le interesa» no tiene próximo', () => {
    expect(proximoPropuesto({ fase: 'cargando', resultado: 'no_contesto', hoy })).toBe('2026-12-07')
    expect(proximoPropuesto({ fase: 'usando', resultado: 'no_interesa', hoy })).toBe(null)
  })
  it('«Va a pagar» con fecha: el día siguiente a la fecha que dijo', () => {
    expect(proximoPropuesto({ fase: 'vencida', resultado: 'va_a_pagar', fechaPromesa: '2026-12-10', hoy })).toBe('2026-12-11')
  })
  it('sumarDias cruza el fin de mes', () => {
    expect(sumarDias('2026-11-30', 1)).toBe('2026-12-01')
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('historialDe: lo que se le hizo a cada negocio', () => {
  const ev = (cuando, meta) => ({ createdAt: new Date(cuando), metadata: JSON.stringify(meta) })
  it('cuenta los «No contestó» seguidos desde el último resultado distinto', () => {
    const h = historialDe([
      ev('2026-12-01T15:00:00Z', { tipo: 'resultado', resultado: 'no_contesto', fase: 'usando' }),
      ev('2026-12-02T15:00:00Z', { tipo: 'resultado', resultado: 'sin_tiempo', fase: 'usando' }),
      ev('2026-12-03T15:00:00Z', { tipo: 'resultado', resultado: 'no_contesto', fase: 'usando' }),
      ev('2026-12-04T15:00:00Z', { tipo: 'resultado', resultado: 'no_contesto', fase: 'usando', proximo: '2026-12-05' }),
    ])
    expect(h.noContestoSeguidos).toBe(2)
    expect(h.ultimo.resultado).toBe('no_contesto')
    expect(h.proximo).toBe('2026-12-05')
  })
  it('un intento sin resultado después queda pendiente; con resultado, no', () => {
    const pendiente = historialDe([
      ev('2026-12-04T15:00:00Z', { tipo: 'resultado', resultado: 'caro', fase: 'usando' }),
      ev('2026-12-06T15:00:00Z', { tipo: 'intento', fase: 'vence_pronto', variante: 'vence_pronto:1' }),
    ])
    expect(pendiente.intentoPendiente?.variante).toBe('vence_pronto:1')
    const cerrado = historialDe([
      ev('2026-12-06T15:00:00Z', { tipo: 'intento', fase: 'usando', variante: 'usando:0' }),
      ev('2026-12-06T15:05:00Z', { tipo: 'resultado', resultado: 'caro', fase: 'usando' }),
    ])
    expect(cerrado.intentoPendiente).toBe(null)
  })
  it('guarda las variantes usadas, en orden, para rotar', () => {
    const h = historialDe([
      ev('2026-12-01T15:00:00Z', { tipo: 'intento', fase: 'usando', variante: 'usando:0' }),
      ev('2026-12-03T15:00:00Z', { tipo: 'intento', fase: 'usando', variante: 'usando:1' }),
    ])
    expect(h.variantesUsadas).toEqual(['usando:0', 'usando:1'])
  })
  it('«No le interesa» como último resultado; si después dijo otra cosa, ya no', () => {
    expect(historialDe([ev('2026-12-01T15:00:00Z', { resultado: 'no_interesa' })]).noLeInteresa).toBe(true)
    expect(historialDe([
      ev('2026-12-01T15:00:00Z', { resultado: 'no_interesa' }),
      ev('2026-12-03T15:00:00Z', { tipo: 'resultado', resultado: 'va_a_pagar' }),
    ]).noLeInteresa).toBe(false)
  })
  it('los eventos viejos (sin tipo, «hable») cuentan como resultado y no rompen', () => {
    const h = historialDe([ev('2026-11-18T15:00:00Z', { resultado: 'hable', quien: 'Carlos' }), { createdAt: new Date(), metadata: 'no es json' }])
    expect(h.ultimo.resultado).toBe('hable')
    expect(h.proximo).toBe(null)
  })
})

describe('enHoy: lo atendido sale y no vuelve hasta su fecha', () => {
  const hoy = '2026-12-06'
  const fila = { fase: 'usando', clientes: 20, diasCobro: 5, diasDesdeRegistro: 8 }
  it('sin ningún contacto, sale', () => {
    expect(enHoy({ ...fila, historial: historialDe([]) }, hoy)).toBe(true)
  })
  it('contactado con próximo en el futuro y la misma fase: no sale', () => {
    const historial = { ultimo: { resultado: 'caro', fase: 'usando' }, proximo: '2026-12-08', intentoPendiente: null }
    expect(enHoy({ ...fila, historial }, hoy)).toBe(false)
  })
  it('vuelve el día del próximo contacto', () => {
    const historial = { ultimo: { resultado: 'caro', fase: 'usando' }, proximo: '2026-12-06', intentoPendiente: null }
    expect(enHoy({ ...fila, historial }, hoy)).toBe(true)
  })
  it('si cambió de fase, vuelve aunque la fecha sea futura', () => {
    const historial = { ultimo: { resultado: 'caro', fase: 'probando' }, proximo: '2026-12-20', intentoPendiente: null }
    expect(enHoy({ ...fila, historial }, hoy)).toBe(true)
  })
  it('un intento sin resultado lo deja en «Hoy» para marcarlo', () => {
    const historial = { ultimo: { resultado: 'caro', fase: 'usando' }, proximo: '2026-12-20', intentoPendiente: { fase: 'usando' } }
    expect(enHoy({ ...fila, historial }, hoy)).toBe(true)
  })
  it('lo que no es elegible no sale nunca', () => {
    expect(enHoy({ fase: 'perdida', clientes: 9, diasCobro: 4, diasDesdeRegistro: 3, historial: historialDe([]) }, hoy)).toBe(false)
  })
})

describe('ordenarFilas y contarPorFase', () => {
  it('Vencida que usó → Vence pronto → Usando → Probando → Cargando → Sin cargar; dentro, más días cobrando primero', () => {
    const filas = [
      { id: 'a', fase: 'sin_cargar', clientes: 0, diasCobro: 0, diasDesdeRegistro: 1 },
      { id: 'b', fase: 'usando', clientes: 10, diasCobro: 3, diasDesdeRegistro: 6 },
      { id: 'c', fase: 'vencida', clientes: 35, diasCobro: 11, diasDesdeRegistro: 19 },
      { id: 'd', fase: 'usando', clientes: 10, diasCobro: 7, diasDesdeRegistro: 9 },
      { id: 'e', fase: 'vence_pronto', clientes: 8, diasCobro: 1, diasDesdeRegistro: 12 },
      { id: 'f', fase: 'vencida', clientes: 1, diasCobro: 0, diasDesdeRegistro: 20 },
      { id: 'g', fase: 'probando', clientes: 9, diasCobro: 0, diasDesdeRegistro: 4 },
      { id: 'h', fase: 'cargando', clientes: 2, diasCobro: 0, diasDesdeRegistro: 2 },
      { id: 'i', fase: 'perdida', clientes: 40, diasCobro: 9, diasDesdeRegistro: 30 },
    ]
    expect(ordenarFilas(filas).map((f) => f.id)).toEqual(['c', 'e', 'd', 'b', 'g', 'h', 'a', 'f', 'i'])
  })
  it('cuenta cada negocio en una sola fase', () => {
    const c = contarPorFase([{ fase: 'usando' }, { fase: 'usando' }, { fase: 'vencida' }])
    expect(c.usando).toBe(2)
    expect(c.vencida).toBe(1)
    expect(c.probando).toBe(0)
  })
})

describe('tiraDe: los últimos 14 días, entró y cobró', () => {
  it('14 casillas que terminan hoy, marcadas por día', () => {
    const t = tiraDe({ entro: ['2026-12-06', '2026-12-01'], cobro: ['2026-12-01'], hoy: '2026-12-06' })
    expect(t).toHaveLength(14)
    expect(t[0].dia).toBe('2026-11-23')
    expect(t[13]).toEqual({ dia: '2026-12-06', entro: true, cobro: false })
    expect(t.find((x) => x.dia === '2026-12-01')).toEqual({ dia: '2026-12-01', entro: true, cobro: true })
  })
})

describe('unaPorPersona: dos cuentas del mismo teléfono son una fila', () => {
  const fila = (id, fase, telefono, extra = {}) => ({ organizationId: id, fase, telefono, clientes: 0, diasCobro: 0, diasDesdeRegistro: 1, ...extra })
  it('se queda con la más avanzada y cuenta las otras', () => {
    const r = unaPorPersona([
      fila('a', 'sin_cargar', '321 564 1402'),
      fila('b', 'cargando', '+57 3215641402', { clientes: 2 }),
      fila('c', 'usando', '3001112233', { diasCobro: 4 }),
    ])
    expect(r.map((f) => f.organizationId)).toEqual(['c', 'b'])
    expect(r.find((f) => f.organizationId === 'b').otrasCuentas).toBe(1)
  })
  it('si una de sus cuentas ya pagó, sale la que pagó', () => {
    const r = unaPorPersona([fila('a', 'vencida', '3215641402', { diasCobro: 5 }), fila('b', 'pago', '3215641402')])
    expect(r.map((f) => f.organizationId)).toEqual(['b'])
  })
  it('sin teléfono no se junta con nadie', () => {
    expect(unaPorPersona([fila('a', 'cargando', null), fila('b', 'cargando', '')])).toHaveLength(2)
  })
})
