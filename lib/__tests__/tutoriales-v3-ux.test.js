// lib/__tests__/tutoriales-v3-ux.test.js
// Garantías de Fase A (26 dic 2026): ubicación sin toques accidentales,
// timing sin pop-ups intrusivos, telemetría `via` y reproductor vertical V3.

import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { PRIMERA_VEZ, volverDe, videoPorId, videosPara } from '@/lib/tutoriales/profe'

const sinComentarios = (src) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const leer = (rel) => sinComentarios(readFileSync(resolve(process.cwd(), rel), 'utf8'))

describe('Fase A · Tutoriales V3: ubicación, timing y reproductor', () => {
  it('EnlaceProfe ya no usa márgenes negativos invasivos (-13px)', () => {
    const src = leer('components/tutoriales/PiezasProfe.jsx')
    expect(src).not.toContain("margin: '-13px")
    expect(src).toContain('height: 32, margin: 0, padding:')
  })

  it('RegistrarCobro saca ¿Cómo se cobra? fuera de la caja dorada del monto', () => {
    const src = leer('components/pantallas/RegistrarCobro.jsx')
    const idxEnlace = src.indexOf('<EnlaceProfe id="prestamos-registrar-pago"')
    const idxRotuloMonto = src.indexOf('<Rotulo suave>Monto que recibiste</Rotulo>')
    expect(idxEnlace).toBeGreaterThan(0)
    expect(idxRotuloMonto).toBeGreaterThan(idxEnlace)
  })

  it('MenuCrear (+) no monta BotonMinutoProfe en filas rápidas', () => {
    const src = leer('components/pantallas/MenuCrear.jsx')
    expect(src).not.toContain('BotonMinutoProfe')
  })

  it('NovedadProfe no abre pop-ups automáticos al iniciar sesión', () => {
    const src = leer('components/tutoriales/NovedadProfe.jsx')
    expect(src).toContain('return null')
    expect(src).not.toContain('setTimeout(')
  })

  it('ProfeProvider envía `via` también al registrar tuto_visto', () => {
    const src = leer('components/tutoriales/ProfeProvider.jsx')
    expect(src).toContain('onVisto={() => marcarVisto(video.id, { origen: pathname, via: abierto.via })}')
  })

  it('ReproductorProfe usa altura móvil amplia para vertical V3, controles sin tapar subtítulos y copy sin "profe"', () => {
    const src = leer('components/tutoriales/ReproductorProfe.jsx')
    expect(src).toContain("min(54dvh, 470px)")
    expect(src).toContain("background: '#14151A', borderTop:")
    expect(src).toContain('Toca para activar el sonido')
    expect(src).not.toContain('Toca para oír al profe')
  })

  it('cobros-hoy muestra AvisoPrimeraVez de primer cobro y API calcula primeraVez.cobro', () => {
    expect(PRIMERA_VEZ.cobro).toMatchObject({ clave: 'cobro', video: 'prestamos-registrar-pago' })
    expect(leer('app/(dashboard)/cobros-hoy/page.jsx')).toContain('<AvisoPrimeraVez nombre="cobro"')
    expect(leer('app/api/tutoriales/route.js')).toContain('cobro: !algunPago')
  })

  it('rutas nuevas 2026 (/whatsapp y /socios) tienen texto de retorno en volverDe', () => {
    expect(volverDe('/whatsapp')).toBe('Volver al Centro de WhatsApp')
    expect(volverDe('/socios')).toBe('Volver a Socios')
  })

  it('catalogo.json tiene prestamos-registrar-pago actualizado al estándar V3 (79s, 5 capítulos)', () => {
    const v = videoPorId('prestamos-registrar-pago')
    expect(v.duracion).toBe(79)
    expect(v.capitulos).toHaveLength(5)
    expect(v.capitulos[0]).toEqual({ t: 0, titulo: 'Desde Cobrar hoy (1 toque)' })
    expect(v.capitulos[3].titulo).toBe('Desde Préstamos o Clientes')
  })

  it('catálogo consolidado 100 % V3: 19 videos visibles, 0 videos viejos y 3 nuevos 2026 con archivo físico', () => {
    const visibles = videosPara({ rol: 'owner' })
    expect(visibles).toHaveLength(19)
    for (const id of ['whatsapp-centro', 'socios-gestion', 'cobradores-control']) {
      expect(visibles.some((v) => v.id === id), id).toBe(true)
    }
    for (const v of visibles) {
      expect(existsSync(resolve(process.cwd(), 'public', v.src.replace(/^\//, ''))), v.src).toBe(true)
      expect(existsSync(resolve(process.cwd(), 'public', v.poster.replace(/^\//, ''))), v.poster).toBe(true)
    }
  })

  it('cobros-hoy separa HoyNoSeCobra del banner Centro de WhatsApp sin colisión vertical', () => {
    expect(leer('components/cf/HoyNoSeCobra.jsx')).toContain("margin: '8px 0 12px'")
    expect(leer('app/(dashboard)/cobros-hoy/page.jsx')).toContain('className="mt-3 mb-3"')
    expect(leer('app/(dashboard)/whatsapp/page.jsx')).toContain('profe={<PastillaProfe />}')
  })
})
