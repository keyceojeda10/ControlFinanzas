import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const leer = (p) => readFileSync(join(process.cwd(), p), 'utf8')

/* 4 dic 2026: quien está en la prueba gratis nunca ha pagado; no «renueva»,
   elige un plan. Criterio único: `planPagado === false` (/api/pagos/estado). */
describe('en prueba se elige plan, no se renueva', () => {
  it('Inicio: la banda dice «Elegir plan» y «de tu prueba gratis»', () => {
    const s = leer('app/(dashboard)/dashboard/page.jsx')
    expect(s).toContain('enPrueba={susInfo.planPagado === false}')
    expect(s).toContain("? 'de tu prueba gratis'")
    expect(s).toContain("{automatico ? 'Automático' : enPrueba ? 'Elegir plan' : 'Renovar'}")
  })

  it('Inicio: el cobro automático se nombra sin «se cobra solo»', () => {
    const s = leer('app/(dashboard)/dashboard/page.jsx')
    expect(s).toContain("? `Cobro automático · ${cobro.rotulo || 'tu medio de pago'}`")
    expect(s).not.toContain('`Se cobra solo a')
  })

  it('aviso del armazón: franja y ventana del último día', () => {
    const s = leer('components/layout/SuscripcionBanner.jsx')
    expect(s).toContain('const enPrueba = estado.planPagado === false')
    expect(s).toContain("{enPrueba ? 'Elegir plan' : 'Renovar ahora'}")
    expect(s).toContain("{enPrueba ? 'Elegir mi plan' : 'Renovar mi plan'}")
    expect(s).not.toContain('se renueva solo')
  })

  it('pantalla de vencido: título, botón y WhatsApp', () => {
    const s = leer('app/suscripcion-vencida/page.jsx')
    expect(s).toContain("const enPrueba = estado?.planPagado === false && !rechazo")
    expect(s).toContain("const textoBoton = enPrueba ? 'Elegir mi plan' : 'Renovar mi plan'")
    expect(s).toMatch(/\n\s*\{textoBoton\}\n/)
    expect(s).toContain("'Hola, terminó mi prueba gratis de Control Finanzas. Quiero elegir un plan.'")
    // El enlace del profe busca el tramo del video por este texto: no cambia.
    expect(s).toContain('junto="Renovar mi plan" pregunta')
  })
  it('la ventana del último día se anuncia como ventana: la promo no se le encima', () => {
    const s = leer('components/layout/SuscripcionBanner.jsx')
    expect(s).toMatch(/<div role="dialog" aria-modal="true" aria-label=\{enPrueba \?/)
    expect(leer('components/cf/PromoFinDeAno.jsx')).toContain(`document.querySelector('[role="dialog"][aria-modal="true"]')`)
    // «35 %» no se parte en dos renglones.
    expect(s).toContain('te sale {estado.ofertaNequi}\u00a0% más barato.')
  })
  it('vencida la prueba, la promo no dice «tu prueba gratis sigue» ni la pantalla «renovar»', () => {
    const promo = leer('components/cf/PromoFinDeAno.jsx')
    expect(promo).toContain('const pruebaVigente = enPrueba && !!estado.fechaVencimiento && new Date(estado.fechaVencimiento) > new Date()')
    expect(promo).toMatch(/\{pruebaVigente && \(\n\s*<span[^>]*>\n\s*Hoy no se te cobra nada/)
    const v = leer('app/suscripcion-vencida/page.jsx')
    expect(v).toContain("{enPrueba ? 'Plan de tu prueba' : 'Plan anterior'}")
    expect(v).toContain("{enPrueba ? 'Al elegir tu plan' : 'Al renovar'} todo vuelve")
  })
})
