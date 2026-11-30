/* FINANCIAR EL SALDO — 21 sep 2026, PRESTA MIL en un vídeo.
 *
 * «Le cobro los intereses de un millón, que serían 200 […] necesito que arranque
 *  en cero, y la fecha desde el día que financio la cartulina, y la fecha final
 *  cuando se cumplan los 30 días.»
 *
 * El préstamo del vídeo, al peso: $1.060.000 a tasa 0, cuota diaria $35.400,
 * tres recargos (240.000 + 190.000 + 200.000), total $1.692.000, pagado
 * $662.000 → debe $1.030.000, 79 días de «atraso» con fechas del 15 jun. */
import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { interesPorPorcentaje, interesPorPorcentajeMensual, mesesDelPlazo, tasaDeFinanciar, vistaFinanciar, MODO_FINANCIAR } from '@/lib/financiar'
import { minimoParaRenovar, calcularPrestamo } from '@/lib/calculos'
import { SINONIMOS_GESTION } from '@/lib/acciones/prestamo'

const leer = (f) => fs.readFileSync(path.join(process.cwd(), f), 'utf8')
const delVideo = { montoPrestado: 1060000, tasaInteres: 0, totalAPagar: 1692000, totalPagado: 662000, abonadoCapital: 0, modoInteres: 'fijo', frecuencia: 'diario', diasPlazo: 30, cuotasAmortizacion: [], pagos: [] }

describe('la cuenta del vídeo', () => {
  it('debe $1.030.000: lo mismo que liquida una renovación', () => {
    expect(minimoParaRenovar(delVideo)).toBe(1030000)
  })

  it('con $200.000 a 30 días queda en $1.230.000 y $41.000 al día, desde hoy', () => {
    const v = vistaFinanciar({ deuda: 1030000, interes: 200000, periodos: 30, frecuencia: 'diario', fechaInicio: '2026-09-21' })
    expect(v.total).toBe(1230000)
    expect(v.cuota).toBe(41000)
    expect(v.periodos).toBe(30)
    expect(v.diasPlazo).toBe(30)
    expect(new Date(v.fechaFin).toISOString().slice(0, 10)).toBe('2026-10-21')
  })

  it('el 20 % de lo que debe se dice en pesos', () => {
    expect(interesPorPorcentaje(1030000, 20)).toBe(206000)
    expect(interesPorPorcentaje(1030000, 0)).toBe(0)
    expect(interesPorPorcentaje(0, 20)).toBe(0)
  })

  it('la tasa reproduce el interés en pesos, en cuota fija', () => {
    expect(MODO_FINANCIAR).toBe('fijo')
    expect(tasaDeFinanciar(1000000, 200000, { periodos: 30, frecuencia: 'diario' })).toBe(20)
    // En `fijo` la tasa es MENSUAL: a 8 semanas (2 meses) el mismo interés es la mitad por mes.
    expect(tasaDeFinanciar(1000000, 200000, { periodos: 8, frecuencia: 'semanal' })).toBe(10)
    // Con cifras redondas no hay ni un peso de diferencia; con cifras raras la cuota se
    // redondea a la centena, y por eso la hoja enseña el total calculado, no la suma.
    for (const [deuda, interes] of [[1030000, 200000], [1000000, 200000], [1030000, 206000]]) {
      const v = vistaFinanciar({ deuda, interes, periodos: 30, frecuencia: 'diario', fechaInicio: '2026-09-21' })
      expect(v.total, `${deuda}+${interes}`).toBe(deuda + interes)
    }
  })

  it('financiar sin cobrar interés también vale: solo vuelve a empezar el plazo', () => {
    /* $1.030.000 / 30 = $34.333,33: la cuota se redondea a la centena —$34.400—,
       como en cualquier préstamo nuevo. Hasta el 17 oct 2026 el total quedaba en
       $1.032.000: $2.000 de más en algo que se llama «sin interés». Desde que
       extender el plazo ES financiar con $0 (DETALLES-PRESTAMOS #4), la deuda
       queda exacta y la última cuota es la menor. Con interés, el total sigue
       saliendo del cálculo (ver la de semanal, abajo). */
    const v = vistaFinanciar({ deuda: 1030000, interes: 0, periodos: 30, frecuencia: 'diario', fechaInicio: '2026-09-21' })
    expect(v.total).toBe(1030000)
    expect(v.cuota).toBe(34400)
  })

  it('semanal: 4 semanas son 4 cuotas de 28 días', () => {
    const v = vistaFinanciar({ deuda: 1030000, interes: 200000, periodos: 4, frecuencia: 'semanal', fechaInicio: '2026-09-21' })
    expect(v.periodos).toBe(4)
    expect(v.diasPlazo).toBe(28)
    expect(v.total).toBe(1230000)
  })
})

describe('el servidor decide la deuda, la tasa y la fecha', () => {
  const api = leer('app/api/prestamos/[id]/renovar/route.js')

  it('entra por la misma renovación, con `financiar: true`', () => {
    expect(api).toContain('const financiar = body.financiar === true')
  })
  it('la deuda es la de AHORA, no la que mandó la pantalla: si no, «sobraría» plata para entregar', () => {
    expect(api).toContain('const montoFinal = financiar ? minimoRenovacion : Number(montoPrestado)')
    // Y con monto = deuda la entrega es cero: no sale un peso del fajo.
    // (17 oct 2026) la diferencia sale de `efectivoDeLaRenovacion`, con la deuda del servidor.
    expect(api).toContain('const efectivo = efectivoDeLaRenovacion({ monto: montoFinal, deuda: minimoRenovacion, seguro: seguroRenovacion })')
    // Financiar no entrega billetes: no hay seguro que descontar (30 nov 2026).
    expect(api).toMatch(/const seguroRenovacion = financiar \|\| body\.soloCambioDeModo === true\n\s+\? 0/)
  })
  it('la tasa sale del interés en pesos, la fecha es hoy en el país del negocio, y va a cuota fija', () => {
    expect(api).toContain('tasaDeFinanciar(minimoRenovacion, interesFinanciado, {')
    expect(api).toContain("getLocalDateStr(session.user.country ?? 'co')")
    expect(api).toContain('const modoFinal = financiar ? MODO_FINANCIAR : modoRenovacion')
  })
  it('el tope del cliente no la frena: no sale plata nueva', () => {
    expect(api).toMatch(/if \(!financiar && original\.cliente\.montoMaximoPrestamo/)
  })
  it('sin deuda no hay nada que financiar', () => {
    expect(api).toContain('if (financiar && !(minimoRenovacion > 0))')
  })
  it('y queda en el Historial con su nombre', () => {
    expect(api).toContain("accion: financiar ? 'financiar_prestamo' : 'renovar_prestamo'")
    expect(leer('lib/activity-log-types.js')).toMatch(/financiar_prestamo: \{ label: 'Financió el saldo'/)
  })
})

describe('se encuentra donde él lo buscaba', () => {
  const pagina = leer('app/(dashboard)/prestamos/[id]/page.jsx')

  it('la fila va ANTES del recargo, en «Cambia lo que se cobra»', () => {
    const iFin = pagina.indexOf("id: 'financiar', nombre: 'Financiar el saldo'")
    const iRec = pagina.indexOf("id: 'recargo', nombre: 'Recargo por mora'")
    expect(iFin).toBeGreaterThan(-1)
    expect(iFin).toBeLessThan(iRec)
  })
  it('solo en un préstamo activo que debe algo, y con el permiso de gestionar', () => {
    expect(pagina).toContain('if (puedeGestionarPrestamos && estaActivo && !completado && minimoRenovacion > 0) {')
  })
  it('el buscador entiende sus palabras', () => {
    for (const p of ['financiar', 'financiar la cartulina', 'cobrar intereses', '30 dias mas', 'empezar de cero'])
      expect(SINONIMOS_GESTION.financiar, p).toContain(p)
  })
  it('la hoja manda solo el interés, el plazo y la frecuencia', () => {
    const hoja = leer('components/prestamos/FinanciarSaldo.jsx')
    expect(hoja).toContain('body: JSON.stringify({ ...(confirmado ? { confirmarClienteEnPerdidos: true } : {}), financiar: true, interes, diasPlazo: vista.diasPlazo, frecuencia })')
    // Y respeta a quien escribe en miles: 200 son $200.000.
    expect(hoja).toContain('montoCrudoConModo(cifra, modoAbreviado)')
    // Y el interés NO viene puesto: se elige.
    expect(hoja).toMatch(/setPct\(''\); setCifra\(''\)/)
  })
})

describe('al terminar, a la cartulina nueva', () => {
  it('sale de la hoja con `salirDeHojaHacia`: cerrar + router.replace no navega', () => {
    /* Pasó en el espejo: la base quedó financiada y la pantalla se quedó en la vieja
       con sus días de atraso. Ver la nota de `salirDeHojaHacia` en HojaInferior. */
    const hoja = leer('components/prestamos/FinanciarSaldo.jsx')
    expect(hoja).toContain('salirDeHojaHacia(router, `/prestamos/${data.id}`)')
    expect(hoja).not.toMatch(/\n\s*router\.replace\(`\/prestamos\//)
  })
})

/* ⚠ EL % ES AL MES, COMO AL CREAR UN PRÉSTAMO (Inversiones Jk, 25 sep 2026):
   «el cliente me está debiendo 660, yo le presto el 15 %, se lo voy a financiar
   a dos meses […] deberían de ser 858, y solamente suma un solo mes, 760». */
describe('el porcentaje de financiar es AL MES', () => {
  it('debe $660.400, 15 % a 8 semanas: lo mismo que un préstamo nuevo ($859.200)', () => {
    const interes = interesPorPorcentajeMensual(660400, 15, { periodos: 8, frecuencia: 'semanal' })
    expect(interes).toBe(198120)
    const v = vistaFinanciar({ deuda: 660400, interes, periodos: 8, frecuencia: 'semanal', fechaInicio: '2026-09-25' })
    const nuevo = calcularPrestamo({ montoPrestado: 660400, tasaInteres: 15, frecuencia: 'semanal', diasPlazo: 56, modoInteres: 'fijo' })
    expect(v.total).toBe(859200)
    expect(v.total).toBe(nuevo.totalAPagar)
    expect(v.cuota).toBe(107400)
  })

  it('a un mes (30 días o 4 semanas) no cambia nada: PRESTA MIL queda igual', () => {
    expect(interesPorPorcentajeMensual(1030000, 20, { periodos: 30, frecuencia: 'diario' })).toBe(interesPorPorcentaje(1030000, 20))
    expect(interesPorPorcentajeMensual(1030000, 20, { periodos: 4, frecuencia: 'semanal' })).toBe(interesPorPorcentaje(1030000, 20))
  })

  it('6 semanas son mes y medio', () => {
    expect(mesesDelPlazo({ periodos: 6, frecuencia: 'semanal' })).toBe(1.5)
    expect(interesPorPorcentajeMensual(1000000, 20, { periodos: 6, frecuencia: 'semanal' })).toBe(300000)
  })

  it('la hoja convierte el % con los meses del plazo, y lo dice', () => {
    const hoja = leer('components/prestamos/FinanciarSaldo.jsx')
    expect(hoja).toMatch(/interesPorPorcentajeMensual\(deuda, porcentajeDe\(pct\), \{ periodos: cuotas, frecuencia \}\)/)
    expect(leer('components/pantallas/Gestion.jsx')).toMatch(/rotulo="Qué porcentaje al mes"/)
  })
})
