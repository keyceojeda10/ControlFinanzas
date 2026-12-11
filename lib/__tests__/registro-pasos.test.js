import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { motivoDelError, campoDe, embudoDelRegistro } from '@/lib/registro-pasos'

/* 11 dic 2026: ~10 personas al día abren el registro y ~2 lo terminan, y no se
 * sabía en qué paso se quedan. Se marca cada paso sin mandar nunca lo que la
 * persona escribe. */

describe('motivoDelError: el error en una palabra, sin datos de la persona', () => {
  it('los del formulario', () => {
    expect(motivoDelError('Ingresa tu nombre')).toBe('nombre_vacio')
    expect(motivoDelError('Ingresa tu número de WhatsApp')).toBe('whatsapp_vacio')
    expect(motivoDelError('Número inválido. Ej: 300 123 4567')).toBe('whatsapp_invalido')
    expect(motivoDelError('Ingresa tu correo electrónico')).toBe('correo_vacio')
    expect(motivoDelError('Ese correo no es válido. Escríbelo completo, por ejemplo nombre@gmail.com')).toBe('correo_invalido')
    expect(motivoDelError('La contraseña debe tener al menos 8 caracteres')).toBe('clave_corta')
  })
  it('los del servidor y la conexión', () => {
    expect(motivoDelError('Este email ya está registrado')).toBe('correo_ya_existe')
    expect(motivoDelError('Ya existe una cuenta registrada con ese número de WhatsApp.')).toBe('whatsapp_ya_existe')
    expect(motivoDelError('Ya se crearon varias cuentas desde esta conexión. Intenta en una hora.')).toBe('limite_conexion')
    expect(motivoDelError('Demasiados intentos. Intenta más tarde.')).toBe('demasiados_intentos')
    expect(motivoDelError('Error de conexión. Intenta de nuevo.')).toBe('conexion')
    expect(motivoDelError('Algo raro que no conocemos')).toBe('otro')
  })
})

describe('campoDe: qué campo tocó, por su atributo, nunca por su valor', () => {
  const el = (attrs) => ({ getAttribute: (k) => attrs[k] ?? null, id: attrs.id ?? '' })
  it('reconoce los campos del paso 2 y el código', () => {
    expect(campoDe(el({ autocomplete: 'organization' }))).toBe('negocio')
    expect(campoDe(el({ autocomplete: 'name' }))).toBe('nombre')
    expect(campoDe(el({ autocomplete: 'tel' }))).toBe('whatsapp')
    expect(campoDe(el({ autocomplete: 'email' }))).toBe('correo')
    expect(campoDe(el({ autocomplete: 'new-password' }))).toBe('clave')
    expect(campoDe(el({ 'aria-label': 'País' }))).toBe('pais')
    expect(campoDe(el({ id: 'otp-3' }))).toBe('codigo')
    expect(campoDe(el({}))).toBe(null)
    expect(campoDe(null)).toBe(null)
  })
})

describe('embudoDelRegistro: por sesión, dónde se queda cada uno', () => {
  const ev = (s, paso, extra = {}) => ({ metadata: JSON.stringify({ s, paso, ...extra }) })
  const eventos = [
    // a: abrió y se fue en el plan
    ev('a', 'abrio'), ev('a', 'salio', { en: 1, campos: [] }),
    // b: eligió plan, tocó nombre y WhatsApp, se fue
    ev('b', 'abrio'), ev('b', 'plan', { plan: 'starter' }), ev('b', 'salio', { en: 2, campos: ['nombre', 'whatsapp'] }),
    // c: intentó, le salió correo inválido, luego creó la cuenta y verificó
    ev('c', 'abrio'), ev('c', 'plan'), ev('c', 'intento'), ev('c', 'error', { motivo: 'correo_invalido' }),
    ev('c', 'intento'), ev('c', 'creada'), ev('c', 'verificado'),
    // d: creó la cuenta y no puso el código
    ev('d', 'abrio'), ev('d', 'plan'), ev('d', 'intento'), ev('d', 'creada'), ev('d', 'salio', { en: 3, campos: ['codigo'] }),
    // e: intentó dos veces con el correo repetido y se fue
    ev('e', 'abrio'), ev('e', 'plan'), ev('e', 'intento'), ev('e', 'error', { motivo: 'correo_ya_existe' }),
    ev('e', 'intento'), ev('e', 'error', { motivo: 'correo_ya_existe' }), ev('e', 'salio', { en: 2, campos: ['correo'] }),
    // basura: sin sesión o JSON roto
    { metadata: '{roto' }, ev(null, 'abrio'),
  ]
  const e = embudoDelRegistro(eventos)

  it('cuenta personas (sesiones), no clics', () => {
    expect(e.pasos).toEqual({ abrieron: 5, eligieronPlan: 4, intentaron: 3, creadas: 2, verificadas: 1 })
  })
  it('los errores, una vez por persona', () => {
    expect(e.errores).toEqual([{ motivo: 'correo_invalido', personas: 1 }, { motivo: 'correo_ya_existe', personas: 1 }])
  })
  it('dónde se fue quien no terminó', () => {
    expect(e.seFueron).toEqual([
      { donde: 'en el plan', personas: 1 },
      { donde: 'llenando sus datos (último: whatsapp)', personas: 1 },
      { donde: 'con un error: correo_ya_existe', personas: 1 },
      { donde: 'sin poner el código', personas: 1 },
    ])
  })
})

describe('el formulario marca los pasos', () => {
  const src = readFileSync('app/registro/RegistroForm.jsx', 'utf8')
  it('abrió, plan, intento, error, creada, código y salida', () => {
    for (const paso of ["'abrio'", "'plan'", "'intento'", "'error'", "'creada'", "'codigo_error'", "'verificado'", "'salto_verificacion'"]) {
      expect(src, paso).toMatch(new RegExp(`marcarPaso\\(${paso}`))
    }
    expect(src).toMatch(/useSalidaDelRegistro\(/)
  })
  it('el negocio se reconoce por su autocomplete', () => {
    expect(src).toMatch(/label="Nombre del negocio \(opcional\)"[^>]*autoComplete="organization"/)
  })
})
