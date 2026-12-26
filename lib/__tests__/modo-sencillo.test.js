import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  MODO_SENCILLO,
  MODO_COMPLETO,
  DESTINOS_SENCILLO,
  destinoActivoSencillo,
  puedeUsarModoSencillo,
  normalizarModoInterfaz,
  leerModoInterfaz,
  guardarModoInterfaz,
  claveModoInterfaz,
} from '@/lib/modo-sencillo'

describe('Modo Sencillo (Lite) vs Modo Completo (Pro)', () => {
  beforeEach(() => {
    const store = new Map()
    globalThis.window = {
      dispatchEvent: () => true,
      CustomEvent: class CustomEvent { constructor(t, o) { this.type = t; this.detail = o?.detail } },
    }
    globalThis.CustomEvent = globalThis.window.CustomEvent
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    }
  })

  it('solo el dueño (owner) puede activar Modo Sencillo; cobradores conservan su vista de calle', () => {
    expect(puedeUsarModoSencillo('owner')).toBe(true)
    expect(puedeUsarModoSencillo('cobrador')).toBe(false)
    expect(puedeUsarModoSencillo('superadmin')).toBe(false)
    expect(puedeUsarModoSencillo(null)).toBe(false)
  })

  it('arranca en completo por defecto para no cambiarle la pantalla a usuarios existentes', () => {
    expect(leerModoInterfaz('u1')).toBe(MODO_COMPLETO)
    expect(normalizarModoInterfaz('cualquier-cosa')).toBe(MODO_COMPLETO)
    expect(normalizarModoInterfaz('sencillo')).toBe(MODO_SENCILLO)
  })

  it('persiste la preferencia por usuario y la lee de vuelta', () => {
    guardarModoInterfaz('u-dueno-1', MODO_SENCILLO)
    expect(globalThis.localStorage.getItem(claveModoInterfaz('u-dueno-1'))).toBe(MODO_SENCILLO)
    expect(leerModoInterfaz('u-dueno-1')).toBe(MODO_SENCILLO)

    guardarModoInterfaz('u-dueno-1', MODO_COMPLETO)
    expect(leerModoInterfaz('u-dueno-1')).toBe(MODO_COMPLETO)
  })

  it('la pastilla en Modo Sencillo conserva 5 destinos y cambia solo Rutas por Caja', () => {
    expect(DESTINOS_SENCILLO.map((d) => d.href)).toEqual([
      '/dashboard',
      '/clientes',
      '/prestamos',
      '/caja',
      '/mas',
    ])
    expect(destinoActivoSencillo('/caja')).toBe('/caja')
    expect(destinoActivoSencillo('/clientes/123')).toBe('/clientes')
    expect(destinoActivoSencillo('/dashboard')).toBe('/dashboard')
  })

  it('el switch y el inicio sencillo están conectados en Armazón, Más, Cuenta, BarraLateral, Dashboard y Onboarding', () => {
    const layout = readFileSync('app/(dashboard)/layout.jsx', 'utf8')
    const mas = readFileSync('components/pantallas/PantallaMas.jsx', 'utf8')
    const cuenta = readFileSync('components/armazon/HojaCuenta.jsx', 'utf8')
    const barra = readFileSync('components/armazon/BarraLateral.jsx', 'utf8')
    const dash = readFileSync('app/(dashboard)/dashboard/page.jsx', 'utf8')
    const onb = readFileSync('components/onboarding/OnboardingWizard.jsx', 'utf8')

    expect(layout).toMatch(/<ModoSencilloProvider/)
    expect(mas).toMatch(/<SelectorModoInterfaz/)
    expect(cuenta).toMatch(/<SelectorModoInterfaz/)
    expect(barra).toMatch(/<SelectorModoInterfaz/)
    expect(dash).toMatch(/<InicioSencillo/)
    expect(onb).toMatch(/activarSencillo\(\)/)

    // Modo Sencillo completo: incluye Ganancias, Reportes y Clavos en Más,
    // cobro en 1 toque dentro de InicioSencillo y pestañas limpias en Caja.
    const inicioLite = readFileSync('components/pantallas/InicioSencillo.jsx', 'utf8')
    const caja = readFileSync('app/(dashboard)/caja/page.jsx', 'utf8')
    expect(mas).toMatch(/grupo\(\['negocio',\s*'reportes',\s*'whatsapp',\s*'calendario',\s*'simulador',\s*'perdidos'\]\)/)
    expect(inicioLite).toMatch(/<AtajosCobro/)
    expect(inicioLite).toMatch(/<HojaWhatsApp/)
    expect(inicioLite).toMatch(/Tu arranque en 3 pasos/)
    expect(caja).toMatch(/useModoSencillo/)
  })
})
