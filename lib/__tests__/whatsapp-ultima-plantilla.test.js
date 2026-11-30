// PRESTA MIL (30 nov 2026): «que si yo ingreso al chat del cliente siempre me
// aparezca este [Pedir comprobante], para yo no andarlo buscando». Decisión de
// Carlos: la hoja recuerda el último mensaje mandado en cada pestaña.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { ultimaPlantilla, anotarUltimaPlantilla, plantillaAlAbrir } from '@/lib/whatsapp-cuenta-y-ultima'

function storageFalso() {
  const m = new Map()
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  }
}

beforeEach(() => {
  vi.stubGlobal('window', { localStorage: storageFalso() })
})

describe('el último mensaje, por negocio y pestaña', () => {
  it('sin nada guardado: null', () => expect(ultimaPlantilla('org1', 'cobro')).toBeNull())

  it('recuerda por pestaña y por negocio', () => {
    anotarUltimaPlantilla('org1', 'cobro', 'comprobante')
    anotarUltimaPlantilla('org1', 'atraso', 'mora_firme')
    expect(ultimaPlantilla('org1', 'cobro')).toBe('comprobante')
    expect(ultimaPlantilla('org1', 'atraso')).toBe('mora_firme')
    expect(ultimaPlantilla('org2', 'cobro')).toBeNull()
  })

  it('el mensaje libre no se recuerda', () => {
    anotarUltimaPlantilla('org1', 'cobro', 'comprobante')
    anotarUltimaPlantilla('org1', 'cobro', 'libre')
    expect(ultimaPlantilla('org1', 'cobro')).toBe('comprobante')
  })

  it('con el almacenamiento roto no lanza', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } } })
    expect(() => anotarUltimaPlantilla('org1', 'cobro', 'comprobante')).not.toThrow()
    expect(ultimaPlantilla('org1', 'cobro')).toBeNull()
  })

  it('un valor guardado que no es JSON no rompe', () => {
    window.localStorage.setItem('cf-wa-ultima-org1', '{roto')
    expect(ultimaPlantilla('org1', 'cobro')).toBeNull()
  })
})

describe('plantillaAlAbrir', () => {
  const lista = [{ id: 'visita' }, { id: 'comprobante' }, { id: 'libre' }]
  it('la recordada si está en la lista', () => expect(plantillaAlAbrir(lista, 'comprobante')).toBe('comprobante'))
  it('si no aplica a este cliente, la primera', () => expect(plantillaAlAbrir(lista, 'recordatorio')).toBe('visita'))
  it('sin recordada, la primera', () => expect(plantillaAlAbrir(lista, null)).toBe('visita'))
  it('lista vacía: null', () => expect(plantillaAlAbrir([], 'comprobante')).toBeNull())
})

describe('la hoja usa lo recordado y la cuenta (anclado en el código)', () => {
  const hoja = readFileSync(resolve(__dirname, '../../components/whatsapp/HojaWhatsApp.jsx'), 'utf8')
  it('abre en la recordada y la anota al mandar', () => {
    expect(hoja).toMatch(/plantillaAlAbrir\(/)
    expect(hoja).toMatch(/anotarUltimaPlantilla\(organizationId,\s*familiaViva,/)
  })
  it('la cuenta de la ruta entra al contexto y al texto con secciones', () => {
    expect(hoja).toMatch(/useCuentaDeLaRuta\(/)
    expect(hoja).toMatch(/cuentaTransferencia/)
    expect(hoja).toMatch(/conCuentaDeLaRuta\(/)
  })
})
