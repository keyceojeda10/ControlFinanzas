import { describe, it, expect } from 'vitest'
import { textoDelAviso, sinTocarEnLaTarde } from '@/lib/seguimiento/aviso-fases'

const hoy = '2026-12-06'
const f = (fase, extra = {}) => ({ fase, enHoy: true, historial: { intentoPendiente: null }, ...extra })

describe('el aviso de las 9 a. m. dice cuántos hay en «Hoy» por fase', () => {
  it('cuenta solo los de «Hoy», en el orden del embudo', () => {
    const filas = [f('usando'), f('vencida'), f('usando'), f('vence_pronto'), f('cargando', { enHoy: false }), f('sin_cargar')]
    expect(textoDelAviso(filas)).toEqual({ total: 5, texto: '5 negocios para atender hoy: 1 vencida, 1 vence pronto, 2 usando y 1 sin cargar' })
  })
  it('uno solo, en singular', () => {
    expect(textoDelAviso([f('vencida'), f('vencida')]).texto).toBe('2 negocios para atender hoy: 2 vencidas')
    expect(textoDelAviso([f('probando')]).texto).toBe('1 negocio para atender hoy: 1 probando')
  })
  it('nadie en «Hoy»: total 0', () => {
    expect(textoDelAviso([f('usando', { enHoy: false })]).total).toBe(0)
  })
})

describe('el aviso de las 6 p. m.: Vencida o Vence pronto sin tocar', () => {
  it('cuenta los que siguen en «Hoy» sin intento de hoy', () => {
    const filas = [
      f('vencida'),
      f('vence_pronto', { historial: { intentoPendiente: { cuando: '2026-12-06T20:00:00Z' } } }),
      f('vence_pronto', { historial: { intentoPendiente: { cuando: '2026-12-04T20:00:00Z' } } }),
      f('usando'),
      f('vencida', { enHoy: false }),
    ]
    const r = sinTocarEnLaTarde(filas, hoy)
    expect(r.total).toBe(2)
    expect(r.texto).toBe('2 negocios sin tocar que deciden ya: 1 vencida y 1 vence pronto')
  })
  it('si no queda ninguno, total 0', () => {
    expect(sinTocarEnLaTarde([f('usando')], hoy).total).toBe(0)
  })
})
