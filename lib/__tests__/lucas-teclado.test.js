// Carlos, 6 dic 2026 (tres capturas de un iPhone):
//  · «cuando se pica en escribir la interfaz de Lucas en rutas, se pierde completamente»
//  · «se reduce tanto cuando sale el teclado que no se ve absolutamente nada de la interfaz de Lucas»
//  · «el botón de iniciar recorrido lo quitaste del todo»: era domingo, su negocio
//    no cobra domingos y el botón se escondía con cero paradas.
// Anclado en código, nunca en comentarios.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { hayTeclado } from '@/lib/alto-visible'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

describe('hayTeclado', () => {
  it('el alto visible muy por debajo del mayor visto = teclado abierto', () => {
    expect(hayTeclado(420, 844)).toBe(true)
  })
  it('la barra del navegador que se esconde (unos 80 px) no es teclado', () => {
    expect(hayTeclado(764, 844)).toBe(false)
    expect(hayTeclado(844, 844)).toBe(false)
  })
  it('sin medida no hay teclado', () => {
    expect(hayTeclado(null, 844)).toBe(false)
    expect(hayTeclado(420, null)).toBe(false)
  })
})

describe('el hook dice si hay teclado', () => {
  it('guarda el mayor alto visto y devuelve `teclado`', () => {
    const h = sinComentarios(leer('lib/alto-visible.js'))
    expect(h).toMatch(/teclado: hayTeclado\(/)
    expect(h).toMatch(/maximo/)
  })
})

describe('la hoja de Lucas cabe en lo que se ve', () => {
  const h = sinComentarios(leer('components/lucas/HojaLucas.jsx'))
  it('la capa arranca arriba y mide el alto visible (no inset-0: en iPhone el fondo queda debajo del teclado)', () => {
    expect(h).not.toMatch(/className="fixed inset-0 z-\[90\]"/)
    expect(h).toMatch(/className="fixed inset-x-0 top-0 z-\[90\]"/)
    expect(h).toMatch(/height: visible\.alto \? `\$\{visible\.alto\}px` : '100dvh'/)
  })
  it('con teclado la hoja ocupa todo lo visible', () => {
    expect(h).toMatch(/visible\.teclado \? '100%' : /)
  })
})

describe('la pantalla de Lucas con teclado', () => {
  const c = sinComentarios(leer('components/asistente/AsistenteChat.jsx'))
  it('con teclado va la banda compacta, igual que conversando', () => {
    expect(c).toMatch(/const compacta = conversando \|\| visible\.teclado/)
    expect(c).toMatch(/enHoja \? '' : \(compacta \? 'lg:hidden' : 'hidden'\)/)
    expect(c).toMatch(/enHoja \? 'hidden' : \(compacta \? 'hidden lg:block' : ''\)/)
  })
})

describe('«Empezar recorrido» no desaparece con cero paradas', () => {
  const p = sinComentarios(leer('app/(dashboard)/rutas/[id]/page.jsx'))
  it('la barra sale siempre en modo trabajo', () => {
    expect(p).not.toMatch(/modoVista === 'trabajo' && paradasPorHacer > 0 && \(/)
    expect(p).toMatch(/modoVista === 'trabajo' && ruta && \(/)
  })
  it('dice por qué no hay a quién visitar', () => {
    expect(p).toMatch(/>\s*Hoy no hay cobros en esta ruta\s*</)
    expect(p).toMatch(/Recorrido hecho · Cerrar el día/)
  })
})
