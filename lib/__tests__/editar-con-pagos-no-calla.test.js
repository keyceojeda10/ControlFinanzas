import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { terminosQueCambian, MENSAJE_TERMINOS_CON_PAGOS } from '@/lib/prestamos/edicion'

/* 14 dic 2026. Con pagos, «editar» solo guarda datos sueltos (seguro, nombre…)
 * porque recalcular inflaba la deuda. Pero contestaba 200 sin decir que tasa y
 * plazo se ignoraron: desde el 1 oct, 18 veces en 12 negocios; 5 en préstamos
 * del cuaderno cuyo único pago es el abono previo (el migrador). */
const p = { tasaInteres: 10, diasPlazo: 120, frecuencia: 'mensual', modoInteres: 'solo_interes', cuotaManual: null, fechaInicio: new Date('2026-11-07T05:00:00Z') }

describe('terminosQueCambian', () => {
  it('nada si no mandan términos o los mandan iguales', () => {
    expect(terminosQueCambian(p, {})).toEqual([])
    expect(terminosQueCambian(p, { tasaInteres: '10', diasPlazo: 120, frecuencia: 'mensual', modoInteres: 'solo_interes', fechaInicio: '2026-11-07' })).toEqual([])
  })
  it('dice cuáles cambian, con su nombre de pantalla', () => {
    expect(terminosQueCambian(p, { diasPlazo: 30 })).toEqual(['el plazo'])
    expect(terminosQueCambian(p, { tasaInteres: 12, frecuencia: 'quincenal' })).toEqual(['la tasa', 'la frecuencia'])
    expect(terminosQueCambian(p, { modoInteres: 'fijo', fechaInicio: '2026-11-08', cuotaManual: 50000 })).toEqual(['el modo de interés', 'la fecha de inicio', 'la cuota'])
  })
  it('el mensaje manda a Corregir y a Renovar', () => {
    expect(MENSAJE_TERMINOS_CON_PAGOS(['el plazo'])).toMatch(/ya tiene pagos/)
    expect(MENSAJE_TERMINOS_CON_PAGOS(['el plazo'])).toMatch(/Corregir el préstamo/)
    expect(MENSAJE_TERMINOS_CON_PAGOS(['el plazo'])).toMatch(/Renovar/)
  })
})

describe('las piezas', () => {
  const ruta = readFileSync('app/api/prestamos/[id]/route.js', 'utf8')
  it('el servidor rechaza en vez de callar', () => {
    expect(ruta).toMatch(/const cambian = terminosQueCambian\(p, body\)/)
    expect(ruta).toMatch(/if \(cambian\.length\) return Response\.json\(\{ error: MENSAJE_TERMINOS_CON_PAGOS\(cambian\) \}, \{ status: 400 \}\)/)
    expect(ruta).not.toMatch(/Puedes corregir tasa, plazo y frecuencia/)
  })
  it('la pantalla de editar con pagos no manda los términos', () => {
    const f = readFileSync('components/prestamos/EditarPrestamo.jsx', 'utf8')
    expect(f).toMatch(/\.\.\.\(hayPagos \? \{\} : terminos\)/)
  })
})
