// lib/__tests__/sw-sin-redirecciones-safari.test.js
//
// Previene el error de Safari iOS al cerrar sesión:
//   «Safari no puede abrir la página. El error es: "Response served by service worker has redirections".»
//
// Causas raíz:
//  1. Precargar `/login` mientras el usuario tiene sesión activa guarda en caché
//     el 307 → /dashboard con `redirected: true`; al cerrar sesión Safari recibe
//     esa respuesta redirigida y revienta.
//  2. Devolver directamente `fetch(request)` cuando `response.redirected === true`
//     a una navegación (`request.mode === 'navigate'`) también rompe Safari WebKit.

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const src = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8')
const sinComentarios = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

describe('Service Worker seguro contra redirecciones en Safari iOS', () => {
  it('PRECACHE_URLS no precarga /login ni /registro', () => {
    const precache = sinComentarios.match(/const PRECACHE_URLS = \[[\s\S]*?\]/)?.[0] ?? ''
    expect(precache).toBeTruthy()
    expect(precache).not.toContain("'/login'")
    expect(precache).not.toContain("'/registro'")
  })

  it('AUTH_SKIP excluye /login, /registro y flujos de auth de la intercepción del SW', () => {
    const skip = sinComentarios.match(/const AUTH_SKIP = \[[\s\S]*?\]/)?.[0] ?? ''
    expect(skip).toBeTruthy()
    expect(skip).toContain("'/login'")
    expect(skip).toContain("'/registro'")
    expect(skip).toContain("'/api/auth/signout'")
  })

  it('las estrategias de navegación sanitizan respuestas redirigidas con respuestaNavegacionSegura', () => {
    expect(sinComentarios).toMatch(/function respuestaNavegacionSegura\(response\)/)
    expect(sinComentarios).toContain('Response.redirect(response.url, 302)')
    const rapido = sinComentarios.match(/async function armazonGuardadoYRefresca[\s\S]*?\n\}/)?.[0] ?? ''
    const netPage = sinComentarios.match(/async function networkFirstPage[\s\S]*?\n\}/)?.[0] ?? ''
    expect(rapido).toContain('respuestaNavegacionSegura(response)')
    expect(rapido).toContain('!guardadoRaw.redirected')
    expect(netPage).toContain('respuestaNavegacionSegura(response)')
    expect(netPage).toContain('!cached.redirected')
  })
})
