import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { GUIONES } from '@/lib/procesando'

// La antesala 3D (V5, aprobada el 1 ene 2027): cuatro escenas multicapa con
// imágenes reales en `public/procesando-3d/`. Si falta una capa, la pantalla
// sale con un hueco en plena operación de plata; si un guion pide una escena
// que no existe, cae en la moneda sin que nadie lo note.

const raiz = process.cwd()
const src = readFileSync(join(raiz, 'components/cf/Procesando.jsx'), 'utf8')

describe('las capas 3D', () => {
  const usadas = [...new Set(src.match(/\/procesando-3d\/[a-z0-9-]+\.webp/g))]

  it('todas las que usa la pantalla existen en public/ y no pesan de más', () => {
    expect(usadas.length).toBe(12)
    for (const ruta of usadas) {
      const archivo = join(raiz, 'public', ruta)
      expect(existsSync(archivo), ruta).toBe(true)
      expect(statSync(archivo).size, ruta).toBeLessThan(60 * 1024)
    }
  })

  it('todas se precargan antes de la primera operación', () => {
    const lista = src.slice(src.indexOf('const CAPAS_PRECARGA = ['), src.indexOf(']', src.indexOf('const CAPAS_PRECARGA = [')))
    for (const ruta of usadas) expect(lista, ruta).toContain(`'${ruta}'`)
  })
})

describe('cada guion tiene su escena', () => {
  it('las ilustraciones de GUIONES están todas en ESCENAS_3D', () => {
    const mapa = src.match(/const ESCENAS_3D = \{([^}]+)\}/)[1]
    const escenas = [...mapa.matchAll(/(\w+):\s*Escena\w+/g)].map((m) => m[1])
    for (const [nombre, g] of Object.entries(GUIONES)) {
      expect(escenas, `${nombre} → ${g.ilustracion}`).toContain(g.ilustracion)
    }
  })
})

describe('el sonido de los pasos', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

  it('no suena si la persona apagó el sonido', async () => {
    const creado = vi.fn()
    vi.stubGlobal('window', { AudioContext: function () { creado() } })
    vi.stubGlobal('localStorage', { getItem: () => 'no' })
    const { sonidoPaso } = await import('@/lib/celebrar')
    sonidoPaso(1)
    expect(creado).not.toHaveBeenCalled()
  })

  it('la pantalla lo da al entrar y en cada paso nuevo', () => {
    expect(src).toMatch(/precargarCapas3D\(\)\n\s+sonidoPaso\(0\)/)
    expect(src).toMatch(/const sig = p \+ 1\n\s+sonidoPaso\(sig\)/)
  })
})

describe('el ícono no parpadea al entrar', () => {
  // Medido en el espejo el 1 ene 2027: el primer cuadro pintaba el ícono entero
  // en su sitio final (opacidad 1, sin transform) y el siguiente lo apagaba para
  // subirlo. Nace invisible; lo enciende el cuadro de animación o, con «menos
  // movimiento», el efecto que lo deja quieto.
  it('el portador nace con opacidad 0', () => {
    expect(src).toMatch(/className="cf-proc-portador" aria-hidden="true" style=\{\{ opacity: 0 \}\}/)
  })
  it('con «menos movimiento» se enciende sin animar', () => {
    expect(src).toMatch(/if \(menosMovimiento\(\)\) \{\n\s+portador\.style\.opacity = '1'/)
  })
})
