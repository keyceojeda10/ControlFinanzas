// 4 dic 2026, recorrido de un negocio nuevo: el capital con UNA advertencia, y
// «Trae tus préstamos» con las cuatro vías pero sin bloques de más en el teléfono.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')

describe('capital: una sola advertencia', () => {
  const w = leer('components/onboarding/wizard/WizardCapital.jsx')
  it('lo de «en cero no te deja seguir» lo dice el error, solo a quien toca Continuar en cero', () => {
    expect(w).toMatch(/setError\('Escribe con cuánto arrancas, o toca «Lo registro después»\.'\)/)
    expect(w).not.toMatch(/>\s*Si no lo sabes ahora, toca/)
  })
  it('la consecuencia de saltarlo sigue, en una línea', () => {
    expect(w).toMatch(/Sin esta cifra tu caja arranca <strong>en negativo<\/strong>\. La pones luego en <strong>Capital<\/strong>\./)
  })
})

describe('Trae tus préstamos', () => {
  const t = leer('components/pantallas/TraerCartera.jsx')
  it('las cuatro vías siguen', () => {
    for (const x of ['onClick={onCero}', 'onClick={onFoto}', "on: onExcel", 'onClick={onEscribirnos}']) expect(t, x).toContain(x)
  })
  it('el panel a cero y «Lo que ya hiciste» solo en PC; el aviso dorado de «puedes volver» va en la línea de arriba', () => {
    expect(t).toMatch(/<div className="hidden lg:flex flex-col gap-3">/)
    expect(t).toMatch(/Escoge por dónde empezar\. Lo que subas se guarda: puedes volver cuando quieras\./)
    expect(t).not.toMatch(/>\s*Puedes cerrar esto y volver cuando quieras/)
  })
  it('«Te ayudamos a subirla» es una fila en la columna de las opciones, no una tarjeta en la de PC', () => {
    const derecha = t.slice(t.indexOf('hidden lg:flex flex-col gap-3'))
    expect(derecha).not.toContain('onEscribirnos')
    expect(t.indexOf('onClick={onEscribirnos}')).toBeLessThan(t.indexOf('hidden lg:flex flex-col gap-3'))
  })
})
