import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const src = readFileSync(join(process.cwd(), 'components/layout/CompletarTelefonoModal.jsx'), 'utf8')

/* 4 dic 2026: la ventana «Agrega tu número de celular» salía con la sesión
   rota (401 → null → «no tiene teléfono»). */
describe('ventana del celular', () => {
  it('solo abre con el perfil del mismo usuario en la mano y sin teléfono', () => {
    expect(src).toContain('if (data?.id && data.id === session?.user?.id && !data.telefono) setOpen(true)')
    expect(src).not.toContain('if (!data?.telefono) setOpen(true)')
  })

  it('«Recordar más tarde» dura 7 días, no solo mientras la app está abierta', () => {
    expect(src).toContain('const POSPONER_MS = 7 * 24 * 60 * 60 * 1000')
    expect(src).toContain('localStorage.setItem(clavePosponer(session?.user?.id), String(Date.now()))')
    expect(src).toContain('if (pospuesto(session?.user?.id)) return')
  })

  it('es una ventana para las demás (la promo no se le encima)', () => {
    expect(src).toContain('<div role="dialog" aria-modal="true" aria-label="Agrega tu número de celular"')
  })

  it('el campo: 16 px y el ejemplo tenue', () => {
    expect(src).toContain('className="w-full h-11 rounded-[12px] text-base transition-all placeholder:text-white/30"')
    expect(src).toContain('placeholder={`Ej: ${phoneConfig.placeholder}`}')
  })
})
