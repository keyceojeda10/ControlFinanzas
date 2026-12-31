// Guardián de consistencia visual (31 dic 2026):
//  1. Ningún icono de WhatsApp en la app puede tener curvas rotas (`M20.52 3.449`) ni
//     doble burbuja superpuesta (un pedacito afuera, un pedacito adentro).
//  2. El botón de subir imagen en el compositor de Lucas alinea 40×40 (radio concéntrico 11)
//     con el campo de texto y el botón de enviar.
import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const raiz = resolve(__dirname, '../..')

function listar(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) {
      if (!['node_modules', '.next', '.git'].includes(e.name)) listar(p, out)
    } else if (/\.(js|jsx)$/.test(e.name)) {
      out.push(p)
    }
  }
  return out
}

describe('Iconos de WhatsApp consistentes en toda la app', () => {
  it('ningún SVG de WhatsApp usa la curva deformada M20.52 ni doble burbuja desalineada', () => {
    const archivos = [...listar(join(raiz, 'app')), ...listar(join(raiz, 'components'))]
    const rotos = []
    for (const f of archivos) {
      const txt = readFileSync(f, 'utf8')
      const re = /<svg\b[^>]*>[\s\S]*?<\/svg>/g
      let m
      while ((m = re.exec(txt)) !== null) {
        const block = m[0]
        const isWA = /17\.472|M20\.52 3\.449|M17\.5 14\.4|25D366|1DA851|--cf-whatsapp|GLIFO_WA/i.test(block)
        if (!isWA) continue
        const paths = [...block.matchAll(/<path\b[^>]*>/g)]
        if (paths.length > 1 || /M20\.52 3\.449/.test(block) || /fill="none"/.test(block)) {
          rotos.push(`${f.replace(`${raiz}/`, '')}:${txt.slice(0, m.index).split('\n').length}`)
        }
      }
    }
    expect(rotos).toEqual([])
  })

  it('el botón de imagen de Lucas alinea 40×40 (radio concéntrico 11) dentro del compositor', () => {
    const chat = readFileSync(join(raiz, 'components/asistente/AsistenteChat.jsx'), 'utf8')
    const idx = chat.indexOf('data-btn-captura-lucas="1"')
    expect(idx).toBeGreaterThan(-1)
    const bloque = chat.slice(idx, idx + 450)
    expect(bloque).toContain('width: 40, height: 40, borderRadius: 11')
  })
})
