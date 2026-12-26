import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { getSaldosPorRuta } from '@/lib/capital'

describe('orden manual de rutas en Capital, Caja, Calendario y Reportes', () => {
  it('getSaldosPorRuta consulta las rutas ordenadas por orden asc y luego nombre asc', async () => {
    const rutasMock = [
      { id: 'r1', nombre: 'RUTA # 1', activo: true, orden: 0, saldoCapital: 180000, capitalHabilitado: true, cobrador: { id: 'c1', nombre: 'Cobrador 1' } },
      { id: 'r2', nombre: 'RUTA. #. 2', activo: true, orden: 1, saldoCapital: 133000, capitalHabilitado: true, cobrador: { id: 'c2', nombre: 'Cobrador 2' } },
      { id: 'r9', nombre: 'RUTA.  #. 9', activo: true, orden: 9, saldoCapital: 13271000, capitalHabilitado: true, cobrador: { id: 'c9', nombre: 'Cobrador 9' } },
    ]
    const findMany = vi.fn().mockResolvedValue(rutasMock)
    const prismaMock = {
      ruta: { findMany },
      movimientoCapital: {
        groupBy: vi.fn().mockResolvedValue([]),
        findMany: vi.fn().mockResolvedValue([]),
        aggregate: vi.fn().mockResolvedValue({ _sum: { monto: 0 } }),
      },
    }

    const res = await getSaldosPorRuta(prismaMock, 'org-1')
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { organizationId: 'org-1' },
      orderBy: [{ orden: 'asc' }, { nombre: 'asc' }],
    }))
    expect(res.map((r) => r.rutaId)).toEqual(['r1', 'r2', 'r9'])
  })

  it('Caja, Calendario y Reporte del día también respetan Ruta.orden', () => {
    const caja = readFileSync('app/api/caja/route.js', 'utf8')
    expect(caja).toMatch(/async function calcularCapitalPorRuta[\s\S]{0,600}orderBy:\s*\[\{\s*orden:\s*'asc'\s*\},\s*\{\s*nombre:\s*'asc'\s*\}\]/)

    const cal = readFileSync('app/api/calendario/route.js', 'utf8')
    expect(cal).toMatch(/prisma\.ruta\.findMany\(\{[\s\S]{0,200}orderBy:\s*\[\{\s*orden:\s*'asc'\s*\},\s*\{\s*nombre:\s*'asc'\s*\}\]/)

    const dia = readFileSync('app/api/reportes/dia/route.js', 'utf8')
    expect(dia).toMatch(/prisma\.ruta\.findMany\(\{[\s\S]{0,200}orderBy:\s*\[\{\s*orden:\s*'asc'\s*\},\s*\{\s*nombre:\s*'asc'\s*\}\]/)
  })

  it('CapitalTab permite reordenar rutas desde Capital por ruta y guarda vía PUT /api/rutas/reordenar', () => {
    const tab = readFileSync('components/capital/CapitalTab.jsx', 'utf8')
    expect(tab).toContain("fetch('/api/rutas/reordenar'")
    expect(tab).toContain('Ordenar')
    expect(tab).toContain('Listo')
    expect(tab).toContain('onCapTouchStart')
    expect(tab).toContain('aplicarNuevoOrdenCapital')
  })
})
