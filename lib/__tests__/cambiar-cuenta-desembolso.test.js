// Carlos, 5 dic 2026 (captura de producción): creó un préstamo por Lucas, la plata
// salió por Nequi y quedó en efectivo. Pidió corregirlo y Lucas no tenía cómo; ofreció
// «anular y volver a crear» (doble desembolso) y un traslado al revés.
// Las dos cajas y el desglose por cuenta leen la cuenta del MOVIMIENTO de desembolso:
// cambiarla ahí corrige todo sin movimientos nuevos ni tocar el capital.
import { describe, it, expect } from 'vitest'
import { cambiarCuentaDelDesembolso } from '@/lib/dinero/cambiar-cuenta-desembolso'

const AHORA = Date.parse('2026-12-05T18:00:00Z') // 1 p. m. en Bogotá
function db({ movs, cuentas = [{ id: 'cmnequi00001', organizationId: 'o1', activo: true, nombre: 'Nequi' }], prestamo = { id: 'p1', organizationId: 'o1', estado: 'activo' } }) {
  const actualizados = []
  const d = {
    prestamo: { findFirst: async ({ where }) => (where.id === prestamo.id && where.organizationId === prestamo.organizationId ? prestamo : null) },
    metodoPago: { findFirst: async ({ where }) => cuentas.find((c) => c.id === where.id && c.organizationId === where.organizationId && c.activo) ?? null },
    movimientoCapital: {
      findMany: async () => movs,
      updateMany: async ({ where, data }) => { actualizados.push({ ids: where.id.in, data }); return { count: where.id.in.length } },
    },
    $transaction: async (fn) => fn(d),
  }
  return { d, actualizados }
}
const desembolso = (extra = {}) => ({ id: 'm1', createdAt: new Date('2026-12-05T17:00:00Z'), monto: 1500000, metodoPago: 'efectivo', metodoPagoId: null, ajusteArranqueRuta: false, ...extra })

describe('cambiarCuentaDelDesembolso', () => {
  it('de efectivo a Nequi: cambia la cuenta del movimiento y nada más', async () => {
    const { d, actualizados } = db({ movs: [desembolso()] })
    const r = await cambiarCuentaDelDesembolso(d, { organizationId: 'o1', prestamoId: 'p1', cuenta: 'cmnequi00001', pais: 'co', ahora: AHORA })
    expect(r.ok).toBe(true)
    expect(actualizados).toEqual([{ ids: ['m1'], data: { metodoPago: 'transferencia', metodoPagoId: 'cmnequi00001' } }])
    expect(r.cuentaNombre).toBe('Nequi')
  })
  it('a efectivo: metodoPago efectivo sin id', async () => {
    const { d, actualizados } = db({ movs: [desembolso({ metodoPago: 'transferencia', metodoPagoId: 'cmnequi00001' })] })
    const r = await cambiarCuentaDelDesembolso(d, { organizationId: 'o1', prestamoId: 'p1', cuenta: 'efectivo', pais: 'co', ahora: AHORA })
    expect(r.ok).toBe(true)
    expect(actualizados[0].data).toEqual({ metodoPago: 'efectivo', metodoPagoId: null })
  })
  it('un préstamo de otro día no se toca: esa caja ya se contó y se entregó', async () => {
    const { d, actualizados } = db({ movs: [desembolso({ createdAt: new Date('2026-12-03T17:00:00Z') })] })
    const r = await cambiarCuentaDelDesembolso(d, { organizationId: 'o1', prestamoId: 'p1', cuenta: 'cmnequi00001', pais: 'co', ahora: AHORA })
    expect(r.ok).toBe(false)
    expect(r.status).toBe(409)
    expect(actualizados).toHaveLength(0)
  })
  it('una cuenta que no es del negocio (o está apagada) no entra', async () => {
    const { d } = db({ movs: [desembolso()] })
    const r = await cambiarCuentaDelDesembolso(d, { organizationId: 'o1', prestamoId: 'p1', cuenta: 'cmotraorg001', pais: 'co', ahora: AHORA })
    expect(r.ok).toBe(false)
    expect(r.status).toBe(400)
  })
  it('un préstamo de otro negocio: 404', async () => {
    const { d } = db({ movs: [desembolso()] })
    const r = await cambiarCuentaDelDesembolso(d, { organizationId: 'otra', prestamoId: 'p1', cuenta: 'efectivo', pais: 'co', ahora: AHORA })
    expect(r.status).toBe(404)
  })
  it('sin desembolso (migrado o pendiente): no hay qué cambiar', async () => {
    const { d } = db({ movs: [] })
    const r = await cambiarCuentaDelDesembolso(d, { organizationId: 'o1', prestamoId: 'p1', cuenta: 'efectivo', pais: 'co', ahora: AHORA })
    expect(r.ok).toBe(false)
  })
})
