import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

// «Nunca recortar lo que identifica»: en Reportes se leía
// «Carlos prueba · 1 clie…» a 412px. El nombre de la ruta y el renglón
// cobrador · clientes bajan de renglón en vez de llevar puntos suspensivos.
const src = readFileSync('components/pantallas/Reportes.jsx', 'utf8')

function estiloDe(expr) {
  const out = []
  let i = src.indexOf(expr)
  while (i !== -1) {
    const ini = src.lastIndexOf('<span', i)
    out.push(src.slice(ini, i))
    i = src.indexOf(expr, i + 1)
  }
  return out
}

describe('Reportes: ruta y cobrador no se cortan', () => {
  it('ningún {r.nombre} de ruta lleva ellipsis', () => {
    const estilos = estiloDe('}}>{r.nombre}</span>')
    expect(estilos.length).toBe(2)
    for (const e of estilos) {
      expect(e).not.toMatch(/textOverflow: 'ellipsis'/)
      expect(e).toMatch(/overflowWrap: 'anywhere'/)
    }
  })

  it('el renglón {r.detalle} (cobrador · clientes) no lleva ellipsis', () => {
    const estilos = estiloDe('}}>{r.detalle}</span>')
    expect(estilos.length).toBe(1)
    expect(estilos[0]).not.toMatch(/textOverflow: 'ellipsis'/)
    expect(estilos[0]).toMatch(/overflowWrap: 'anywhere'/)
  })
})

describe('Cobros del mes: el encabezado de cada ruta no se corta', () => {
  const det = readFileSync('components/pantallas/ReportesDetalle.jsx', 'utf8')
  const ini = det.indexOf('function CobrosDelMes')
  const cuerpo = det.slice(ini, det.indexOf('\nfunction ', ini + 10))
  for (const expr of ['}}>{r.nombre}</span>', '}}>{r.detalle}</span>']) {
    it(`${expr} sin ellipsis`, () => {
      const i = cuerpo.indexOf(expr)
      expect(i).toBeGreaterThan(-1)
      const estilo = cuerpo.slice(cuerpo.lastIndexOf('<span', i), i)
      expect(estilo).not.toMatch(/textOverflow: 'ellipsis'/)
      expect(estilo).toMatch(/overflowWrap: 'anywhere'/)
    })
  }
})
