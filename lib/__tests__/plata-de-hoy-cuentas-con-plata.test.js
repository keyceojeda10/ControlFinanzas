import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/* Espejo, 4 dic 2026 (plan 2026-12-04-capital-correcto, Task 6): quien
   contestaba solo el efectivo y tenía $200.000 en Nequi quedaba con «Capital
   sin repartir −$200.000». Las cuentas con plata salen ya en la pregunta y la
   que queda en blanco se queda con lo que tiene. */

const leer = (p) => readFileSync(join(process.cwd(), p), 'utf8')
const ruta = leer('app/api/capital/plata-de-hoy/route.js')
const pregunta = leer('components/cf/PreguntaPlataDeHoy.jsx')
const hoja = leer('components/prestamos/HojaPlataDeHoy.jsx')
const filas = leer('components/cf/CuentasDePlata.jsx')
const nuevo = leer('app/(dashboard)/prestamos/nuevo/page.jsx')

describe('la ruta manda el saldo de cada cuenta', () => {
  it('GET responde también las cuentas', () => {
    expect(ruta).toContain('Response.json({ falta, saldo, yaLaDijo, yaPrestoNuevo: prestoNuevo, cuentas })')
  })
})

describe('las dos preguntas usan las mismas reglas', () => {
  it('la pregunta del Inicio y de las cargas', () => {
    expect(pregunta).toMatch(/setFilas\(\(antes\) => \[...antes, ...filasConSaldo\(d.cuentas\)/)
    expect(pregunta).toContain('const dice = loQueDice(filas)')
    expect(pregunta).toContain('{formatMoney(totalDe(filas), pais)}')
  })
  it('la hoja del préstamo nuevo', () => {
    expect(hoja).toContain('filasConSaldo(saldos)')
    expect(hoja).toContain('const dice = loQueDice(filas)')
    expect(hoja).toContain('const total = totalDe(filas)')
    expect(nuevo).toContain('saldos={saldosDeLaPlata}')
  })
  it('las reglas viven en un archivo que el navegador puede cargar (sin Prisma)', () => {
    const puro = leer('lib/dinero/plata-de-hoy-filas.js')
    expect(puro).not.toMatch(/from '@\/lib\/(prisma|capital)'/)
    expect(pregunta).toContain("from '@/lib/dinero/plata-de-hoy-filas'")
    expect(hoja).toContain("from '@/lib/dinero/plata-de-hoy-filas'")
  })
})

/* Carlos, 4 dic 2026: «no queremos sumarle más complejidad». Sin «déjala en
   blanco»: la casilla trae el saldo escrito y se cambia si no es. */
describe('sin reglas que aprender', () => {
  it('ya no hay texto de «déjala en blanco» ni marcador con el saldo', () => {
    expect(filas).not.toContain('déjala en blanco')
    expect(filas).not.toContain('saldoDe(')
    expect(filas).toContain('placeholder="0"')
  })
  it('falta el efectivo: lo pide', () => {
    expect(hoja).toContain("'Escribe cuánto tenías en efectivo. Si no tenías, escribe 0.'")
    expect(pregunta).toContain("'Escribe cuánto tienes en efectivo. Si no tienes, escribe 0.'")
  })
  it('«Tenías / Te queda» sale solo cuando ya escribió algo', () => {
    expect(hoja).toContain('{tocado && (')
    expect(hoja).toContain('const noAlcanza = tocado && total < entrega')
  })
})
