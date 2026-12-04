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
    expect(pregunta).toContain('loQueDiceConLoQueHay(filas, cuentas)')
    expect(pregunta).toContain('saldos={cuentas}')
  })
  it('la hoja del préstamo nuevo', () => {
    expect(hoja).toContain('filasConSaldo(saldos)')
    expect(hoja).toContain('loQueDiceConLoQueHay(filas, saldos)')
    expect(hoja).toContain('saldos={saldos}')
    expect(nuevo).toContain('saldos={saldosDeLaPlata}')
  })
  it('las reglas viven en un archivo que el navegador puede cargar (sin Prisma)', () => {
    const puro = leer('lib/dinero/plata-de-hoy-filas.js')
    expect(puro).not.toMatch(/from '@\/lib\/(prisma|capital)'/)
    expect(pregunta).toContain("from '@/lib/dinero/plata-de-hoy-filas'")
    expect(hoja).toContain("from '@/lib/dinero/plata-de-hoy-filas'")
  })
})

describe('la fila en blanco dice lo que tiene', () => {
  it('«Hoy tiene $X. Si está bien, déjala en blanco.»', () => {
    expect(filas).toContain('>{`Hoy tiene ${formatMoney(saldo, pais)}. Si está bien, déjala en blanco.`}</p>')
  })
})

describe('el campo en blanco no dice «0» cuando la cuenta tiene plata', () => {
  it('el marcador es el saldo', () => {
    expect(filas).toContain("placeholder={saldoDe(f.cuenta) > 0 ? saldoDe(f.cuenta).toLocaleString('es-CO') : '0'}")
  })
})

describe('los totales usan totalDicho', () => {
  it('«Total hoy» y «Tenías»', () => {
    expect(pregunta).toContain('{formatMoney(totalDicho(filas, cuentas), pais)}')
    expect(hoja).toContain('const total = totalDicho(filas, saldos)')
  })
})
