import { describe, it, expect } from 'vitest'
import { VARIANTES, mensajeDe, elegirVariante, fechaLarga, primerNombre, loQueDijo } from '@/lib/seguimiento/mensajes-fase'

const fila = {
  fase: 'vencida', nombre: 'luz marina pérez', clientes: 35, diasCobro: 11,
  venceDia: '2026-12-01', diasParaVencer: -5, dijo: null,
}

describe('mensajes por fase con los datos de cada negocio', () => {
  it('cada fase que se atiende tiene al menos 3 variantes distintas', () => {
    for (const fase of ['vencida', 'vence_pronto', 'usando', 'probando', 'cargando', 'sin_cargar', 'perdida']) {
      expect(VARIANTES[fase]?.length, fase).toBeGreaterThanOrEqual(3)
      const textos = VARIANTES[fase].map((_, i) => mensajeDe({ ...fila, fase }, { quien: 'Carlos', indice: i }).texto)
      expect(new Set(textos).size, fase).toBe(textos.length)
    }
  })

  it('Vencida que usó: nombre, clientes, días cobrando, fecha y firma', () => {
    const { texto, variante } = mensajeDe(fila, { quien: 'Carlos', indice: 0 })
    expect(variante).toBe('vencida:0')
    expect(texto).toContain('Hola Luz')
    expect(texto).toContain('soy Carlos de Control Finanzas')
    expect(texto).toContain('11 días')
    expect(texto).toContain('35 clientes')
    expect(texto).toContain('1 de diciembre')
  })

  it('singular cuando es uno', () => {
    const { texto } = mensajeDe({ ...fila, clientes: 1, diasCobro: 1 }, { quien: 'Carlos', indice: 0 })
    expect(texto).toContain('1 día ')
    expect(texto).toContain('1 cliente')
    expect(texto).not.toContain('1 clientes')
  })

  it('vence hoy, mañana o ayer se dice con la palabra', () => {
    const hoy = mensajeDe({ ...fila, fase: 'vence_pronto', diasParaVencer: 0, venceDia: '2026-12-06' }, { quien: 'Carlos', indice: 0 }).texto
    expect(hoy).toContain('vence hoy')
    const manana = mensajeDe({ ...fila, fase: 'vence_pronto', diasParaVencer: 1, venceDia: '2026-12-07' }, { quien: 'Carlos', indice: 0 }).texto
    expect(manana).toContain('vence mañana')
    const ayer = mensajeDe({ ...fila, diasParaVencer: -1, venceDia: '2026-12-05' }, { quien: 'Carlos', indice: 0 }).texto
    expect(ayer).toContain('ayer')
  })

  it('Cargando cuenta lo que dijo tener al bot si es más de lo cargado', () => {
    const { texto } = mensajeDe({ ...fila, fase: 'cargando', clientes: 3, diasCobro: 0, dijo: '20_50' }, { quien: 'Carlos', indice: 0 })
    expect(texto).toContain('entre 20 y 50')
    expect(texto).toContain('3 clientes')
    const libre = mensajeDe({ ...fila, fase: 'cargando', clientes: 3, diasCobro: 0, dijo: 'como 50 clientes' }, { quien: 'Carlos', indice: 0 }).texto
    expect(libre).toContain('como 50')
  })
  it('si ya cargó más de lo que dijo, no se lo recuerda', () => {
    const { texto } = mensajeDe({ ...fila, fase: 'cargando', clientes: 5, diasCobro: 0, dijo: 'menos_de_20' }, { quien: 'Carlos', indice: 0 })
    expect(texto).toContain('menos de 20')
    const lleno = mensajeDe({ ...fila, fase: 'cargando', clientes: 5, diasCobro: 0, dijo: '3' }, { quien: 'Carlos', indice: 0 }).texto
    expect(lleno).not.toContain('me dijiste')
  })

  it('sin nombre, el saludo no dice «null» ni «undefined»', () => {
    for (const fase of Object.keys(VARIANTES)) {
      for (let i = 0; i < VARIANTES[fase].length; i++) {
        const { texto } = mensajeDe({ ...fila, fase, nombre: null, venceDia: null, diasParaVencer: null }, { quien: 'Carlos', indice: i })
        expect(texto, `${fase}:${i}`).not.toMatch(/null|undefined|NaN/)
        expect(texto.startsWith('Hola, soy Carlos'), `${fase}:${i}`).toBe(true)
      }
    }
  })

  it('firma quien atiende, no siempre Carlos', () => {
    expect(mensajeDe(fila, { quien: 'Andrea', indice: 1 }).texto).toContain('soy Andrea de Control Finanzas')
  })

  it('Pagó no tiene mensaje', () => {
    expect(mensajeDe({ ...fila, fase: 'pago' }, { quien: 'Carlos' })).toBe(null)
  })
})

describe('rotación: nadie recibe dos veces el mismo texto', () => {
  it('toma la primera variante que no se ha usado con ese negocio', () => {
    expect(elegirVariante('usando', [])).toBe(0)
    expect(elegirVariante('usando', ['usando:0'])).toBe(1)
    expect(elegirVariante('usando', ['probando:0', 'usando:0', 'usando:2'])).toBe(1)
  })
  it('si ya se usaron todas, la que se usó hace más tiempo', () => {
    expect(elegirVariante('usando', ['usando:1', 'usando:2', 'usando:0'])).toBe(1)
  })
  it('mensajeDe rota solo con las variantes usadas', () => {
    expect(mensajeDe(fila, { quien: 'Carlos', usadas: ['vencida:0'] }).variante).toBe('vencida:1')
  })
})

describe('ayudantes', () => {
  it('fechaLarga sin «de» de más ni abreviaturas', () => {
    expect(fechaLarga('2026-12-01')).toBe('1 de diciembre')
    expect(fechaLarga('2026-08-29')).toBe('29 de agosto')
  })
  it('primerNombre con mayúscula', () => {
    expect(primerNombre('luz marina')).toBe('Luz')
    expect(primerNombre('  JOSÉ  ')).toBe('José')
    expect(primerNombre(null)).toBe(null)
  })
  it('loQueDijo lee el rango que eligió con el bot, o el número que escribió', () => {
    expect(loQueDijo('20_50')).toEqual({ frase: 'entre 20 y 50', corto: '20–50', tope: 50 })
    expect(loQueDijo('20_a_50')).toEqual({ frase: 'entre 20 y 50', corto: '20–50', tope: 50 })
    expect(loQueDijo('50_–_100')).toEqual({ frase: 'entre 50 y 100', corto: '50–100', tope: 100 })
    expect(loQueDijo('menos_de_20')).toEqual({ frase: 'menos de 20', corto: 'menos de 20', tope: 20 })
    expect(loQueDijo('mas_de_100')).toEqual({ frase: 'más de 100', corto: 'más de 100', tope: Infinity })
    expect(loQueDijo('como 50 clientes')).toEqual({ frase: 'como 50', corto: '50', tope: 50 })
    expect(loQueDijo('muchos')).toBe(null)
    expect(loQueDijo(null)).toBe(null)
  })
})
