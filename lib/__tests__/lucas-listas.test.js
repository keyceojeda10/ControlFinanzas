// Revisión antes del despliegue (5 dic 2026): «¿quién me debe más?» contestó Yolanda
// ($1.250.000) cuando había uno de $2.364.159: la lista llega por fecha y Lucas veía 30.
// Y los filtros de lista iban como 'true' cuando las rutas leen '1' o días: se ignoraban.
import { describe, it, expect, vi } from 'vitest'

const filas = Array.from({ length: 40 }, (_, i) => ({ id: `cm${String(i).padStart(10, '0')}`, cliente: { nombre: `C${i}` }, saldoPendiente: i === 33 ? 2364159 : 1000 * i, diasMora: i === 7 ? 54 : 0, montoPrestado: 100000 + i }))
vi.mock('@/lib/lucas/llamar', () => ({ llamarRuta: vi.fn(async () => ({ status: 200, json: filas })) }))

import { entrada } from '@/lib/lucas/catalogo'
import { crearConsultor } from '@/lib/lucas/consultar'

const qs = (path) => new URL(path, 'http://x').searchParams

describe('los filtros de lista van como los leen las rutas', () => {
  it('buscar_prestamos: soloMora=1, listosRenovar=1, porVencer en días', () => {
    const q = qs(entrada('buscar_prestamos').llamada({ soloMora: true, listosRenovar: true, porVencer: true }).path)
    expect(q.get('soloMora')).toBe('1')
    expect(q.get('listosRenovar')).toBe('1')
    expect(q.get('porVencer')).toBe('7')
  })
  it('buscar_clientes: mora=1 (días mínimos), sinPrestamo=1', () => {
    const q = qs(entrada('buscar_clientes').llamada({ mora: true, sinPrestamo: true }).path)
    expect(q.get('mora')).toBe('1')
    expect(q.get('sinPrestamo')).toBe('1')
  })
})

describe('las listas se ordenan ANTES de recortarse', () => {
  const c = crearConsultor({ origin: 'http://x', cookie: '', orgId: 'o', db: {} })
  it('por saldo (lo normal): el que más debe va primero aunque fuera el 34 de 40', async () => {
    const t = await c('buscar_prestamos', {})
    const j = JSON.parse(t)
    expect(j.total).toBe(40)
    expect(j.ordenadoPor).toBe('saldo')
    expect(j.filas[0].saldoPendiente).toBe(2364159)
  })
  it('por mora', async () => {
    const j = JSON.parse(await c('buscar_prestamos', { orden: 'mora' }))
    expect(j.filas[0].diasMora).toBe(54)
  })
  it('la herramienta ofrece el orden', () => {
    expect(entrada('buscar_prestamos').parametros.properties.orden.enum).toEqual(['saldo', 'mora', 'monto', 'recientes'])
    expect(entrada('buscar_clientes').parametros.properties.orden.enum).toEqual(['saldo', 'mora', 'nombre'])
  })
})

describe('buscar_prestamos: activos salvo que pida otro estado', () => {
  it('sin estado manda estado=activo (la ruta, sin él, devuelve también cancelados y terminados)', () => {
    expect(qs(entrada('buscar_prestamos').llamada({}).path).get('estado')).toBe('activo')
    expect(qs(entrada('buscar_prestamos').llamada({ estado: 'completado' }).path).get('estado')).toBe('completado')
  })
})
