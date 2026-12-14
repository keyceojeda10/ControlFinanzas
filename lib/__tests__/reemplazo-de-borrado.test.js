import { describe, it, expect } from 'vitest'
import { nombreDelDesembolso, mismoNombre, ajusteDelReemplazo } from '@/lib/dinero/reemplazo-borrado'

/* 14 dic 2026. «Borrar y volver a crear» un préstamo de un día cerrado cuenta
 * la plata DOS veces (el borrado no devuelve el desembolso, y el nuevo sale
 * otra vez). Prestamos juan: 19 casos, $24.096.600. Desde el 16 nov, 214
 * borrados de día cerrado en el sistema y «Corregir el préstamo» usado 2 veces.
 * Al crear, la app pregunta si el nuevo reemplaza al borrado. */

describe('el nombre del cliente sale de la descripción del desembolso', () => {
  it('las tres formas de desembolso', () => {
    expect(nombreDelDesembolso('Desembolso préstamo a Magdalena vecina')).toBe('Magdalena vecina')
    expect(nombreDelDesembolso('Desembolso (carga masiva) - JOSE RICAURTE')).toBe('JOSE RICAURTE')
    expect(nombreDelDesembolso('Desembolso por renovación - Ana Ruiz')).toBe('Ana Ruiz')
    expect(nombreDelDesembolso('Desembolso préstamo a Luz (descontado seguro $50.000)')).toBe('Luz')
  })
  it('compara sin tildes, mayúsculas ni espacios de más', () => {
    expect(mismoNombre('Juan David  amigo de Jhonny', 'juan david amigo de jhonny')).toBe(true)
    expect(mismoNombre('Elizabeth Cataño', 'elizabeth catano')).toBe(true)
    expect(mismoNombre('Elizabeth', 'Elizabeth cataño')).toBe(false)
  })
})

describe('ajusteDelReemplazo: lo que el nuevo debe mover menos lo que ya movió el viejo', () => {
  it('mismo monto y sin cobros: nada que ajustar (caso Magdalena)', () => {
    expect(ajusteDelReemplazo({ salio: 3000000, cobrado: 0, monto: 3000000, abono: 0 })).toBe(0)
  })
  it('el nuevo es más chico: vuelve la diferencia a la caja (caso Cacha: 1.130.000 → 830.000)', () => {
    expect(ajusteDelReemplazo({ salio: 1130000, cobrado: 0, monto: 830000, abono: 0 })).toBe(300000)
  })
  it('el nuevo es más grande: sale la diferencia', () => {
    expect(ajusteDelReemplazo({ salio: 500000, cobrado: 0, monto: 600000, abono: 0 })).toBe(-100000)
  })
  it('con cobros del viejo pasados como «ya pagó» iguales: nada', () => {
    expect(ajusteDelReemplazo({ salio: 1000000, cobrado: 653600, monto: 1000000, abono: 653600 })).toBe(0)
  })
  it('el «ya pagó» nuevo es menor que lo cobrado del viejo: esa plata ya se contó de más', () => {
    expect(ajusteDelReemplazo({ salio: 1000000, cobrado: 653600, monto: 1000000, abono: 580000 })).toBe(-73600)
  })
})

import { borradosParaReemplazar } from '@/lib/dinero/reemplazo-borrado'
import { readFileSync } from 'node:fs'

function dbFalsa({ logs, prestamos = [], movs }) {
  return {
    actividadLog: {
      findMany: async () => logs,
      findFirst: async ({ where }) => logs.find((l) => l.entidadId === where.entidadId && l.detalle?.includes(where.detalle.contains)) ?? null,
    },
    prestamo: { findFirst: async ({ where }) => prestamos.find((p) => p.id === where.id) ?? null },
    movimientoCapital: { findMany: async ({ where }) => movs.filter((m) => m.referenciaId === where.referenciaId) },
  }
}
const desembolso = (ref, monto, nombre = 'Magdalena vecina') => ({ referenciaId: ref, tipo: 'desembolso', monto, descripcion: `Desembolso préstamo a ${nombre}`, noMueveCapital: false, saldoAnterior: 10000000, saldoNuevo: 10000000 - monto })
const log = (id, userId = 'u1') => ({ entidadId: id, createdAt: new Date(), userId, detalle: 'Préstamo de Magdalena vecina eliminado — NO se devolvieron $3.000.000 al capital' })

describe('borradosParaReemplazar', () => {
  it('encuentra el borrado del mismo cliente con la plata contada', async () => {
    const db = dbFalsa({ logs: [log('viejo')], movs: [desembolso('viejo', 3000000)] })
    const r = await borradosParaReemplazar(db, { organizationId: 'o', clienteNombre: 'magdalena vecina' })
    expect(r).toEqual([expect.objectContaining({ id: 'viejo', salio: 3000000, cobrado: 0, borradoPor: 'u1' })])
  })
  it('lo cobrado del viejo sale de sus pagos con asiento', async () => {
    const cobro = { referenciaId: 'viejo', tipo: 'pago', monto: 400000, noMueveCapital: false, saldoAnterior: 1, saldoNuevo: 400001 }
    const db = dbFalsa({ logs: [log('viejo')], movs: [desembolso('viejo', 1000000), cobro] })
    const [r] = await borradosParaReemplazar(db, { organizationId: 'o', clienteNombre: 'Magdalena vecina' })
    expect(r).toMatchObject({ salio: 1000000, cobrado: 400000 })
  })
  it('otro cliente, uno ya reemplazado o uno ya saldado no se ofrecen', async () => {
    const reemplazado = { entidadId: 'b', createdAt: new Date(), userId: 'u1', detalle: 'Préstamo de Magdalena vecina corregido: lo reemplaza x' }
    const saldado = { referenciaId: 'c', tipo: 'pago', monto: 500000, noMueveCapital: false, saldoAnterior: 1, saldoNuevo: 500001 }
    const db = dbFalsa({
      logs: [log('a'), log('b'), reemplazado, log('c')],
      movs: [desembolso('a', 100, 'Otra persona'), desembolso('b', 200000), desembolso('c', 500000), saldado],
    })
    expect(await borradosParaReemplazar(db, { organizationId: 'o', clienteNombre: 'Magdalena vecina' })).toEqual([])
  })
})

describe('el servidor', () => {
  const src = readFileSync('app/api/prestamos/route.js', 'utf8')
  it('acepta reemplazaBorrado y lo valida con el detector', () => {
    expect(src).toMatch(/borradosParaReemplazar\(prisma, \{ organizationId, clienteNombre: cliente\.nombre, id: reemplazaBorrado \}\)/)
    expect(src).toMatch(/correccion = \{ salio: borrado\.salio, cobrado: borrado\.cobrado, reemplazo: true \}/)
  })
  it('no intenta borrar otra vez un préstamo que ya no existe', () => {
    expect(src).toMatch(/if \(corrigeA\) \{\s*await tx\.pago\.deleteMany\(\{ where: \{ prestamoId: corrigeA \} \}\)/)
  })
  it('deja la marca que saca al viejo de «Salió y no volvió»', () => {
    expect(src).toMatch(/accion: 'eliminar_prestamo', entidadTipo: 'prestamo', entidadId: idReemplazado/)
  })
})
