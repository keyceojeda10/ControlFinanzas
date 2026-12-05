// Carlos, 5 dic 2026 (producción): Lucas creó el préstamo sin preguntar de dónde salía
// la plata, y luego no pudo corregir la cuenta. Anclado en código.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { cuentaDicha } from '@/lib/lucas/crear-prestamo'
import { entrada } from '@/lib/lucas/catalogo'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const CUENTAS = ['Nequi', 'Daviplata', 'Bancolombia', 'Nequi jaime']

describe('cuentaDicha', () => {
  it('sin decir de dónde sale: no', () => {
    expect(cuentaDicha('Préstale 1.500.000 a Carlos al 15 % quincenal, modo globo', CUENTAS)).toBe(false)
  })
  it('efectivo, una cuenta del negocio o el botón: sí', () => {
    for (const t of ['se lo di en efectivo', 'sale de caja', 'por Nequi', 'se lo mandé por bancolombia', 'Sale de Daviplata', 'Sale de Efectivo', 'por transferencia']) {
      expect(cuentaDicha(t, CUENTAS), t).toBe(true)
    }
  })
})

describe('el freno de la cuenta en la ruta', () => {
  it('crear_prestamo sin cuenta dicha, con cuentas en el negocio, no se ensaya: pregunta con botones de cuenta', () => {
    const r = leer('app/api/asistente/route.js')
    expect(r).toMatch(/if \(cuentas\.length && !cuentaDicha\(loQueDijo, cuentas\)\) return \{ ok: false, error: SIN_CUENTA \}/)
  })
})

describe('corregir la cuenta de un préstamo', () => {
  it('Lucas tiene la herramienta, del dueño, con tarjeta', () => {
    const e = entrada('cambiar_cuenta_prestamo')
    expect(e.tipo).toBe('accion')
    expect(e.roles).toEqual(['owner'])
    const ll = e.llamada({ prestamoId: 'cmpre1234567', cuentaId: 'efectivo', clienteNombre: 'Carlos' })
    expect(ll).toEqual({ method: 'PATCH', path: '/api/prestamos/cmpre1234567/cuenta', body: { cuenta: 'efectivo' } })
  })
  it('la ruta existe, es del dueño y usa la función del día abierto', () => {
    const r = leer('app/api/prestamos/[id]/cuenta/route.js')
    expect(r).toMatch(/session\.user\.rol !== 'owner'/)
    expect(r).toMatch(/cambiarCuentaDelDesembolso\(prisma,/)
  })
  it('el prompt prohíbe «anular y volver a crear» y los traslados para cuadrar', () => {
    const p = leer('lib/asistente.js')
    expect(p).toMatch(/NUNCA propongas anular o borrar un préstamo para volver a crearlo/)
    expect(p).toMatch(/cambiar_cuenta_prestamo/)
  })
})
