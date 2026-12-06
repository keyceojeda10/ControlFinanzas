// 6 dic 2026, espejo: «Son seis cuotas semanales de 100 mil…» → el servidor mandó la
// tarjeta del préstamo en 11 s y la pantalla se quedó en «Pensando…». El chat partía
// cada trozo que llegaba por '\n\n' y tiraba la mitad de un evento cortado entre dos
// trozos (JSON.parse fallaba en silencio). Por internet los trozos se cortan más.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { partirEventos } from '@/lib/lucas/sse'

describe('partirEventos', () => {
  it('un evento cortado entre dos trozos llega entero', () => {
    const evento = 'data: {"type":"action_proposal","tool":"crear_prestamo","input":{"montoPrestado":500000}}\n\n'
    const a = partirEventos('', 'data: {"type":"status","text":"Pensando..."}\n\n' + evento.slice(0, 40))
    expect(a.eventos).toEqual(['{"type":"status","text":"Pensando..."}'])
    const b = partirEventos(a.resto, evento.slice(40) + 'data: [DONE]\n\n')
    expect(b.eventos).toEqual(['{"type":"action_proposal","tool":"crear_prestamo","input":{"montoPrestado":500000}}', '[DONE]'])
    expect(b.resto).toBe('')
  })
  it('lo que no es un evento se ignora', () => {
    expect(partirEventos('', ': ping\n\ndata: {"a":1}\n\n').eventos).toEqual(['{"a":1}'])
  })
  it('el chat guarda el resto entre trozos', () => {
    const s = readFileSync(resolve(__dirname, '../../components/asistente/AsistenteChat.jsx'), 'utf8')
    expect(s).toMatch(/partirEventos\(resto, decoder\.decode\(value, \{ stream: true \}\)\)/)
    expect(s).not.toMatch(/decoder\.decode\(value, \{ stream: true \}\)\.split\('\\n\\n'\)/)
  })
})
