// lib/__tests__/tanda-1c-editorial-referidos.test.js
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { linkDeReferido, mensajeWhatsAppReferido } from '@/components/referidos/TarjetaReferidos'

const leer = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')

describe('#4 MonedaCF editorial y cierre de costuras UI (Bloque 1)', () => {
  it('MonedaCF elimina cachetes rosados y estrellitas de colores, y usa marca oficial CF en las 5 poses', () => {
    const src = leer('components/ui/MonedaCF.jsx')
    expect(src).not.toContain('#ff6b8a')
    expect(src).not.toContain('#a78bfa')
    expect(src).toContain('function MarcaCF')
    for (const pose of ['vacia', 'celebra', 'busca', 'guia']) {
      expect(src).toContain(`pose === '${pose}'`)
    }
  })

  it('Chip, SegmentedControl, EmptyState y AiTipBanner usan tokens 2026 sin tamaños decimales', () => {
    for (const f of [
      'components/ui/Chip.jsx',
      'components/ui/SegmentedControl.jsx',
      'components/ui/EmptyState.jsx',
      'components/ui/AiTipBanner.jsx',
      'components/caja/CajaCobradorDetalle.jsx',
      'components/clientes/ClienteForm.jsx',
      'components/capital/CapitalTab.jsx',
      'components/dashboard/BannerSugerencias.jsx',
    ]) {
      expect(leer(f), `${f} conservó un tamaño decimal`).not.toMatch(/text-\[\d+\.\d+px\]/)
    }
    expect(leer('components/ui/Chip.jsx')).toContain("background: 'var(--cf-ink)'")
    expect(leer('components/ui/SegmentedControl.jsx')).toContain("background: 'var(--cf-ink)'")
    expect(leer('components/ui/AiTipBanner.jsx')).toContain("background: 'var(--cf-gold-tint)'")
  })

  it('Configuración ya no tiene títulos ni nombres de referidos con text-white invisible en modo claro', () => {
    const cfg = leer('app/(dashboard)/configuracion/page.jsx')
    expect(cfg).not.toMatch(/text-white/)
    expect(leer('app/(dashboard)/clientes/[id]/page.jsx')).not.toContain('bg-[rgba(255,255,255,0.03)]')
    expect(leer('app/(dashboard)/prestamos/[id]/page.jsx')).not.toContain('#2563eb')
    expect(leer('app/(dashboard)/soporte/[id]/page.jsx')).not.toContain('rgba(139,92,246')
    expect(leer('app/registro/RegistroForm.jsx')).not.toContain('--color-accent')
  })
})

describe('#5 Motor Boca a Boca · Referidos visibles en Más y Configuración', () => {
  it('genera link y mensaje persuasivo de WhatsApp con el código del dueño', () => {
    const link = linkDeReferido('ELDORADO26')
    expect(link).toBe('https://app.control-finanzas.com/registro?ref=ELDORADO26')
    expect(linkDeReferido(null)).toBe('')
    const msg = mensajeWhatsAppReferido(link)
    expect(msg).toContain('Control Finanzas')
    expect(msg).toContain(link)
  })

  it('PantallaMas muestra TarjetaReferidos solo para dueños y enlaza a /configuracion?s=plan#referidos', () => {
    const mas = leer('components/pantallas/PantallaMas.jsx')
    expect(mas).toContain('<TarjetaReferidos compacto onVerDetalle={ir(\'/configuracion?s=plan#referidos\')} />')
    // El bloque de cobrador hace return antes de llegar a TarjetaReferidos
    expect(mas.indexOf('if (esCobrador)')).toBeLessThan(mas.indexOf('<TarjetaReferidos'))
  })

  it('TabReferidos en Configuración reutiliza TarjetaReferidos y pinta nombres en --cf-ink', () => {
    const cfg = leer('app/(dashboard)/configuracion/page.jsx')
    expect(cfg).toContain('<TarjetaReferidos datosExternos={data} />')
    expect(cfg).toContain('text-[var(--cf-ink)]')
  })
})
