// lib/__tests__/cobro-un-pulgar-2026.test.js
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cobroRapidoElegible, filaDeCobro } from '../adaptadores/cobros'

const leer = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')

const clienteBase = (extra = {}) => ({
  id: 'c1',
  nombre: 'Carlos Mendoza',
  direccion: 'Cra 14 # 22-10',
  cobroPendienteHoy: true,
  pagoHoy: false,
  visitaCerradaHoy: false,
  cuota: 20000,
  saldoTotal: 240000,
  diasMora: 0,
  prestamosActivos: [
    { id: 'p1', cuotaDiaria: 20000, saldoPendiente: 240000, totalAPagar: 480000, totalPagado: 240000, esClavo: false },
  ],
  ...extra,
})

describe('cobro rápido a 1 pulgar · elegibilidad segura de dinero', () => {
  it('habilita 1 toque solo para cliente pendiente con 1 préstamo vivo normal y sin ambigüedad', () => {
    const res = cobroRapidoElegible(clienteBase())
    expect(res).toEqual({ prestamo: expect.objectContaining({ id: 'p1' }), cuota: 20000 })
    const fila = filaDeCobro(clienteBase())
    expect(fila.puedeCobroRapido).toBe(true)
  })

  it('bloquea 1 toque si tiene varios préstamos activos (debe abrir hoja completa)', () => {
    const c = clienteBase({
      prestamosActivos: [
        { id: 'p1', cuotaDiaria: 20000, esClavo: false },
        { id: 'p2', cuotaDiaria: 15000, esClavo: false },
      ],
    })
    expect(cobroRapidoElegible(c)).toBeNull()
    expect(filaDeCobro(c).puedeCobroRapido).toBe(false)
  })

  it('bloquea 1 toque si ya abonó hoy, está cerrado, tiene cuota extra, moratorio, clavo o balloon', () => {
    expect(cobroRapidoElegible(clienteBase({ pagoHoy: true }))).toBeNull()
    expect(cobroRapidoElegible(clienteBase({ visitaCerradaHoy: true }))).toBeNull()
    expect(cobroRapidoElegible(clienteBase({ cuotaExtraHoy: true }))).toBeNull()
    expect(cobroRapidoElegible(clienteBase({ moratorioPendiente: true }))).toBeNull()
    expect(cobroRapidoElegible(clienteBase({
      prestamosActivos: [{ id: 'p1', cuotaDiaria: 20000, esClavo: true }],
    }))).toBeNull()
    expect(cobroRapidoElegible(clienteBase({
      prestamosActivos: [{ id: 'p1', cuotaDiaria: 20000, esBalloon: true }],
    }))).toBeNull()
  })
})

describe('ParadaDeCobro conserva 100% de la información existente (solo aditivo)', () => {
  const parada = leer('components/cf/ParadaDeCobro.jsx')

  it('mantiene intactos todos los bloques de datos de la tarjeta', () => {
    for (const marcador of [
      '<NumeroDeParada',
      '<EstrellaCliente',
      '<TiraCifras',
      '<AbonosDeLaParada',
      'avisoMora && activa && !cobrada',
      'abonoHoy && !cobrada',
      'vida && !cobrada',
      'prestamos.length > 1',
      'aria-label="Llamar"',
      'aria-label="WhatsApp"',
      'aria-label="Ver en el mapa"',
      'aria-label="Más opciones"',
      'Deshacer el cobro',
    ]) {
      expect(parada, `se perdió ${marcador}`).toContain(marcador)
    }
  })

  it('añade el botón 1 toque Efectivo + botón Otro sin romper la acción normal', () => {
    expect(parada).toContain('data-cobro-rapido')
    expect(parada).toContain('data-cobro-otro')
    expect(parada).toMatch(/Efectivo · \$\{cuota\}/)
  })
})

describe('CobrarHoy añade feedback táctil, victoria 100% y recibo WA en toast', () => {
  const pantalla = leer('components/pantallas/CobrarHoy.jsx')
  const pagina = leer('app/(dashboard)/cobros-hoy/page.jsx')
  const ruta = leer('app/(dashboard)/rutas/[id]/page.jsx')

  it('muestra tarjeta Obsidiana & Oro al completar 100% con acceso directo a caja', () => {
    expect(pantalla).toContain('data-jornada-completa="1"')
    expect(pantalla).toContain('Jornada completada · 100%')
    expect(pantalla).toContain('Ir a cuadrar caja')
    expect(pantalla).toContain('data-avance-delta="1"')
  })

  it('las dos pantallas de calle conectan onCobroRapido y sonido/vibración', () => {
    expect(pagina).toContain('onCobroRapido={')
    expect(pagina).toContain('sonidoCobrado()')
    expect(pagina).toContain('Enviar recibo por WhatsApp')
    expect(ruta).toContain('onCobroRapido={')
    expect(ruta).toContain('sonidoCobrado()')
  })
})
