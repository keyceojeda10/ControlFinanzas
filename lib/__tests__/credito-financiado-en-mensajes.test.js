import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { referenciaDelCredito, camposDeLaReferencia } from '@/lib/prestamos/referencia'
import { generarTextoPlantilla } from '@/lib/whatsapp-plantillas'

/* Soporte de PRESTA MIL, 9 dic 2026: «Joseph está en $48.000. Yo le financié
 * esos $48.000. Le cobro $12.000 de intereses. Queda la cartulina en $60.000.
 * Pero le voy a enviar el comprobante y me sigue apareciendo $48.000.»
 * En un saldo financiado no salió plata: `montoPrestado` guarda la deuda vieja
 * y lo que el cliente reconoce es la cartulina nueva, deuda + interés. */
const leer = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')
const financiado = (extra = {}) => ({
  id: 'p5', montoPrestado: 48000, totalAPagar: 60000, interesFinanciado: 12000, totalPagado: 0,
  saldoPendiente: 60000, cuotaDiaria: 15000, frecuencia: 'semanal', diasPlazo: 28, modoInteres: 'fijo',
  estado: 'activo', fechaInicio: '2026-12-09T15:00:00.000Z', fechaFin: '2027-01-06T15:00:00.000Z',
  diasMora: 0, pagos: [], numeroCliente: 5, creditosCliente: 5, ...extra,
})

describe('un saldo financiado se nombra por la cartulina nueva', () => {
  it('la línea del crédito dice deuda + interés, no la deuda vieja', () => {
    expect(referenciaDelCredito(financiado())).toMatch(/^Crédito #5 · \$60\.000 del 9 dic/)
  })
  it('un préstamo normal sigue diciendo cuánto se prestó', () => {
    expect(referenciaDelCredito(financiado({ interesFinanciado: null }))).toMatch(/^Crédito #5 · \$48\.000 del 9 dic/)
    expect(referenciaDelCredito(financiado({ interesFinanciado: undefined }))).toMatch(/\$48\.000/)
  })
  it('financiado sin interés: la cartulina es la misma deuda', () => {
    expect(referenciaDelCredito(financiado({ interesFinanciado: 0, totalAPagar: 48000 }))).toMatch(/\$48\.000/)
  })
  it('«Crédito aprobado» no le dice «monto prestado» a un saldo financiado', () => {
    const t = generarTextoPlantilla('credito_aprobado', { cliente: { nombre: 'Yosser' }, prestamo: financiado(), orgNombre: 'PRESTA MIL' })
    expect(t).toContain('Crédito #5 · $60.000')
    expect(t).toContain('Saldo financiado: $48.000')
    expect(t).toContain('Interés: $12.000')
    expect(t).toContain('Total a pagar: $60.000')
    expect(t).not.toContain('Monto prestado')
  })
  it('un préstamo normal sigue con «Monto prestado»', () => {
    const t = generarTextoPlantilla('credito_aprobado', { cliente: { nombre: 'Yosser' }, prestamo: financiado({ interesFinanciado: null }), orgNombre: 'PRESTA MIL' })
    expect(t).toContain('Monto prestado: $48.000')
  })
})

describe('las APIs que copian campo a campo llevan lo que la línea necesita', () => {
  it('camposDeLaReferencia trae el total y la marca de financiado', () => {
    expect(camposDeLaReferencia(financiado())).toEqual({
      montoPrestado: 48000, fechaInicio: '2026-12-09T15:00:00.000Z', totalAPagar: 60000, interesFinanciado: 12000,
    })
  })
  it('Cobrar hoy y rutas la usan en vez de copiar solo monto y fecha', () => {
    for (const f of ['app/api/cobros-hoy/route.js', 'app/api/rutas/[id]/route.js']) {
      const src = leer(f)
      expect(src, f).not.toMatch(/camposDeNumero\(numeros, p\.id\), montoPrestado: p\.montoPrestado, fechaInicio: p\.fechaInicio/)
      expect((src.match(/\.\.\.camposDeLaReferencia\(p\)/g) ?? []).length, f).toBe(2)
    }
  })
  it('Cobrar hoy pide interesFinanciado a la base', () => {
    expect(leer('app/api/cobros-hoy/route.js')).toMatch(/montoPrestado: true, interesFinanciado: true,/)
  })
})
