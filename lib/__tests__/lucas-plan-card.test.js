// Plan 2026-12-04-lucas-super-empleado, Task 6: la tarjeta de un plan de varios
// pasos. Confirma todo de una vez, enseña cómo quedó cada paso y, si algo
// falló, reintenta SOLO lo que falta (manda `hechos`: no duplica clientes).
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { estadoDelPlan } from '@/components/asistente/PlanCard'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')

describe('PlanCard', () => {
  const src = leer('components/asistente/PlanCard.jsx')
  it('confirma con el botón primario y reintenta lo que falta', () => {
    expect(src).toMatch(/<BotonPrimario[\s\S]{0,200}onClick=\{ejecutar\}/)
    expect(src).toMatch(/>\s*Reintentar lo que falta\s*</)
  })
  it('al reintentar manda los hechos', () => {
    expect(src).toMatch(/JSON\.stringify\(\{ pasos: [^}]*hechos/)
  })
  it('tras el cuaderno pregunta la plata de hoy, desde que empezó el plan', () => {
    expect(src).toMatch(/import PreguntaPlataDeHoy from '@\/components\/cf\/PreguntaPlataDeHoy'/)
    expect(src).toMatch(/pasos\.some\(\(p\) => p\.delCuaderno\)/)
    expect(src).toMatch(/<PreguntaPlataDeHoy desde=\{/)
  })
  it('si se corta la conexión no afirma que no se hizo nada ni ofrece reintentar a ciegas', () => {
    expect(src).not.toMatch(/Nada nuevo quedó hecho/)
    expect(src).toMatch(/setEstado\('cortado'\)/)
    expect(src).toMatch(/no sé qué alcanzó a quedar/)
    // El botón de reintentar solo sale con un fallo que el servidor contestó.
    expect(src).toMatch(/estado === 'fallo' &&/)
  })
  it('tras un fallo el título dice cuántas quedaron hechas', () => {
    expect(src).toMatch(/`Hice \$\{[^}]+\} de \$\{cuantos\}`/)
  })
  it('un solo paso no dice «una cosas»', () => {
    expect(src).toMatch(/cuantos === 1/)
  })
  it('sin emojis', () => {
    expect(src).not.toMatch(/\p{Extended_Pictographic}/u)
  })
})

describe('estadoDelPlan', () => {
  it('todo bien: hechos con el id de cada paso', () => {
    const e = estadoDelPlan([{ paso: 1, ok: true, id: 'c1' }, { paso: 2, ok: true, id: 'p1' }])
    expect(e).toEqual({ hechos: { 1: 'c1', 2: 'p1' }, fallo: null, todoBien: true })
  })
  it('falla el 2: guarda el 1 y el error del 2', () => {
    const e = estadoDelPlan([{ paso: 1, ok: true, id: 'c1' }, { paso: 2, ok: false, error: 'Cédula repetida' }, { paso: 3, ok: false, pendiente: true }])
    expect(e.hechos).toEqual({ 1: 'c1' })
    expect(e.fallo).toEqual({ paso: 2, error: 'Cédula repetida' })
    expect(e.todoBien).toBe(false)
  })
  it('un paso hecho sin id (un gasto) cuenta como hecho', () => {
    const e = estadoDelPlan([{ paso: 1, ok: true }, { paso: 2, ok: false, error: 'x' }])
    expect(e.hechos).toEqual({ 1: true })
  })
})

describe('AsistenteChat', () => {
  const src = leer('components/asistente/AsistenteChat.jsx')
  it('pinta el plan y avisa del cupo del día', () => {
    expect(src).toMatch(/parsed\.type === 'action_plan'/)
    expect(src).toMatch(/<PlanCard/)
    expect(src).toMatch(/data\.error === 'cupo_dia'/)
  })
})

describe('el historial que manda el chat', () => {
  const src = leer('components/asistente/AsistenteChat.jsx')
  it('manda 20 mensajes, no 6', () => {
    expect(src).toMatch(/\.slice\(-20\)/)
    expect(src).not.toMatch(/\.slice\(-6\)/)
  })
  it('una tarjeta entra como texto: Lucas sabe que la dejó', () => {
    expect(src).toMatch(/comoHistorial\(/)
  })
})

describe('service worker', () => {
  it('sube la versión', () => {
    // Al menos la de la tanda de Lucas (cf-v1341); las siguientes la suben.
    const v = Number(leer('public/sw.js').match(/CACHE_NAME\s*=\s*'cf-v(\d+)'/)?.[1])
    expect(v).toBeGreaterThanOrEqual(1341)
  })
})

/* Task 7 (captura del 5 dic 2026): el «Confirmar» de una sola acción salía gris
   oscuro con letra oscura (`accentColor` de «info» de fondo): no se leía. */
describe('AccionCard confirma con los botones del diseño', () => {
  const src = leer('components/asistente/AccionCard.jsx')
  it('Confirmar es el BotonPrimario y Cancelar el secundario', () => {
    expect(src).toMatch(/<BotonPrimario[\s\S]{0,200}onClick=\{handleConfirm\}/)
    expect(src).toMatch(/<BotonSecundario[\s\S]{0,200}onClick=\{handleCancel\}/)
  })
})
