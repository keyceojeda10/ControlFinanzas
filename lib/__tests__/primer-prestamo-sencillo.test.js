// 4 dic 2026, recorrido de un negocio nuevo. El dueño: «sencillo, como usar
// WhatsApp». Lo que se fija: no se pregunta dos veces lo ya elegido, y las
// condiciones del préstamo esconden lo que casi nadie usa sin perderlo.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const p = leer('app/(dashboard)/prestamos/nuevo/page.jsx')

describe('el primer préstamo, sin pasos de más', () => {
  it('«Prestarle a X» salta el paso del cliente solo si no hay nada que ver ahí', () => {
    expect(p).toMatch(/if \(\(c\.prestamos \|\| \[\]\)\.length > 0 \|\| perdidosDe\(c\)\) \{ yaSaltoElCliente\.current = true; return \}/)
    expect(p).toMatch(/if \(esCobrador && \(permisoPrestar === null \|\| permisoPrestar\?\.necesita\)\) \{/)
    expect(p).toMatch(/yaSaltoElCliente\.current = true\n\s*setSeSaltoElCliente\(true\)\n\s*setPaso\(1\)/)
    // Ni en PC (cliente y condiciones ya van juntos) ni desde una cartulina.
    expect(p).toMatch(/if \(yaSaltoElCliente\.current \|\| !clienteIdParam \|\| searchParams\.get\('fromCartulina'\)\) return/)
    expect(p).toMatch(/if \(unaPantalla \|\| paso !== 0 \|\|/)
    // El video del primer préstamo, en la primera pantalla que se ve.
    expect(p).toMatch(/\{\(paso === 0 \|\| \(paso === 1 && seSaltoElCliente\)\) && <AvisoPrimeraVez nombre="prestamo"/)
  })
  it('el hook va antes del return temprano', () => {
    const temprano = p.indexOf('\n  if (authLoading) return null')
    expect(temprano).toBeGreaterThan(-1)
    expect(p.indexOf('const yaSaltoElCliente = useRef(false)')).toBeLessThan(temprano)
    expect(p.indexOf('const opcionesPuestas = [')).toBeLessThan(temprano)
  })
  it('el modo de interés va plegado con «Cambiar», y lo que depende del modo sigue fuera', () => {
    expect(p).toMatch(/\{!verModos \? \(/)
    expect(p).toMatch(/\{etiquetaModo\(modoInteres\)\}<span[^>]*> · \{fraseDelModo\(modoInteres\)\}<\/span>/)
    expect(p).toMatch(/onClick=\{\(\) => setVerModos\(true\)\}/)
    const cierre = p.indexOf('              </>)}\n', p.indexOf('<ModoInteresSelector'))
    expect(cierre).toBeGreaterThan(-1)
    expect(p.indexOf("{modoInteres === 'saldo' && (")).toBeGreaterThan(cierre)
    expect(leer('components/prestamos/ModoInteresSelector.jsx')).toMatch(/export function fraseDelModo\(key\)/)
  })
  it('«Más opciones» pliega seguro, nota, días sin cobro, cuotas extra y socio; se abre sola si alguno trae algo', () => {
    expect(p).toMatch(/const masOpcionesAbiertas = verMasOpciones \?\? opcionesPuestas\.length > 0/)
    const abre = p.indexOf('{masOpcionesAbiertas && (<>')
    const cierra = p.indexOf('</>)}', abre)
    const plegado = p.slice(abre, cierra)
    for (const x of ['<DiasSinCobroSelector', 'Cobrar seguro', '<CuotasExtraEditor', 'Socio responsable', 'id="nota-prestamo"']) expect(plegado, x).toContain(x)
    // La fecha de inicio y el bloque de Préstamo antiguo van fuera de «Más opciones».
    expect(plegado).not.toContain('>Fecha de inicio<')
    expect(plegado).not.toContain('Préstamo antiguo')
    expect(p).toContain('>Fecha de inicio<')
    expect(p).toContain('Préstamo antiguo')
    expect(p.lastIndexOf('>Fecha de inicio<')).toBeGreaterThan(cierra)
  })
  it('el asistente manda directo al formulario del cliente', () => {
    expect(leer('app/(dashboard)/clientes/nuevo/page.jsx')).toMatch(/else if \(q\.get\('metodo'\) === 'manual'\) setMetodo\('manual'\)/)
  })
})
