import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { yaPrestoNuevo } from '@/lib/dinero/plata-de-hoy'

/* Revisión final (4 dic 2026). La hoja es para el PRIMER préstamo nuevo (spec
   2026-12-04-capital-correcto, «La hoja»). Mirando solo `yaDijoSuPlata`, un
   negocio de marzo con 208 préstamos y la caja llevada con ajustes —nunca un
   capital_inicial— la vería en el próximo préstamo y, al contestar, se le
   rehacía la caja: 148 negocios así en producción, 21 activos este mes. */

const falsa = ({ movs = [], abonoPrevio = [] }) => ({
  movimientoCapital: {
    findMany: async ({ where }) => (where.OR
      ? movs.filter((m) => where.referenciaId.in.includes(m.referenciaId) && /\((carga masiva|préstamo corregido)\)/.test(m.descripcion))
      : movs),
  },
  pago: { findMany: async () => abonoPrevio.map((prestamoId) => ({ prestamoId })) },
})
const d = (referenciaId, descripcion, extra = {}) => ({ tipo: 'desembolso', referenciaTipo: 'prestamo', referenciaId, descripcion, ajusteArranqueRuta: false, ...extra })

describe('¿ya prestó algo nuevo?', () => {
  it('sin préstamos: no', async () => {
    expect(await yaPrestoNuevo(falsa({}), 'o')).toBe(false)
  })
  it('solo el cuaderno (carga masiva, abono previo, reserva de ruta): no', async () => {
    expect(await yaPrestoNuevo(falsa({ movs: [
      d('p1', 'Desembolso (carga masiva) - Ana'),
      d('p2', 'Desembolso préstamo a Luis'),
      d('p3', 'Reserva de la ruta', { ajusteArranqueRuta: true }),
    ], abonoPrevio: ['p2'] }), 'o')).toBe(false)
  })
  it('un préstamo nuevo de verdad: sí', async () => {
    expect(await yaPrestoNuevo(falsa({ movs: [d('p1', 'Desembolso (carga masiva) - Ana'), d('p9', 'Desembolso préstamo a Rosa')] }), 'o')).toBe(true)
  })
})

const leer = (p) => readFileSync(join(process.cwd(), p), 'utf8')
describe('la hoja y el servidor lo respetan', () => {
  it('la ruta lo dice', () => {
    expect(leer('app/api/capital/plata-de-hoy/route.js')).toContain('Response.json({ falta, saldo, yaLaDijo, yaPrestoNuevo: prestoNuevo, cuentas })')
  })
  it('el formulario no pide la plata a quien ya prestó', () => {
    expect(leer('app/(dashboard)/prestamos/nuevo/page.jsx')).toContain('setYaDijoLaPlata(d.yaLaDijo || d.yaPrestoNuevo === true)')
  })
  it('el servidor no asienta la foto si ya prestó algo nuevo', () => {
    expect(leer('app/api/prestamos/route.js')).toContain('if (asentarPlata && !(await yaDijoSuPlata(tx, organizationId)) && !(await yaPrestoNuevo(tx, organizationId))) {')
  })
})
