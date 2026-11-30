// La lista de festivos de Colombia 2026-2028 y la decisión de cuándo avisar al dueño.
// Las fechas se cruzaron con calendarios publicados (fuentes en lib/festivos-colombia.js).
// OJO: son 19 por año, no 18. La Ley 2578 de 2026 (art. 6) añadió el 9 de julio
// (Nuestra Señora del Rosario de Chiquinquirá), que la Ley 51 de 1983 pasa al lunes.
import { describe, it, expect } from 'vitest'
import {
  FESTIVOS_COLOMBIA, ANIOS_CON_FESTIVOS, festivoColombiaEn, avisoDeFestivo, proximoDiaDeCobro,
} from '@/lib/festivos-colombia'

const L2026 = ['2026-01-01', '2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03', '2026-05-01', '2026-05-18', '2026-06-08', '2026-06-15', '2026-06-29', '2026-07-13', '2026-07-20', '2026-08-07', '2026-08-17', '2026-10-12', '2026-11-02', '2026-11-16', '2026-12-08', '2026-12-25']
const L2027 = ['2027-01-01', '2027-01-11', '2027-03-22', '2027-03-25', '2027-03-26', '2027-05-01', '2027-05-10', '2027-05-31', '2027-06-07', '2027-07-05', '2027-07-12', '2027-07-20', '2027-08-07', '2027-08-16', '2027-10-18', '2027-11-01', '2027-11-15', '2027-12-08', '2027-12-25']
const L2028 = ['2028-01-01', '2028-01-10', '2028-03-20', '2028-04-13', '2028-04-14', '2028-05-01', '2028-05-29', '2028-06-19', '2028-06-26', '2028-07-03', '2028-07-10', '2028-07-20', '2028-08-07', '2028-08-21', '2028-10-16', '2028-11-06', '2028-11-13', '2028-12-08', '2028-12-25']

const aviso = (extra) => avisoDeFestivo({ hoy: '2026-12-08', pais: 'co', diasSinCobro: [], marcados: [], respondidos: [], ...extra })

describe('la lista', () => {
  it('los 19 de cada año, exactos', () => {
    for (const [y, l] of [[2026, L2026], [2027, L2027], [2028, L2028]]) {
      expect(FESTIVOS_COLOMBIA.filter((f) => f.fecha.startsWith(String(y))).map((f) => f.fecha)).toEqual(l)
    }
    expect(FESTIVOS_COLOMBIA).toHaveLength(57)
  })
  it('están ordenadas y sin repetir', () => {
    const fechas = FESTIVOS_COLOMBIA.map((f) => f.fecha)
    expect(fechas).toEqual([...fechas].sort())
    expect(new Set(fechas).size).toBe(fechas.length)
  })
  it('años con festivos', () => expect(ANIOS_CON_FESTIVOS).toEqual([2026, 2027, 2028]))
  it('cada uno tiene nombre', () => {
    expect(festivoColombiaEn('2026-12-08')).toEqual({ fecha: '2026-12-08', nombre: 'Inmaculada Concepción' })
    expect(FESTIVOS_COLOMBIA.every((f) => typeof f.nombre === 'string' && f.nombre.length > 0)).toBe(true)
  })
  it('el festivo nuevo de julio se corre al lunes cada año (Ley 2578 de 2026 + Ley 51 de 1983)', () => {
    expect(festivoColombiaEn('2026-07-13')?.nombre).toBe('Virgen de Chiquinquirá') // 9 jul 2026 es jueves
    expect(festivoColombiaEn('2027-07-12')?.nombre).toBe('Virgen de Chiquinquirá') // 9 jul 2027 es viernes
    expect(festivoColombiaEn('2028-07-10')?.nombre).toBe('Virgen de Chiquinquirá') // 9 jul 2028 es domingo
    expect(festivoColombiaEn('2026-07-09')).toBeNull()
  })
  it('un día normal no es festivo', () => expect(festivoColombiaEn('2026-12-09')).toBeNull())
  it('todo trasladable cae en lunes y los fijos donde caigan', () => {
    const dia = (f) => new Date(`${f}T12:00:00Z`).getUTCDay()
    const fijos = ['01-01', '05-01', '07-20', '08-07', '12-08', '12-25']
    for (const f of FESTIVOS_COLOMBIA) {
      const mmdd = f.fecha.slice(5)
      if (fijos.includes(mmdd) || ['Jueves Santo', 'Viernes Santo'].includes(f.nombre)) continue
      expect(dia(f.fecha), `${f.fecha} ${f.nombre}`).toBe(1)
    }
  })
})

describe('avisoDeFestivo', () => {
  it('aviso del mismo día', () => expect(aviso({ diasSinCobro: [0] })).toMatchObject({ cuando: 'hoy', fecha: '2026-12-08', nombre: 'Inmaculada Concepción' }))
  it('aviso la víspera', () => expect(aviso({ hoy: '2026-12-07', diasSinCobro: [0] })).toMatchObject({ cuando: 'manana', fecha: '2026-12-08' }))
  it('ya marcado o ya respondido: no avisa', () => {
    expect(aviso({ marcados: ['2026-12-08'] })).toBeNull()
    expect(aviso({ respondidos: ['2026-12-08'] })).toBeNull()
  })
  it('otro país: no avisa', () => expect(aviso({ pais: 'pa' })).toBeNull())
  it('festivo en un día que no se cobra: no avisa', () => {
    // 1 may 2027 es sábado
    expect(avisoDeFestivo({ hoy: '2027-05-01', pais: 'co', diasSinCobro: [6], marcados: [], respondidos: [] })).toBeNull()
    expect(avisoDeFestivo({ hoy: '2027-04-30', pais: 'co', diasSinCobro: [6], marcados: [], respondidos: [] })).toBeNull()
  })
  it('fuera de la lista: no avisa', () => expect(aviso({ hoy: '2029-01-01' })).toBeNull())
  it('un día normal tampoco', () => expect(aviso({ hoy: '2026-12-15' })).toBeNull())
  it('hoy manda sobre mañana', () => {
    // 2 abr 2026 (jueves santo) y 3 abr (viernes santo): el 2 avisa «hoy», no «mañana»
    expect(aviso({ hoy: '2026-04-02' })).toMatchObject({ cuando: 'hoy', fecha: '2026-04-02' })
  })
  it('hoy ya contestado deja pasar el aviso de mañana', () => {
    expect(aviso({ hoy: '2026-04-02', respondidos: ['2026-04-02'] })).toMatchObject({ cuando: 'manana', fecha: '2026-04-03' })
  })
  /* Decisión de Carlos (29 nov 2026): festivo en lunes y domingo sin cobro ⇒ el aviso
     sale el ÚLTIMO DÍA DE COBRO antes del festivo (el sábado), no solo el domingo que
     nadie abre la app. 10 may 2027 es lunes festivo; 8 es sábado y 9 domingo. */
  it('festivo tras días sin cobro: avisa el último día que sí se cobra', () => {
    expect(aviso({ hoy: '2027-05-08', diasSinCobro: [0] }))
      .toEqual({ cuando: 'antes', fecha: '2027-05-10', nombre: festivoColombiaEn('2027-05-10').nombre })
    // sábado y domingo cerrados: avisa el viernes
    expect(aviso({ hoy: '2027-05-07', diasSinCobro: [0, 6] })).toMatchObject({ cuando: 'antes', fecha: '2027-05-10' })
    // el domingo, si alguien abre la app, sigue diciendo «mañana»
    expect(aviso({ hoy: '2027-05-09', diasSinCobro: [0] })).toMatchObject({ cuando: 'manana', fecha: '2027-05-10' })
  })
  it('si en medio hay un día de cobro, el aviso espera a ese día', () => {
    // sin días cerrados el domingo se cobra: el sábado no avisa todavía
    expect(aviso({ hoy: '2027-05-08', diasSinCobro: [] })).toBeNull()
    // el viernes con solo el domingo cerrado: el sábado se cobra, no avisa
    expect(aviso({ hoy: '2027-05-07', diasSinCobro: [0] })).toBeNull()
  })
  it('un día ya marcado sin cobro en medio también se salta', () => {
    // domingo 9 se cobra pero está marcado como día sin cobro: el sábado avisa del lunes
    expect(aviso({ hoy: '2027-05-08', diasSinCobro: [], marcados: ['2027-05-09'] }))
      .toMatchObject({ cuando: 'antes', fecha: '2027-05-10' })
  })
  it('todo cerrado: no se cuelga ni inventa', () => {
    expect(aviso({ hoy: '2027-05-08', diasSinCobro: [0, 1, 2, 3, 4, 5, 6] })).toBeNull()
  })
  it('la víspera del primer día del año cruza de año y de mes', () => {
    expect(aviso({ hoy: '2026-12-31' })).toMatchObject({ cuando: 'manana', fecha: '2027-01-01' })
  })
  it('no depende de la zona horaria del aparato', () => {
    const antes = process.env.TZ
    try {
      for (const tz of ['Pacific/Kiritimati', 'America/Bogota', 'Pacific/Pago_Pago']) {
        process.env.TZ = tz
        // 9 may 2027 es domingo (no se cobra) y el lunes 10 es festivo: la víspera avisa igual
        expect(aviso({ hoy: '2027-05-09', diasSinCobro: [0] })).toMatchObject({ cuando: 'manana', fecha: '2027-05-10' })
        expect(aviso({ hoy: '2027-05-10', diasSinCobro: [0] })).toMatchObject({ cuando: 'hoy' })
      }
    } finally {
      if (antes === undefined) delete process.env.TZ
      else process.env.TZ = antes
    }
  })
  it('⚠ avisa a tiempo de añadir años', () => {
    const ultimo = Math.max(...ANIOS_CON_FESTIVOS)
    expect(new Date() < new Date(`${ultimo}-10-01T00:00:00-05:00`), `Añade los festivos de ${ultimo + 1} a lib/festivos-colombia.js`).toBe(true)
  })
})

describe('proximoDiaDeCobro', () => {
  it('salta domingo y festivo', () => expect(proximoDiaDeCobro({ desde: '2026-12-05', diasSinCobro: [0], festivos: ['2026-12-07'] })).toBe('2026-12-08'))
  it('sin nada que saltar es el día siguiente', () => expect(proximoDiaDeCobro({ desde: '2026-12-01', diasSinCobro: [], festivos: [] })).toBe('2026-12-02'))
  it('el festivo se salta aunque sea el día siguiente', () => expect(proximoDiaDeCobro({ desde: '2026-12-01', diasSinCobro: [], festivos: ['2026-12-02'] })).toBe('2026-12-03'))
  it('cruza el fin de mes y de año', () => expect(proximoDiaDeCobro({ desde: '2026-12-31', diasSinCobro: [], festivos: ['2027-01-01'] })).toBe('2027-01-02'))
  it('no devuelve el mismo día de partida', () => expect(proximoDiaDeCobro({ desde: '2026-12-08', diasSinCobro: [], festivos: ['2026-12-08'] })).toBe('2026-12-09'))
  it('tope de 14 días: si todo está bloqueado no se cuelga y devuelve el día siguiente', () => {
    expect(proximoDiaDeCobro({ desde: '2026-12-01', diasSinCobro: [0, 1, 2, 3, 4, 5, 6], festivos: [] })).toBe('2026-12-02')
  })
  it('un hueco de exactamente 14 días todavía se encuentra', () => {
    const festivos = Array.from({ length: 13 }, (_, i) => `2026-12-${String(2 + i).padStart(2, '0')}`) // 2..14 dic
    expect(proximoDiaDeCobro({ desde: '2026-12-01', diasSinCobro: [], festivos })).toBe('2026-12-15')
  })
  it('acepta diasSinCobro null (cuenta sin configurar)', () => expect(proximoDiaDeCobro({ desde: '2026-12-01', diasSinCobro: null, festivos: [] })).toBe('2026-12-02'))
})

// En este repo una excepción en el render deja la pantalla en blanco: una fecha mal
// formada NO puede lanzar, ni en el aviso ni en el «pasan al…».
describe('fechas mal formadas no lanzan', () => {
  const MALAS = ['2026-12-8', '2026-12-08T00:00:00.000Z', '2026-13-45', '2026-02-30', '', null, undefined, 20261208, new Date('2026-12-08')]
  it('avisoDeFestivo devuelve null', () => {
    for (const hoy of MALAS) {
      expect(() => avisoDeFestivo({ hoy, pais: 'co', diasSinCobro: [], marcados: [], respondidos: [] }), String(hoy)).not.toThrow()
      expect(avisoDeFestivo({ hoy, pais: 'co', diasSinCobro: [], marcados: [], respondidos: [] }), String(hoy)).toBeNull()
    }
  })
  it('proximoDiaDeCobro devuelve el propio desde', () => {
    for (const desde of MALAS) {
      expect(() => proximoDiaDeCobro({ desde, diasSinCobro: [], festivos: [] }), String(desde)).not.toThrow()
      expect(proximoDiaDeCobro({ desde, diasSinCobro: [], festivos: [] }), String(desde)).toBe(desde)
    }
  })
  it('sin argumentos tampoco lanzan', () => {
    expect(avisoDeFestivo({})).toBeNull()
    expect(proximoDiaDeCobro({})).toBeUndefined()
  })
  it('listas que no son listas se toman como vacías', () => {
    expect(avisoDeFestivo({ hoy: '2026-12-08', pais: 'co', diasSinCobro: 'x', marcados: '2026-12-08', respondidos: {} })).toMatchObject({ cuando: 'hoy' })
    expect(proximoDiaDeCobro({ desde: '2026-12-01', diasSinCobro: 'x', festivos: {} })).toBe('2026-12-02')
  })
})
