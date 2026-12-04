// Promo de fin de año (decisión de Carlos, 1 dic 2026): la oferta del 35 % por
// dejar el Nequi para el pago automático, con fecha límite real, flotando en el
// Inicio, también para los vencidos de 30 días o menos.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { entraEnPromoFinDeAno, promoFinDeAnoVigente, diasQuedanPromo, seMuestraPromo } from '@/lib/seguimiento/promo-fin-de-ano'
import { debeAbrirseVentanaNequi } from '@/lib/oferta-nequi-aviso'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const D = (s) => new Date(s)
const hoy = D('2026-12-05T15:00:00Z')

describe('la fecha es de verdad', () => {
  it('del 1 al 31 de diciembre en Bogotá, ni un minuto más', () => {
    expect(promoFinDeAnoVigente(D('2026-11-30T23:00:00Z'))).toBe(false) // 30 nov, 6 p. m. en Bogotá
    expect(promoFinDeAnoVigente(D('2026-12-01T05:00:00Z'))).toBe(true)
    expect(promoFinDeAnoVigente(D('2027-01-01T04:59:00Z'))).toBe(true) // 31 dic, 11:59 p. m.
    expect(promoFinDeAnoVigente(D('2027-01-01T05:00:00Z'))).toBe(false)
  })
  it('cuenta los días que quedan, el de hoy incluido', () => {
    expect(diasQuedanPromo(D('2026-12-01T15:00:00Z'))).toBe(31)
    expect(diasQuedanPromo(D('2026-12-31T15:00:00Z'))).toBe(1)
    expect(diasQuedanPromo(D('2027-01-02T15:00:00Z'))).toBe(0)
  })
})

describe('a quién le sale', () => {
  const base = { ahora: hoy, ofertaNequi: null, conCobroAutomatico: false, preferencialVigente: false }
  it('paga a mano, en prueba, o vencido hace 30 días o menos', () => {
    expect(entraEnPromoFinDeAno({ ...base, fechaVencimiento: D('2026-12-20T05:00:00Z') })).toBe(true)
    expect(entraEnPromoFinDeAno({ ...base, ofertaNequi: 'disponible', fechaVencimiento: D('2026-12-20T05:00:00Z') })).toBe(true)
    expect(entraEnPromoFinDeAno({ ...base, fechaVencimiento: D('2026-11-10T05:00:00Z') })).toBe(true) // vencido hace 25 días
  })
  it('no: vencido hace más de 30 días, con cobro automático, ya usó la oferta, o con precio preferencial', () => {
    expect(entraEnPromoFinDeAno({ ...base, fechaVencimiento: D('2026-10-20T05:00:00Z') })).toBe(false)
    expect(entraEnPromoFinDeAno({ ...base, conCobroAutomatico: true, fechaVencimiento: D('2026-12-20T05:00:00Z') })).toBe(false)
    expect(entraEnPromoFinDeAno({ ...base, ofertaNequi: 'aplicada', fechaVencimiento: D('2026-12-20T05:00:00Z') })).toBe(false)
    expect(entraEnPromoFinDeAno({ ...base, ofertaNequi: 'sin_aplicar', fechaVencimiento: D('2026-12-20T05:00:00Z') })).toBe(false)
    expect(entraEnPromoFinDeAno({ ...base, preferencialVigente: true, fechaVencimiento: D('2026-12-20T05:00:00Z') })).toBe(false)
    expect(entraEnPromoFinDeAno({ ...base, fechaVencimiento: null })).toBe(false)
  })
  it('en enero, a nadie', () => {
    expect(entraEnPromoFinDeAno({ ...base, ahora: D('2027-01-02T15:00:00Z'), fechaVencimiento: D('2027-01-20T05:00:00Z') })).toBe(false)
  })
})

describe('una sola oferta en pantalla', () => {
  it('con la promo, la ventana semanal del 35 % no sale', () => {
    const estado = { ofertaNequi: 35, diasRestantes: 10, fechaVencimiento: '2026-12-15T05:00:00Z', ofertaVistaAt: null }
    expect(debeAbrirseVentanaNequi(estado, { rol: 'owner' })).toBe(true)
    expect(debeAbrirseVentanaNequi({ ...estado, promoFinDeAno: { pct: 35 } }, { rol: 'owner' })).toBe(false)
  })
})

describe('cableado (anclado en el código)', () => {
  it('el servidor decide con la misma regla al mostrar y al aplicar', () => {
    const estado = leer('app/api/pagos/estado/route.js')
    expect(estado).toMatch(/const promo = !segundoMes && entraEnPromoFinDeAno\(\{/)
    // Sin rebaja de verdad no hay promo: el título no puede prometer lo que no es.
    expect(estado).toMatch(/&& !!precioDeLaOferta\(proximoCobro, PROMO_FIN_DE_ANO\.pct\)/)
    expect(estado).toMatch(/promoFinDeAno: promo \? \{ pct: PROMO_FIN_DE_ANO\.pct/)
    expect(estado).toMatch(/\(promo \|\| seguimiento\?\.ofertaNequi === 'disponible'\) \? DESCUENTO_NEQUI \* 100/)
    const aplicar = leer('lib/seguimiento/oferta-nequi.js')
    expect(aplicar).toMatch(/if \(porPromo && !entraEnPromoFinDeAno\(\{ ahora, ofertaNequi: seg\?\.ofertaNequi \?\? null, fechaVencimiento: org\.suscripciones\[0\]\?\.fechaVencimiento \?\? null \}\)\)/)
    expect(aplicar).toMatch(/`Promo de fin de año \$\{descuento \* 100\} % por Nequi guardado`/)
  })
  it('la tarjeta: solo en el Inicio, solo el dueño, sin bloquear otras ventanas', () => {
    const t = leer('components/cf/PromoFinDeAno.jsx')
    expect(t).toMatch(/const enInicio = pathname === '\/dashboard'/)
    expect(t).toMatch(/if \(rol !== 'owner' \|\| !organizationId \|\| !enInicio\) return/)
    expect(t).not.toMatch(/<div role="dialog"/)
    expect(t).toMatch(/<div role="region" aria-label="Promo de fin de año">/)
    expect(t).toMatch(/href="\/configuracion\/plan\?suscribir=1"/)
    expect(leer('app/(dashboard)/layout.jsx')).toMatch(/<PromoFinDeAno \/>/)
    expect(leer('app/suscripcion-vencida/page.jsx')).toMatch(/\{cargado && !puedeCobrar && estado\?\.promoFinDeAno && \(/)
    // Con la promo, «Renovar» es secundario: un solo botón dorado.
    expect(leer('app/suscripcion-vencida/page.jsx')).toMatch(/>\s*\{enPrueba \? 'Elegir plan sin el descuento' : 'Renovar sin el descuento'\}\s*<\/Link>/)
    expect(leer('app/suscripcion-vencida/page.jsx')).toMatch(/\{cargado && !puedeCobrar && !estado\?\.promoFinDeAno && \(/)
  })
})

describe('la cifra que se promete es la que se cobra', () => {
  // `aplicarOfertaNequi`: preferencial = lista − % (precioConDescuento); los adicionales aparte.
  it('el % va sobre la lista del plan, no sobre un próximo cobro ya rebajado (caso del espejo)', async () => {
    const { precioDeLaOferta } = await import('@/lib/oferta-nequi-aviso')
    // Pagó $51.400 la última vez («por revisar»): con 35 % se cobraría $51.400, no $33.400.
    expect(precioDeLaOferta({ monto: 51400, lista: 79000, adicionales: 0 }, 35)).toBeNull()
    expect(precioDeLaOferta({ monto: 39000, lista: 39000, adicionales: 0 }, 35)).toEqual({ normal: 39000, conOferta: 25400 })
    // Con adicionales: el descuento no los toca.
    expect(precioDeLaOferta({ monto: 49000, lista: 39000, adicionales: 10000 }, 35)).toEqual({ normal: 49000, conOferta: 35400 })
    expect(precioDeLaOferta({ monto: 79000, lista: 79000, adicionales: 0 }, 50)).toEqual({ normal: 79000, conOferta: 39500 })
    expect(precioDeLaOferta(null, 35)).toBeNull()
  })
  it('las tres pantallas usan esa cuenta', () => {
    for (const f of ['components/cf/PromoFinDeAno.jsx', 'components/cf/AvisoOfertaNequi.jsx', 'components/pagos/SegundoMesMitad.jsx']) {
      expect(leer(f), f).toMatch(/precioDeLaOferta\(/)
      expect(leer(f), f).not.toMatch(/precioConOferta\(/)
    }
  })
})

describe('a quien está en prueba no se le asusta (1 dic 2026, reporte a soporte)', () => {
  it('en prueba solo en los últimos 3 días; pagando, siempre', () => {
    expect(seMuestraPromo({ planPagado: false, diasRestantes: 12 })).toBe(false)
    expect(seMuestraPromo({ planPagado: false, diasRestantes: 4 })).toBe(false)
    expect(seMuestraPromo({ planPagado: false, diasRestantes: 3 })).toBe(true)
    expect(seMuestraPromo({ planPagado: false, diasRestantes: -5 })).toBe(true) // vencida: su pantalla
    expect(seMuestraPromo({ planPagado: true, diasRestantes: 25 })).toBe(true)
  })
  it('la tarjeta lo dice primero, y se esconde mientras se escribe', () => {
    const t = leer('components/cf/PromoFinDeAno.jsx')
    expect(t).toMatch(/Hoy no se te cobra nada: tu prueba gratis sigue hasta el \{/)
    expect(t).toMatch(/if \(!estado \|\| !modo \|\| !enInicio \|\| escribiendo \|\| typeof document === 'undefined'\) return null/)
    expect(leer('app/api/pagos/estado/route.js')).toMatch(/&& seMuestraPromo\(\{\n\s+planPagado: Number\(subPrincipal\.montoCOP\) > 0,/)
  })
})
