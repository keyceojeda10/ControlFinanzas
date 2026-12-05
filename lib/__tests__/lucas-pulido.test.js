// Plan 2026-12-04-lucas-super-empleado, Task 17. Carlos, 5 dic 2026: «se ven muy
// raras las interfaces dentro del chat… sobre todo las burbujas y las que tienen
// funciones». Anclado en JSX y expresiones, nunca en comentarios.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { cifraPrincipal } from '@/components/asistente/PiezasTarjeta'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

describe('las tarjetas con función son blancas y dicen la cifra', () => {
  it('cifraPrincipal saca el monto de las filas para ponerlo grande', () => {
    const { cifra, resto } = cifraPrincipal([
      { label: 'Descripción', value: 'Gasolina' },
      { label: 'Monto', value: '$5.000' },
      { label: 'Fecha', value: '5 de dic de 2026' },
    ])
    expect(cifra).toEqual({ label: 'Monto', value: '$5.000' })
    expect(resto.map((f) => f.label)).toEqual(['Descripción', 'Fecha'])
  })
  it('sin monto, no inventa cifra', () => {
    expect(cifraPrincipal([{ label: 'Nombre', value: 'Juan' }]).cifra).toBeNull()
  })
  for (const f of ['AccionCard', 'PlanCard', 'CarteraCard', 'ArchivoCard', 'AyudaCard']) {
    it(`${f} usa la superficie de tarjeta de Lucas`, () => {
      expect(sinComentarios(leer(`components/asistente/${f}.jsx`))).toMatch(/className="cf-tarjeta-lucas"/)
    })
  }
  it('AccionCard enseña el monto grande y el resto en filas', () => {
    const a = sinComentarios(leer('components/asistente/AccionCard.jsx'))
    expect(a).toMatch(/<CifraTarjeta cifra=\{cifra\} \/>/)
    expect(a).toMatch(/<FilasDetalle fields=\{resto\} \/>/)
    expect(a).not.toMatch(/background: 'var\(--cf-fill\)',\s*border: `1px solid color-mix/)
  })
  it('PlanCard pinta las filas de cada paso con FilasDetalle', () => {
    expect(sinComentarios(leer('components/asistente/PlanCard.jsx'))).toMatch(/<FilasDetalle fields=\{d\.fields \?\? \[\]\} \/>/)
  })
})

describe('las burbujas', () => {
  const chat = sinComentarios(leer('components/asistente/AsistenteChat.jsx'))
  it('la marca de Lucas va en un círculo y solo en el primer mensaje de cada tanda', () => {
    expect(chat).toMatch(/const primeroDeTanda = messages\[i - 1\]\?\.role !== 'assistant'/)
    expect(chat).toMatch(/<FilaLucas key=\{i\} primero=\{primeroDeTanda\}>/)
    expect(chat).not.toMatch(/<IconoDelSistema ruta="\/asistente"/)
  })
  it('las tarjetas van en la columna de Lucas, alineadas con sus burbujas', () => {
    expect(chat).toMatch(/<FilaLucas key=\{i\} primero=\{primeroDeTanda\}><ArchivoCard/)
    expect(chat).toMatch(/<FilaLucas key=\{i\} primero=\{primeroDeTanda\}>\s*<AccionCard/)
  })
  it('la FilaLucas pinta la marca sobre carbón', () => {
    const fila = sinComentarios(leer('components/asistente/FilaLucas.jsx'))
    expect(fila).toMatch(/<MarcaLucas tam=\{14\} sobreOscuro/)
  })
})

describe('el compositor', () => {
  const lucas = sinComentarios(leer('components/pantallas/Lucas.jsx'))
  it('sin el rótulo de dos renglones bajo el micrófono', () => {
    expect(lucas).not.toMatch(/>\s*Toca para hablarle\s*</)
  })
  it('el micrófono mide lo que el campo (52)', () => {
    expect(sinComentarios(leer('components/asistente/VoiceInput.jsx'))).toMatch(/width: 52, height: 52/)
  })
})

describe('la tarjeta del gasto no miente', () => {
  it('al dueño no le dice «Pendiente de aprobación»: su gasto nace aprobado (acciones-legadas)', () => {
    const r = sinComentarios(leer('app/api/asistente/route.js'))
    expect(r).toMatch(/buildDisplayData\(p\.tool, p\.input, orgId, \{ esDueno: isOwner \}\)/)
    expect(r).toMatch(/\.\.\.\(esDueno \? \[\] : \[\{ label: 'Estado', value: 'Pendiente de aprobación' \}\]\)/)
  })
})

describe('las listas de Lucas son listas', () => {
  it('«- algo» sale con viñeta y «1. algo» con su número, con sangría colgante', () => {
    const chat = sinComentarios(leer('components/asistente/AsistenteChat.jsx'))
    expect(chat).toMatch(/const vineta = line\.match\(\/\^\\s\*\(\[-•\]\|\\d\+\[\.\)\]\)\\s\+\(\.\*\)\$\/\)/)
    expect(chat).toMatch(/className="cf-lucas-lista"/)
  })
})
