// Carlos, 5 dic 2026: «el lapicito… no sé para qué sirve… si quiere retomar una
// conversación de ayer, o tener varias conversaciones diferentes con Lucas».
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { tituloDe, paraGuardar, alRestaurar, MAX_MENSAJES } from '@/lib/lucas/conversaciones'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

describe('guardar una conversación', () => {
  it('el título es lo primero que pidió la persona, corto', () => {
    expect(tituloDe([{ role: 'user', content: 'Quiero registrar un préstamo quincenal son ocho semanas al 15% lo voy a prestar es un préstamo de 1 millón' }])).toMatch(/^Quiero registrar un préstamo quincenal/)
    expect(tituloDe([{ role: 'user', content: 'x'.repeat(200) }]).length).toBeLessThanOrEqual(60)
    expect(tituloDe([])).toBe('Conversación')
  })
  it('sin burbujas vacías ni el «Pensando…», y con tope de mensajes', () => {
    const ms = [{ role: 'assistant', content: '', statusText: 'Pensando...' }, ...Array.from({ length: 100 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` }))]
    const g = paraGuardar(ms)
    expect(g).toHaveLength(MAX_MENSAJES)
    expect(g.some((m) => m.statusText)).toBe(false)
    expect(g.at(-1).content).toBe('m99')
  })
})

describe('retomar una conversación', () => {
  it('una tarjeta de acción vuelve como registro, SIN Confirmar (no se ejecuta dos veces)', () => {
    const [m] = alRestaurar([{ role: 'assistant', type: 'action', actionData: { tool: 'register_payment', input: { monto: 20000 }, displayData: { titulo: 'Registrar pago', fields: [{ label: 'Monto', value: '$20.000' }] } } }])
    expect(m.type).toBe('archivada')
    expect(m.titulo).toBe('Registrar pago')
    expect(m.actionData).toBeUndefined()
  })
  it('un plan vuelve como registro con sus pasos', () => {
    const [m] = alRestaurar([{ role: 'assistant', type: 'plan', pasos: [{ tool: 'crear_prestamo', displayData: { titulo: 'Crear préstamo' } }, { tool: 'register_payment', displayData: { titulo: 'Registrar pago' } }] }])
    expect(m.type).toBe('archivada')
    expect(m.titulo).toBe('Crear préstamo · Registrar pago')
    expect(m.pasos).toBeUndefined()
  })
  it('el texto, los archivos y la ayuda vuelven igual; las canceladas no vuelven', () => {
    const ms = alRestaurar([{ role: 'user', content: 'hola' }, { role: 'assistant', type: 'cancelled' }, { role: 'assistant', type: 'ayuda', ayuda: { video: null } }])
    expect(ms.map((m) => m.type ?? m.role)).toEqual(['user', 'ayuda'])
  })
})

describe('las rutas: cada quien ve las suyas', () => {
  it('la lista y cada conversación filtran por negocio Y persona', () => {
    const lista = sinComentarios(leer('app/api/asistente/conversaciones/route.js'))
    const una = sinComentarios(leer('app/api/asistente/conversaciones/[id]/route.js'))
    expect(lista).toMatch(/organizationId: session\.user\.organizationId, userId: session\.user\.id/)
    expect(una).toMatch(/where: \{ id, organizationId: session\.user\.organizationId, userId: session\.user\.id \}/)
  })
})

describe('el chat y la banda', () => {
  it('el lápiz pasa a ser «Conversaciones»', () => {
    const b = sinComentarios(leer('components/lucas/BandaLucas.jsx'))
    expect(b).toMatch(/<BotonBanda etiqueta="Conversaciones" onClick=\{onConversaciones\}>/)
    expect(b).not.toMatch(/etiqueta="Empezar de nuevo"/)
  })
  it('el chat guarda la conversación y la puede retomar', () => {
    const c = sinComentarios(leer('components/asistente/AsistenteChat.jsx'))
    expect(c).toMatch(/fetch\(`\/api\/asistente\/conversaciones\/\$\{id\}`\)/)
    expect(c).toMatch(/setMessages\(alRestaurar\(/)
    expect(c).toMatch(/<ListaConversaciones/)
  })
  it('la tarjeta archivada se pinta sin botones', () => {
    const c = sinComentarios(leer('components/asistente/AsistenteChat.jsx'))
    expect(c).toMatch(/msg\.type === 'archivada'/)
  })
})
