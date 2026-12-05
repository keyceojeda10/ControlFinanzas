// Examen ronda 11 (5 dic 2026): «Juan me pagó 20 mil» con dos Juan → Lucas buscó
// «Juan Camilo Rojas» (el nombre le llega en el contexto) y sacó la tarjeta sin
// preguntar. Freno que no depende de cómo busque el modelo.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { mencionAmbigua } from '@/lib/lucas/ambiguo'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const clientes = ['Juan Pérez', 'Juan Camilo Rojas', 'María Gómez', 'Gloria Herrera']
const contar = async (palabra) => clientes.filter((n) => n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(' ').includes(palabra)).length

describe('mencionAmbigua', () => {
  it('«Juan me pagó» con dos Juan: ambigua', async () => {
    expect(await mencionAmbigua({ nombre: 'Juan Camilo Rojas', dijo: 'Juan me pagó 20 mil', contar })).toBe(true)
  })
  it('con el nombre completo (o lo que mandó el botón) no lo es', async () => {
    expect(await mencionAmbigua({ nombre: 'Juan Camilo Rojas', dijo: 'Juan Camilo me pagó 20 mil', contar })).toBe(false)
    expect(await mencionAmbigua({ nombre: 'Juan Pérez', dijo: 'Juan me pagó 20 mil\nJuan Pérez (cédula 1000000)', contar })).toBe(false)
  })
  it('un nombre que solo tiene un cliente no lo es', async () => {
    expect(await mencionAmbigua({ nombre: 'Gloria Herrera', dijo: 'Gloria me pagó', contar })).toBe(false)
  })
  it('sin tildes ni mayúsculas', async () => {
    expect(await mencionAmbigua({ nombre: 'Juan Pérez', dijo: 'juan perez pago 10', contar })).toBe(false)
  })
  it('si no dijo ninguna palabra del nombre (lo escogió Lucas), no se decide aquí', async () => {
    expect(await mencionAmbigua({ nombre: 'María Gómez', dijo: 'la señora del barrio pagó', contar })).toBe(false)
  })
})

describe('la ruta lo usa antes de cualquier tarjeta con cliente', () => {
  it('ensayar mira la mención para toda escritura con clienteNombre', () => {
    const r = leer('app/api/asistente/route.js')
    expect(r).toMatch(/if \(input\?\.clienteNombre && await mencionAmbigua\(\{ nombre: input\.clienteNombre, dijo: loQueDijo, contar: contarClientes \}\)\)/)
  })
})
