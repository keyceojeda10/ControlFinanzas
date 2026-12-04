import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/* El primer préstamo nuevo asienta «cuánta plata tenías» en su MISMA
   transacción (plan 2026-12-04-capital-correcto, Task 3). Primero la foto y
   después la entrega: el préstamo resta de lo que la persona dijo. */

const src = readFileSync(join(process.cwd(), 'app/api/prestamos/route.js'), 'utf8')

describe('POST /api/prestamos con plataDeHoy', () => {
  it('solo el dueño, sin corrección, sin «ya estaba en la calle» y sin aprobación pendiente', () => {
    expect(src).toMatch(/const asentarPlata = rol === 'owner' && !esPendiente && !correccion && body\.yaEstabaEnLaCalle !== true && Array\.isArray\(body\.plataDeHoy\?\.cuentas\)/)
  })

  it('dentro de la transacción, antes del chequeo estricto, y solo si aún no la dijo', () => {
    const i = src.indexOf('if (asentarPlata && !(await yaDijoSuPlata(tx, organizationId)) && !(await yaPrestoNuevo(tx, organizationId))) {')
    expect(i).toBeGreaterThan(src.indexOf('const prestamo = await prisma.$transaction'))
    expect(i).toBeLessThan(src.indexOf("throw new Error('CAPITAL_INSUFICIENTE')"))
  })

  it('el chequeo estricto usa el saldo después de la foto', () => {
    expect(src).toContain('saldoCap = foto.despues')
  })

  it('una cifra mala no crea el préstamo: 400 con su texto', () => {
    expect(src).toContain("'Revisa cuánta plata tenías'")
  })

  it('la cuenta que dice debe ser del negocio', () => {
    expect(src).toContain('cuentasDeLaPlataSonDelNegocio(')
  })
})
