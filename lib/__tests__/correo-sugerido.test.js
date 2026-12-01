import { describe, it, expect } from 'vitest'
import { sugerirCorreo } from '@/lib/correo-sugerido'
import { nombreDelNegocio } from '@/lib/negocio-por-defecto'

describe('¿quisiste decir…? (en lugar de pedir el correo dos veces)', () => {
  it('los errores de dedo de siempre', () => {
    expect(sugerirCorreo('ana@gmial.com')).toBe('ana@gmail.com')
    expect(sugerirCorreo('ana@gmal.com')).toBe('ana@gmail.com')
    expect(sugerirCorreo('ana@gmail.co')).toBe('ana@gmail.com')
    expect(sugerirCorreo('ana@gmail.con')).toBe('ana@gmail.com')
    expect(sugerirCorreo('ana@gmail')).toBe('ana@gmail.com')
    expect(sugerirCorreo('ana@hotmial.com')).toBe('ana@hotmail.com')
    expect(sugerirCorreo('ana@hotmail.co')).toBe('ana@hotmail.com')
    expect(sugerirCorreo('ana@outlok.com')).toBe('ana@outlook.com')
    expect(sugerirCorreo('Ana.Perez@GMIAL.COM')).toBe('ana.perez@gmail.com')
  })
  it('los buenos y los dominios propios no se tocan', () => {
    for (const c of ['ana@gmail.com', 'ana@hotmail.es', 'ana@yahoo.es', 'ana@prestamosgarcia.com', 'ana@empresa.co', 'ana@live.com']) {
      expect(sugerirCorreo(c), c).toBeNull()
    }
  })
  it('lo que no es correo, tampoco', () => {
    for (const c of ['', null, 'ana', '@gmail.com', 'ana@']) expect(sugerirCorreo(c)).toBeNull()
  })
})

describe('el nombre del negocio, si no lo escribe', () => {
  it('el escrito manda', () => expect(nombreDelNegocio('  Inversiones   Fénix ', 'Camilo')).toBe('Inversiones Fénix'))
  it('vacío: «Préstamos» + las dos primeras palabras de su nombre, con mayúscula', () => {
    expect(nombreDelNegocio('', 'carlos garcía pérez')).toBe('Préstamos Carlos García')
    expect(nombreDelNegocio('   ', 'Ángela')).toBe('Préstamos Ángela')
  })
  it('sin nombre tampoco: vacío (el servidor lo rechaza)', () => expect(nombreDelNegocio('', '  ')).toBe(''))
})
