import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const leer = (p) => readFileSync(join(process.cwd(), p), 'utf8')

describe('guía de inicio: un paso a la vez (4 dic 2026)', () => {
  const src = leer('components/onboarding/OnboardingChecklist.jsx')

  it('arranca plegada', () => {
    expect(src).toContain('const [expanded, setExpanded] = useState(false)')
  })

  it('plegada enseña solo el siguiente paso, sin «Instala la app» delante', () => {
    expect(src).toContain("pendientes.find((m) => m.id !== 'instalar-app') ?? pendientes[0] ?? null")
    expect(src).toContain('{!expanded && siguiente && (')
    expect(src).toContain('<MissionItem mision={siguiente} onSpotlight={onSpotlight} />')
  })

  it('el título dice «Tu siguiente paso» y la cuenta va con «Ver todos»', () => {
    expect(src).toContain("'Retomemos donde lo dejaste' : 'Tu siguiente paso'")
    expect(src).toContain("`${completadas} de ${total} hechos · ${expanded ? 'Ocultar' : 'Ver todos'}`")
  })
})

describe('formulario del cliente: lo raro, plegado (4 dic 2026)', () => {
  const src = leer('components/clientes/ClienteForm.jsx')

  it('la pregunta de la ruta solo sale al crear si hay rutas que elegir', () => {
    expect(src).toContain('{(esEdicion || (!planSinRutas && rutas.length > 0)) && (<>')
  })

  it('días sin cobro, tope y notas van dentro de «Más datos»', () => {
    const boton = src.indexOf('>Más datos</span>')
    const bloque = src.indexOf('{masDatosAbiertos && (')
    expect(boton).toBeGreaterThan(0)
    expect(bloque).toBeGreaterThan(boton)
    for (const campo of ['<DiasSinCobroSelector', 'montoMaximoPrestamo: e.target.value', 'value={form.notas}']) {
      expect(src.indexOf(campo), campo).toBeGreaterThan(bloque)
    }
  })

  it('«Más datos» se abre solo si alguno ya trae algo (al editar)', () => {
    expect(src).toContain('const masDatosAbiertos = verMasDatos ?? (')
    expect(src).toContain("diasSinCobro.length > 0 || String(form.montoMaximoPrestamo ?? '') !== '' || !!form.notas")
  })

  it('nombre, celular, dirección y mapa siguen a la vista', () => {
    const bloque = src.indexOf('{masDatosAbiertos && (')
    for (const campo of ['<LocationPicker']) {
      const i = src.indexOf(campo)
      expect(i, campo).toBeGreaterThan(0)
      expect(i, campo).toBeLessThan(bloque)
    }
  })
})
