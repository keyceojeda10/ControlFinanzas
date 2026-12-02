// PRESTA MIL (2 dic 2026), segunda vez: «necesito que salga primero el que dice
// confirmar su transferencia, mandar capture». Recordar el último (30 nov) era por
// teléfono y solo tras mandarlo una vez. Ahora el negocio elige cuál va primero.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { plantillasDeFamilia, PRIMERAS_DE_COBRO } from '@/lib/adaptadores/plantillas-wa'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const ctx = () => ({ cliente: { nombre: 'Ana' }, prestamo: null, orgNombre: 'PRESTA MIL' })

describe('el mensaje que sale primero en «Cobro»', () => {
  it('sin elegir, el orden de siempre', () => {
    expect(plantillasDeFamilia('cobro', ctx(), 'org')[0].id).not.toBe('comprobante')
  })
  it('elegido «Pedir comprobante», va primero y los demás siguen en su orden', () => {
    const normal = plantillasDeFamilia('cobro', ctx(), 'org').map((x) => x.id)
    const ids = plantillasDeFamilia('cobro', ctx(), 'org', { primera: 'comprobante' }).map((x) => x.id)
    expect(ids[0]).toBe('comprobante')
    expect(ids.slice(1)).toEqual(normal.filter((x) => x !== 'comprobante'))
  })
  it('un id que no es de la pestaña no cambia nada', () => {
    expect(plantillasDeFamilia('cobro', ctx(), 'org', { primera: 'mora_firme' }).map((x) => x.id))
      .toEqual(plantillasDeFamilia('cobro', ctx(), 'org').map((x) => x.id))
  })
  it('solo se aceptan las de «Cobro»', () => {
    expect(PRIMERAS_DE_COBRO).toEqual(['recordatorio', 'historial', 'visita', 'comprobante'])
  })
})

describe('cableado (anclado en el código)', () => {
  it('la hoja: lo del negocio manda sobre lo recordado en el teléfono', () => {
    const h = leer('components/whatsapp/HojaWhatsApp.jsx')
    expect(h).toMatch(/const primeraDelNegocio = familiaViva === 'cobro' \? \(waPrimeraCobro \|\| null\) : null/)
    expect(h).toMatch(/open && !primeraDelNegocio \? ultimaPlantilla\(organizationId, familiaViva\) : null/)
    expect(h.match(/plantillasDeFamilia\(familiaViva, ctx, organizationId, \{ primera: primeraDelNegocio \}\)/g)).toHaveLength(3)
  })
  it('viaja en la sesión, se guarda validado y está en Configuración', () => {
    expect(leer('hooks/useAuth.js')).toMatch(/waPrimeraCobro: user\?\.waPrimeraCobro \?\? null,/)
    expect(leer('lib/auth.js')).toMatch(/token\.waPrimeraCobro  = fresh\.organization\?\.waPrimeraCobro \?\? null/)
    expect(leer('lib/auth-sesion.js')).toMatch(/waPrimeraCobro:\s+user\.organization\?\.waPrimeraCobro \?\? null,/)
    expect(leer('lib/token-de-sesion.js')).toMatch(/token\.waPrimeraCobro\s+= user\.waPrimeraCobro \?\? null/)
    expect(leer('app/api/configuracion/organizacion/route.js')).toMatch(/waPrimeraCobro: PRIMERAS_DE_COBRO\.includes\(waPrimeraCobro\) \? waPrimeraCobro : null/)
    expect(leer('app/(dashboard)/configuracion/page.jsx')).toMatch(/<PrimeraDeCobro\n\s+valor=\{org\?\.waPrimeraCobro \?\? null\}/)
    expect(leer('prisma/schema.prisma')).toMatch(/waPrimeraCobro\s+String\?\s+@db\.VarChar\(40\)/)
  })
})
