import { describe, it, expect } from 'vitest'
import { armarFila } from '@/lib/seguimiento/fila-atender'

const hoy = '2026-12-06'
const ev = (cuando, meta) => ({ createdAt: new Date(cuando), metadata: JSON.stringify(meta) })
const datos = {
  organizationId: 'o1', negocio: 'Prestamos X', nombre: 'ana ruiz', telefono: '3001112233',
  registroDia: '2026-11-17', venceDia: '2026-12-01', pago: false, clientes: 35, prestamos: 30,
  diasCobro: ['2026-11-20', '2026-11-21', '2026-11-22', '2026-12-01'], diasEntro: ['2026-12-01', '2026-12-05'],
  ultimaEntrada: new Date('2026-12-05T20:00:00Z'), dijo: '40', eventos: [],
}

describe('armarFila: una fila con su fase, su lugar en «Hoy» y su mensaje', () => {
  it('Vencida que usó, sin contactos: sale en «Hoy» con mensaje y próximo propuesto', () => {
    const f = armarFila(datos, { hoy, quien: 'Carlos' })
    expect(f.fase).toBe('vencida')
    expect(f.diasParaVencer).toBe(-5)
    expect(f.diasCobro).toBe(4)
    expect(f.diasDesdeRegistro).toBe(19)
    expect(f.enHoy).toBe(true)
    expect(f.mensaje.variante).toBe('vencida:0')
    expect(f.mensaje.texto).toContain('4 días')
    expect(f.proximoPropuesto).toBe('2026-12-07')
    expect(f.tira).toHaveLength(14)
    expect(f.tira.find((d) => d.dia === '2026-12-01')).toEqual({ dia: '2026-12-01', entro: true, cobro: true })
  })

  it('marcado hoy con próximo mañana: ya no sale en «Hoy»', () => {
    const f = armarFila({ ...datos, eventos: [
      ev('2026-12-06T15:00:00Z', { tipo: 'intento', fase: 'vencida', variante: 'vencida:0' }),
      ev('2026-12-06T15:03:00Z', { tipo: 'resultado', resultado: 'caro', fase: 'vencida', proximo: '2026-12-07' }),
    ] }, { hoy, quien: 'Carlos' })
    expect(f.enHoy).toBe(false)
    expect(f.mensaje.variante).toBe('vencida:1')
  })

  it('el tercer «No contestó» seguido lo pasa a Perdida y sale de «Hoy»', () => {
    const nc = (d) => ev(d, { tipo: 'resultado', resultado: 'no_contesto', fase: 'vencida', proximo: hoy })
    const f = armarFila({ ...datos, eventos: [nc('2026-12-03T15:00:00Z'), nc('2026-12-04T15:00:00Z'), nc('2026-12-05T15:00:00Z')] }, { hoy, quien: 'Carlos' })
    expect(f.fase).toBe('perdida')
    expect(f.enHoy).toBe(false)
  })

  it('Pagó no lleva mensaje ni sale en «Hoy»', () => {
    const f = armarFila({ ...datos, pago: true }, { hoy, quien: 'Carlos' })
    expect(f.fase).toBe('pago')
    expect(f.mensaje).toBe(null)
    expect(f.enHoy).toBe(false)
  })
})
