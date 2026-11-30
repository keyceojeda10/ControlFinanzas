// PRESTA MIL (30 nov 2026): «que yo le pueda poner el número de cuenta bancaria
// individual a cada ruta… son 10 rutas, yo le tengo a cada ruta una cuenta
// bancaria diferente». Decisión de Carlos: la cuenta va en TODOS los mensajes de
// cobro y de atraso, antes de la firma.
import { describe, it, expect } from 'vitest'
import { conCuentaDeLaRuta, generarTextoPlantilla } from '@/lib/whatsapp-plantillas'

const CUENTA = 'Nequi 300 123 4567 a nombre de Luis'
const LINEA = `Puedes transferir a: *${CUENTA}*`

describe('conCuentaDeLaRuta', () => {
  it('va antes de la firma', () => {
    const t = conCuentaDeLaRuta('Hola Ana\n\n¡Gracias!\n\n_PRESTA MIL_ 💼', 'comprobante', { cuentaTransferencia: CUENTA, orgNombre: 'PRESTA MIL' })
    expect(t).toBe(`Hola Ana\n\n¡Gracias!\n\n🏦 ${LINEA}\n\n_PRESTA MIL_ 💼`)
  })

  it('sin firma, va al final', () => {
    expect(conCuentaDeLaRuta('Hola Ana', 'visita', { cuentaTransferencia: CUENTA, orgNombre: '' }))
      .toBe(`Hola Ana\n\n🏦 ${LINEA}`)
  })

  it('en todas las de cobro y atraso', () => {
    for (const id of ['recordatorio', 'historial', 'visita', 'comprobante', 'mora_suave', 'mora_firme', 'mora_critica']) {
      expect(conCuentaDeLaRuta('Hola', id, { cuentaTransferencia: CUENTA }), id).toContain(LINEA)
    }
  })

  it('no en los recibos, ni en renovar, ni en el mensaje libre', () => {
    for (const id of ['pago_confirmacion', 'gracias_corto', 'credito_aprobado', 'oferta_credito', 'renovacion', 'felicitacion', 'libre']) {
      expect(conCuentaDeLaRuta('Hola', id, { cuentaTransferencia: CUENTA }), id).toBe('Hola')
    }
  })

  it('sin cuenta (o solo espacios) el mensaje queda igual', () => {
    for (const c of [null, undefined, '', '   ']) {
      expect(conCuentaDeLaRuta('Hola', 'comprobante', { cuentaTransferencia: c })).toBe('Hola')
    }
    expect(conCuentaDeLaRuta('Hola', 'comprobante', null)).toBe('Hola')
  })

  it('no la repite si ya está', () => {
    const una = conCuentaDeLaRuta('Hola', 'comprobante', { cuentaTransferencia: CUENTA })
    expect(conCuentaDeLaRuta(una, 'comprobante', { cuentaTransferencia: CUENTA })).toBe(una)
  })
})

describe('generarTextoPlantilla lleva la cuenta', () => {
  it('«Pedir comprobante» con la cuenta de la ruta', () => {
    const ctx = { cliente: { nombre: 'Ana' }, prestamo: null, orgNombre: 'PRESTA MIL', cuentaTransferencia: CUENTA }
    const t = generarTextoPlantilla('comprobante', ctx, 'org-prueba')
    expect(t).toContain(LINEA)
    expect(t.indexOf(LINEA)).toBeLessThan(t.lastIndexOf('_PRESTA MIL_'))
  })
})

describe('las tres vías que arman el texto ponen la cuenta', () => {
  const { readFileSync } = require('fs')
  const { resolve } = require('path')
  const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
  it('la hoja y el modal de «Editar las plantillas»', () => {
    expect(leer('components/whatsapp/HojaWhatsApp.jsx')).toMatch(/return conCuentaDeLaRuta\(conLineaDelCredito\(t, plantillaMotor\.id, ctx\?\.prestamo\), plantillaMotor\.id, ctx\)/)
    const modal = leer('components/ui/ModalWhatsAppTemplates.jsx')
    expect(modal.match(/conCuentaDeLaRuta\(conLineaDelCredito\(/g)).toHaveLength(2)
    expect(modal).toMatch(/cuentaTransferencia,\n\s*\}\), \[/)
    // y el botón directo de la ficha (mora, historial)
    expect(leer('components/ui/BotonWhatsApp.jsx')).toMatch(/tarjetaUrl: esRecibo \? tarjetaUrl : null, cuentaTransferencia \}/)
  })
})
