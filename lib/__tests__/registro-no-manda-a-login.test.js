// 30 nov 2026: en un teléfono con una sesión vieja guardada, /registro saltaba a
// /login a los 3 s (401 de /api/offline/sync → «sesión vencida»). Reproducido en
// producción; en incógnito no pasaba.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { esPaginaSinSesion } from '@/lib/fetch-timeout'

describe('páginas que no necesitan sesión', () => {
  it('registro, recuperar clave y verificar correo no mandan a entrar', () => {
    for (const p of ['/registro', '/forgot-password', '/reset-password', '/verificar-email', '/login']) {
      expect(esPaginaSinSesion(p), p).toBe(true)
    }
  })

  it('las pantallas de la app sí', () => {
    for (const p of ['/dashboard', '/clientes/abc', '/caja', '/registros', '/', '']) {
      expect(esPaginaSinSesion(p), p).toBe(false)
    }
  })

  it('con la sesión vencida en una de ellas, se tira la guardada y no se redirige', () => {
    const src = readFileSync(resolve(__dirname, '../fetch-timeout.js'), 'utf8')
    expect(src).toMatch(/if \(esPaginaSinSesion\(window\.location\.pathname\)\) \{\n\s*try \{ localStorage\.removeItem\('cf-session-cache'\) \} catch \{\}\n\s*_revisandoSesion = false\n\s*return\n\s*\}\n\s*window\.location\.href = '\/login'/)
  })
})
