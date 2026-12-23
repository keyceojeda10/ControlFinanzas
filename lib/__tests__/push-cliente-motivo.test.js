import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Mike (23 dic 2026): «ya hizo todo lo lógico y no ha podido». Tocaba el
// interruptor y volvía a «Apagadas» sin decir por qué, y en el servidor no
// quedaba ni la petición: no había forma de saber si cerró el permiso o si su
// navegador no se pudo registrar. Ahora cada fallo trae su motivo y deja rastro.

vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'BFHFrSSvNj0Jr_test_key')
vi.mock('@/lib/modo-vista', () => ({ estaEnSoloLectura: () => false }))

const { activarPushConMotivo, activarPush, MOTIVO_PUSH } = await import('../push-cliente')

function telefono({ permiso = 'default', pide = 'granted', subscribe, guardar = 200 } = {}) {
  const fetchMock = vi.fn(async (url) => ({ ok: url === '/api/push/subscribe' ? guardar < 300 : true, json: async () => ({}) }))
  const reg = {
    pushManager: {
      getSubscription: async () => null,
      subscribe: subscribe ?? (async () => ({ toJSON: () => ({ endpoint: 'https://fcm.example/x', keys: { p256dh: 'p', auth: 'a' } }) })),
    },
  }
  vi.stubGlobal('window', { PushManager: function () {}, Notification: {} })
  vi.stubGlobal('navigator', { serviceWorker: { ready: Promise.resolve(reg) }, userAgent: 'Android Chrome prueba' })
  vi.stubGlobal('Notification', { permission: permiso, requestPermission: async () => pide })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const reportes = (f) => f.mock.calls.filter(([u]) => u === '/api/errores-cliente').map(([, o]) => JSON.parse(o.body))

describe('activarPushConMotivo — el interruptor dice por qué no encendió', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}))
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('si cierra el aviso del permiso: apagado, motivo «permiso-cerrado», y queda reportado', async () => {
    const f = telefono({ pide: 'default' })
    expect(await activarPushConMotivo()).toEqual({ estado: 'apagado', motivo: 'permiso-cerrado' })
    const [r] = reportes(f)
    expect(r.origen).toBe('push')
    expect(r.mensaje).toContain('permiso-cerrado')
    expect(r.navegador).toBe('Android Chrome prueba')
  })

  it('si lo niega: bloqueado, motivo «bloqueado»', async () => {
    const f = telefono({ pide: 'denied' })
    expect(await activarPushConMotivo()).toEqual({ estado: 'bloqueado', motivo: 'bloqueado' })
    expect(reportes(f)).toHaveLength(1)
  })

  it('si el navegador no se puede registrar: apagado, motivo «registro», con el error del navegador en el reporte', async () => {
    const f = telefono({ subscribe: async () => { const e = new Error('Registration failed - push service error'); e.name = 'AbortError'; throw e } })
    expect(await activarPushConMotivo()).toEqual({ estado: 'apagado', motivo: 'registro' })
    const [r] = reportes(f)
    expect(r.mensaje).toContain('registro')
    expect(r.mensaje).toContain('AbortError')
    expect(r.mensaje).toContain('push service error')
  })

  it('si el servidor no la guarda: apagado, motivo «servidor»', async () => {
    const f = telefono({ guardar: 500 })
    expect(await activarPushConMotivo()).toEqual({ estado: 'apagado', motivo: 'servidor' })
    expect(reportes(f)[0].mensaje).toContain('servidor')
  })

  it('si enciende: sin motivo y sin reporte', async () => {
    const f = telefono()
    expect(await activarPushConMotivo()).toEqual({ estado: 'encendido', motivo: null })
    expect(reportes(f)).toHaveLength(0)
  })

  it('activarPush sigue devolviendo solo el estado (la campana lo usa así)', async () => {
    telefono({ pide: 'default' })
    expect(await activarPush()).toBe('apagado')
  })

  it('cada motivo tiene su frase para la persona', () => {
    for (const m of ['permiso-cerrado', 'registro', 'servidor', 'sin-clave']) {
      expect(typeof MOTIVO_PUSH[m]).toBe('string')
      expect(MOTIVO_PUSH[m].length).toBeGreaterThan(20)
    }
  })
})

describe('la pantalla de Notificaciones enseña el motivo', () => {
  const src = readFileSync(join(process.cwd(), 'components/avisos/PreferenciasAvisos.jsx'), 'utf8')
  it('usa activarPushConMotivo y pinta MOTIVO_PUSH', () => {
    expect(src).toMatch(/await activarPushConMotivo\(\)/)
    expect(src).toMatch(/\{MOTIVO_PUSH\[motivo\]\}/)
  })
})

describe('la campana también enseña el motivo', () => {
  const src = readFileSync(join(process.cwd(), 'components/armazon/CosasPorResolver.jsx'), 'utf8')
  it('el botón «Activar avisos» usa activarPushConMotivo y pinta MOTIVO_PUSH', () => {
    expect(src).toMatch(/const r = await activarPushConMotivo\(\)/)
    expect(src).toMatch(/\{MOTIVO_PUSH\[motivo\]\}/)
  })
})
