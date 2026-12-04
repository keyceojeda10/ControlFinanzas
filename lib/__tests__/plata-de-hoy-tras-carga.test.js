import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/* «¿Cuánta plata tienes hoy?» vuelve a salir cuando pasar un cuaderno bajó la
   caja, aunque ya la hubiera dicho (Carlos, 4 dic 2026: opción 1). 48 negocios
   declararon al abrir la cuenta, pasaron su cuaderno después y la caja les
   quedó corta sin que nada se lo dijera. */

const leer = (p) => readFileSync(join(process.cwd(), p), 'utf8')

describe('API de la plata de hoy', () => {
  const ruta = leer('app/api/capital/plata-de-hoy/route.js')

  it('GET con ?desde suma solo los asientos de migración desde esa hora', () => {
    expect(ruta).toContain("searchParams.get('desde')")
    expect(ruta).toContain('esAsientoDeMigracion(')
    expect(ruta).toContain('faltaTrasCarga({ netoDeLaCarga')
  })

  it('no vuelve a preguntar si ya contestó después de la carga', () => {
    expect(ruta).toContain('referenciaTipo: REF_PLATA_DE_HOY, createdAt: { gte: desde }')
  })

  it('devuelve yaLaDijo', () => {
    expect(ruta).toContain('Response.json({ falta, saldo, yaLaDijo, yaPrestoNuevo: prestoNuevo, cuentas })')
  })

  it('el POST reparte por cuenta, también cuando llega solo el monto', () => {
    expect(ruta).toContain('anotarPlataDeHoyPorCuenta(tx,')
    expect(ruta).toContain("[{ cuenta: 'efectivo', monto: objetivo }]")
    expect(ruta).toContain("'Esa cuenta no es de tu negocio'")
  })
})

describe('la pregunta en pantalla', () => {
  const c = leer('components/cf/PreguntaPlataDeHoy.jsx')

  const filas = leer('components/cf/CuentasDePlata.jsx')

  it('pregunta por cuenta y manda `cuentas`', () => {
    expect(c).toContain('<CuentasDePlata filas={filas}')
    expect(filas).toContain('>+ Otra cuenta</button>')
    expect(c).toContain('JSON.stringify({ cuentas:')
  })

  it('manda `desde` al preguntar si hace falta', () => {
    expect(c).toContain('`/api/capital/plata-de-hoy${desde ? `?desde=${encodeURIComponent(desde)}` : \'\'}`')
  })

  it('avisa si una cifra parece escrita en miles', () => {
    expect(filas).toContain('¿Quisiste decir')
    expect(filas).toContain('n > 0 && n < 10000')
  })
})

describe('las tres pantallas de carga mandan desde', () => {
  it('migrador y Excel: la hora en que se abrió la pantalla', () => {
    expect(leer('app/(dashboard)/migrador/page.jsx')).toMatch(/<PreguntaPlataDeHoy[^>]*desde=\{abiertaDesde\.current\}/)
    expect(leer('components/carga-masiva/PasoConfirmar.jsx')).toMatch(/<PreguntaPlataDeHoy[^>]*desde=\{abiertaDesde\.current\}/)
  })

  it('cargar cartera: desde que se creó la solicitud', () => {
    expect(leer('app/(dashboard)/cargar-cartera/page.jsx')).toContain('<PreguntaPlataDeHoy desde={sol.creada} />')
  })
})
