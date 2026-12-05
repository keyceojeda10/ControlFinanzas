import { describe, it, expect, vi } from 'vitest'
import { limpiarAlTerminar, presupuestoDe } from '@/lib/fetch-timeout'

// El bug: `promesa.finally(cb)` devuelve una promesa NUEVA que hereda el
// rechazo. Nadie la escuchaba, así que cada fetch abortado producía un
// "unhandled rejection" — el overlay rojo de Next gritando AbortError aunque la
// pantalla que hizo el fetch lo hubiera capturado bien.
//
// Este test vigila justo eso: que limpiar el temporizador no deje una rama
// suelta.
describe('limpiarAlTerminar', () => {
  it('limpia cuando la promesa se cumple', async () => {
    const limpiar = vi.fn()
    await limpiarAlTerminar(Promise.resolve('ok'), limpiar)
    await Promise.resolve()
    expect(limpiar).toHaveBeenCalledTimes(1)
  })

  it('limpia también cuando la promesa se rechaza', async () => {
    const limpiar = vi.fn()
    const p = limpiarAlTerminar(Promise.reject(new Error('abort')), limpiar)
    await expect(p).rejects.toThrow('abort')
    await Promise.resolve()
    expect(limpiar).toHaveBeenCalledTimes(1)
  })

  it('devuelve la MISMA promesa, no una derivada', () => {
    // Si devolviera una derivada, el llamador capturaría un rechazo distinto
    // del que produjo el fetch y perdería el AbortError original.
    const p = Promise.resolve(1)
    expect(limpiarAlTerminar(p, () => {})).toBe(p)
    return p
  })

  it('no deja rechazos sin manejar', async () => {
    const sueltos = []
    const anotar = (e) => sueltos.push(e)
    process.on('unhandledRejection', anotar)

    const p = limpiarAlTerminar(Promise.reject(new Error('abort')), () => {})
    p.catch(() => {})                       // el llamador SÍ lo maneja
    await new Promise((r) => setTimeout(r, 30))

    process.off('unhandledRejection', anotar)
    expect(sueltos).toEqual([])
  })
})

/* Lucas, 4 dic 2026: un plan de 3 pasos tardó 11,6 s en el espejo. Con 8 s el
   navegador lo abortaba DESPUÉS de crear el cliente y el préstamo, y la tarjeta
   ofrecía reintentar: préstamo doble. Plan 2026-12-04-lucas-super-empleado. */
describe('presupuestoDe', () => {
  it('las acciones de Lucas tienen el presupuesto largo', () => {
    expect(presupuestoDe('/api/asistente/accion', 'POST', true)).toBe(45_000)
  })
  it('lo demás sigue igual', () => {
    expect(presupuestoDe('/api/clientes', 'POST', true)).toBe(8_000)
    expect(presupuestoDe('/api/clientes', 'GET', false)).toBe(1_500)
    expect(presupuestoDe('/api/clientes', 'GET', true)).toBe(8_000)
    expect(presupuestoDe('/api/offline/sync', 'POST', true)).toBe(45_000)
    expect(presupuestoDe('/api/herramientas/leer-cartulina', 'POST', false)).toBe(180_000)
    expect(presupuestoDe('/api/auth/session', 'GET', false)).toBe(8_000)
  })
})
