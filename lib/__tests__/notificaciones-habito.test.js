import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  horaYDiaLocal,
  textoArranqueRuta,
  textoRectaFinal,
  textoMetaCumplida,
  textoResumenSemanal,
} from '@/lib/notificaciones-habito-texto'
import { GRUPO_DE, quiere, normalizarPrefs } from '@/lib/avisos-preferencias'

describe('notificaciones proactivas de hábito (Bloque 2)', () => {
  it('mapea los 4 nuevos tipos a grupos válidos y activos por defecto', () => {
    expect(GRUPO_DE.arranque_ruta).toBe('jornada')
    expect(GRUPO_DE.recta_final).toBe('jornada')
    expect(GRUPO_DE.meta_cumplida).toBe('logros')
    expect(GRUPO_DE.resumen_semanal).toBe('logros')
    const p = normalizarPrefs(null)
    expect(p.grupos.jornada).toBe(true)
    expect(p.grupos.logros).toBe(true)
    expect(quiere({ grupos: { jornada: false } }, 'arranque_ruta')).toBe(false)
    expect(quiere({ grupos: { jornada: false } }, 'recta_final')).toBe(false)
    expect(quiere({ grupos: { logros: false } }, 'meta_cumplida')).toBe(false)
  })

  it('calcula hora y día de semana local de Colombia correctamente', () => {
    // 2026-12-27 13:00Z = domingo 8:00 a.m. en Colombia (UTC-5)
    const r = horaYDiaLocal('co', new Date('2026-12-27T13:00:00Z'))
    expect(r).toEqual({ hora: 8, fecha: '2026-12-27', diaSemana: 0 })
  })

  it('redacta textos en español natural y con pluralización exacta', () => {
    const a1 = textoArranqueRuta({ pendientes: 1, montoFaltante: 50000 })
    expect(a1.titulo).toBe('Tu ruta de hoy está lista')
    expect(a1.mensaje).toContain('1 cobro pendiente')

    const a2 = textoArranqueRuta({ pendientes: 14, montoFaltante: 680000 })
    expect(a2.mensaje).toContain('14 cobros pendientes')

    const r1 = textoRectaFinal({ faltan: 1, montoFaltante: 40000 })
    expect(r1.titulo).toBe('¡A 1 cobro de cerrar el 100%!')
    expect(r1.mensaje).toContain('Te falta solo 1 cliente')

    const r2 = textoRectaFinal({ faltan: 2, montoFaltante: 95000 })
    expect(r2.titulo).toBe('¡A 2 cobros de cerrar el 100%!')
    expect(r2.mensaje).toContain('Te faltan solo 2 clientes')

    const m = textoMetaCumplida({ cobrados: 14, totalRecaudado: 680000 })
    expect(m.titulo).toBe('¡Meta del día cumplida!')
    expect(m.mensaje).toContain('14 de 14 clientes')

    const s = textoResumenSemanal({ recaudado: 4250000, deltaPct: 12, listosRenovar: 3 })
    expect(s.titulo).toBe('Resumen de tu semana')
    expect(s.mensaje).toContain('+12% vs la pasada')
    expect(s.mensaje).toContain('3 clientes listos para renovar')
  })

  it('manifest y SW están configurados en español y sin título duplicado', () => {
    const manifest = JSON.parse(readFileSync(resolve(process.cwd(), 'app/manifest.json'), 'utf8'))
    expect(manifest.lang).toBe('es')
    expect(manifest.short_name).toBe('Control Finanzas')
    const sw = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8')
    expect(sw).toContain("lang: 'es'")
    expect(sw).toContain("data.title || 'Aviso de tu cartera'")
  })
})
