// lib/__tests__/buro-semaforo-planes-2026.test.js
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const leer = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')

describe('#6 Semáforo A/B/C + Historial en otros negocios visible (sin jerga «Buró»)', () => {
  const cedula = leer('lib/reporte-cedula.js')
  const api = leer('app/api/clientes/reporte/route.js')
  const tarjeta = leer('components/clientes/ReporteCliente.jsx')

  it('en planes bajos hace una consulta ligera de presencia sin filtrar nombres ni montos', () => {
    expect(cedula).toContain('async function presenciaEnOtros(')
    const bloque = cedula.slice(cedula.indexOf('async function presenciaEnOtros'), cedula.indexOf('export async function datosDelReporte'))
    expect(bloque).not.toMatch(/nombre: true/)
    expect(bloque).not.toMatch(/montoPrestado/)
    expect(api).toContain('otrosBloqueado:')
  })

  it('usa lenguaje claro de calle («otros negocios / otros prestamistas»), nunca la palabra «Buró»', () => {
    expect(tarjeta).not.toMatch(/Buró/i)
    expect(tarjeta).toContain('Alerta en otros negocios')
    expect(tarjeta).toContain('Tiene historial en otros negocios')
    expect(tarjeta).toContain('Saber cómo paga con otros prestamistas')
    expect(tarjeta).toContain('/configuracion/plan?elegir=standard')
  })

  it('pinta las letras de semáforo A / B / C y mantiene la tarjeta bloqueada visible incluso en clientes nuevos', () => {
    expect(tarjeta).toMatch(/const LETRA = \{ verde: 'A', ambar: 'B', rojo: 'C' \}/)
    expect(tarjeta).toContain('data-otros-bloqueado=')
    expect(tarjeta).toContain('<AvisoOtrosBloqueado bloqueado={r.otrosBloqueado} esOwner={esOwner} nombrePlan={nombrePlan} compacto />')
  })
})

describe('#6 PlanGate Obsidiana & Oro y salto directo ?elegir=standard', () => {
  it('PlanGate usa tarjeta Obsidiana & Oro con CTA directo a planes', () => {
    const gate = leer('components/ui/PlanGate.jsx')
    expect(gate).toContain('data-plan-gate="1"')
    expect(gate).toContain('#141519')
    expect(gate).toContain('Ver planes y desbloquear')
  })

  it('/configuracion/plan soporta ?elegir=standard y muestra «Historial en otros negocios» en Profesional y Empresarial', () => {
    const plan = leer('app/(dashboard)/configuracion/plan/page.jsx')
    expect(plan).toContain("searchParams.get('elegir')")
    expect(plan).toContain('Historial en otros negocios')
  })
})
