/* 21 dic 2026. Soluciones Díaz: Carlos le cambió la contraseña, entró a
 * probarla y el cliente, desde su teléfono, quedó con «Demasiados intentos»
 * sin poder saber si la escribía bien. Tres cosas se juntaron:
 *  · el freno contaba TODO intento del correo, también los buenos (el de
 *    Carlos gastó uno) y, una vez frenado, ni la contraseña buena entraba;
 *  · con el ojito, el campo es texto y el teclado pone mayúscula y espacio;
 *  · el panel guarda la contraseña sin espacios en las puntas y el login la
 *    comparaba tal cual. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import bcrypt from 'bcryptjs'
import { limiteDeFallos } from '@/lib/rate-limit'
import { claveCoincide } from '@/lib/clave-coincide'

afterEach(() => vi.useRealTimers())

describe('el freno cuenta solo los fallos', () => {
  const nuevo = () => limiteDeFallos(`t-${Math.random()}`, 5, 15 * 60 * 1000)
  it('entrar bien muchas veces no frena a nadie', () => {
    const f = nuevo()
    for (let i = 0; i < 20; i++) expect(f.bloqueado('a@b.co').ok).toBe(true)
  })
  it('cinco fallos frenan; el sexto intento ya no se mira', () => {
    const f = nuevo()
    for (let i = 0; i < 5; i++) { expect(f.bloqueado('a@b.co').ok).toBe(true); f.fallo('a@b.co') }
    expect(f.bloqueado('a@b.co').ok).toBe(false)
    expect(f.bloqueado('otro@b.co').ok).toBe(true)
  })
  it('entrar bien borra los fallos de antes', () => {
    const f = nuevo()
    for (let i = 0; i < 4; i++) f.fallo('a@b.co')
    f.limpiar('a@b.co')
    for (let i = 0; i < 4; i++) f.fallo('a@b.co')
    expect(f.bloqueado('a@b.co').ok).toBe(true)
  })
  it('a los 15 minutos del primer fallo se suelta solo', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-21T21:00:00Z'))
    const f = nuevo()
    for (let i = 0; i < 5; i++) f.fallo('a@b.co')
    expect(f.bloqueado('a@b.co').ok).toBe(false)
    vi.setSystemTime(new Date('2026-12-21T21:15:01Z'))
    expect(f.bloqueado('a@b.co').ok).toBe(true)
  })
})

describe('la contraseña', () => {
  const hash = bcrypt.hashSync('Clave2027', 4)
  it('la exacta entra', async () => { expect(await claveCoincide('Clave2027', hash)).toBe(true) })
  it('con un espacio que puso el teclado al final, también', async () => {
    expect(await claveCoincide('Clave2027 ', hash)).toBe(true)
    expect(await claveCoincide(' Clave2027', hash)).toBe(true)
  })
  it('otra, no; ni con mayúscula cambiada', async () => {
    expect(await claveCoincide('clave2027', hash)).toBe(false)
    expect(await claveCoincide('Clave2028 ', hash)).toBe(false)
  })
  it('solo espacios no entra aunque la guardada fuera vacía', async () => {
    expect(await claveCoincide('   ', bcrypt.hashSync('', 4))).toBe(false)
  })
})

describe('el login', () => {
  const auth = readFileSync('lib/auth.js', 'utf8')
  const pantalla = readFileSync('app/login/page.jsx', 'utf8')
  it('frena por fallos, no por intentos', () => {
    expect(auth).not.toMatch(/loginLimiter\(emailKey\)/)
    expect(auth).toMatch(/if \(!loginFallos\.bloqueado\(emailKey\)\.ok\) \{/)
    expect(auth).toMatch(/if \(!user\) \{ loginFallos\.fallo\(emailKey\); return null \}/)
    expect(auth).toMatch(/if \(!\(await claveCoincide\(credentials\.password, user\.password\)\)\) \{ loginFallos\.fallo\(emailKey\); return null \}/)
    expect(auth).toMatch(/loginFallos\.limpiar\(emailKey\)\n/)
  })
  it('el teclado no toca la contraseña aunque se vea', () => {
    expect(pantalla).toMatch(/type=\{verClave \? 'text' : 'password'\}\n\s+autoComplete="current-password"\n\s+autoCapitalize="none"\n\s+autoCorrect="off"\n\s+spellCheck=\{false\}/)
  })
})
