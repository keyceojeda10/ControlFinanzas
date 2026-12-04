import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/* La hoja «Vas a entregar $500.000 · Antes de este préstamo, ¿cuánta plata
   tenías?» y el interruptor «Ya venía de antes» (plan
   2026-12-04-capital-correcto, Task 4). */

const leer = (p) => readFileSync(join(process.cwd(), p), 'utf8')
const f = leer('app/(dashboard)/prestamos/nuevo/page.jsx')
const h = leer('components/prestamos/HojaPlataDeHoy.jsx')

describe('cuándo sale la hoja', () => {
  it('solo al dueño, con señal, sin haber dicho la plata y sin préstamo viejo ni corrección', () => {
    expect(f).toContain("const pideLaPlata = esOwner && yaDijoLaPlata === false && !esEnCurso && !correccion && !ahoraNoLaPlata && (typeof navigator === 'undefined' || navigator.onLine)")
  })

  it('al confirmar, abre la hoja en vez de enviar', () => {
    expect(f).toContain('if (pideLaPlata && plataDicha.current === null) { setHojaPlata(true); return }')
  })

  it('«Ahora no» se recuerda en el aparato para no pedirla en cada préstamo', () => {
    expect(f).toContain('`cf-plata-ahora-no:${organizationId}`')
  })

  it('el préstamo lleva lo dicho, también al reintentar con inyección', () => {
    expect(f).toContain('...(Array.isArray(plataDicha.current) && { plataDeHoy: { cuentas: plataDicha.current } }),')
    const req = f.indexOf('const crearPrestamoRequest = async')
    expect(f.indexOf('plataDeHoy: { cuentas: plataDicha.current }')).toBeGreaterThan(req)
  })

  it('sin señal el préstamo se encola sin plataDeHoy', () => {
    expect(f).not.toMatch(/guardarPrestamoPendiente\([^)]*plataDeHoy/)
    expect(f).not.toMatch(/const cuerpoDelPrestamo = \(\) => \(\{[^]*?plataDeHoy[^]*?\n {2}\}\)/)
  })
})

describe('el interruptor «Ya venía de antes»', () => {
  it('dice lo nuevo y manda la marca', () => {
    expect(f).toContain('>Ya venía de antes</p>')
    expect(f).toContain('>Lo prestaste antes de usar la app.</p>')
    expect(f).toContain('...(esEnCurso && { yaEstabaEnLaCalle: true }),')
  })

  it('el enlace al video sigue buscando la frase que se dice en él', () => {
    expect(f).toContain('junto="Ya había pagado algo antes"')
  })
})

describe('la hoja', () => {
  it('textos', () => {
    for (const t of [
      '>Antes de este préstamo, ¿cuánta plata tenías para prestar?</p>',
      '>Tenías</span>',
      '>Te queda después de entregar</span>',
      '>Ahora no</button>',
    ]) expect(h).toContain(t)
    expect(h).toContain('titulo={`Vas a entregar ${formatMoney(monto)}`}')
    expect(h).toContain('no te alcanza para')
  })

  it('usa las mismas filas por cuenta que la pregunta del Inicio', () => {
    expect(h).toContain('<CuentasDePlata')
  })

  it('la cuenta de la que sale viene abierta', () => {
    expect(h).toMatch(/cuentaDesembolso\?\.metodoPago === 'transferencia' && cuentaDesembolso\.metodoPagoId/)
  })

  it('es la hoja inferior de la app (diálogo con salida)', () => {
    expect(h).toContain('<HojaInferior')
    expect(h).toContain('onCerrar={onCerrar}')
  })
})
