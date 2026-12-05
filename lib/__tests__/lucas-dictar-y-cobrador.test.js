// Carlos, 5 dic 2026 («dale hazlo»): «Díctaselo a Lucas» al traer la cartera, y el
// regalo con su propia versión para el cobrador. Anclado en código.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { DEMOS, DEMOS_COBRADOR, DONDE_ESTA } from '@/lib/lucas/regalo-demos'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

describe('Díctaselo a Lucas al traer la cartera', () => {
  const t = sinComentarios(leer('components/pantallas/TraerCartera.jsx'))
  it('es un camino más, y «Escribe tu primer cliente» sigue siendo el recomendado', () => {
    expect(t).toMatch(/onLucas && \(/)
    expect(t).toMatch(/>\s*Díctaselo a Lucas\s*</)
    expect(t).toMatch(/>\s*Escribe tu primer cliente\s*</)
  })
  it('la bienvenida y el Inicio vacío lo llevan a Lucas con el cuaderno empezado', () => {
    const w = sinComentarios(leer('components/onboarding/OnboardingWizard.jsx'))
    expect(w).toMatch(/marcar\('onb_metodo', \{ metodo: 'lucas', flujo \}\)/)
    expect(w).toMatch(/window\.location\.href = '\/asistente\?cuaderno=1'/)
    expect(sinComentarios(leer('app/(dashboard)/dashboard/page.jsx'))).toMatch(/onLucas=\{\(\) => \{ window\.location\.href = '\/asistente\?cuaderno=1' \}\}/)
  })
  it('el chat abre con el campo empezado', () => {
    expect(sinComentarios(leer('components/asistente/AsistenteChat.jsx'))).toMatch(/get\('cuaderno'\)/)
  })
})

describe('el regalo del cobrador', () => {
  it('sus escenas son lo que él puede hacer: cobrar, gasto, preguntar, aprender', () => {
    expect(DEMOS_COBRADOR.map((d) => d.id)).toEqual(['cobrar', 'gasto', 'faltan', 'aprender'])
    expect(JSON.stringify(DEMOS_COBRADOR)).not.toMatch(/Préstale|informe|PDF|cuaderno/i)
  })
  it('el regalo escoge las escenas por rol', () => {
    const r = sinComentarios(leer('components/lucas/RegaloLucas.jsx'))
    expect(r).toMatch(/<DemoLucas demos=\{esCobrador \? DEMOS_COBRADOR : DEMOS\} \/>/)
    expect(sinComentarios(leer('components/lucas/DemoLucas.jsx'))).toMatch(/export default function DemoLucas\(\{ demos = DEMOS \}\)/)
  })
  it('en el + Lucas está arriba, no al pie', () => {
    expect(DONDE_ESTA.find((d) => d.id === 'mas').detalle).toMatch(/Arriba/)
  })
  it('las escenas del dueño no cambian', () => {
    expect(DEMOS).toHaveLength(6)
  })
})
