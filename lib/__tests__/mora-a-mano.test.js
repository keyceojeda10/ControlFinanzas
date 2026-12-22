// 21 nov 2026: cobrar mora sin haberla configurado, de las dos formas.
// El caso de la captura del cliente: quincenal, $145.000 × 6 cuotas, prestó
// $600.000, venció el 20 sep; a 21 nov lleva 62 días y le falta $170.000.
import { describe, it, expect, vi, afterEach } from 'vitest'
import fs from 'fs'
import { calcularInteresMoratorio } from '@/lib/calculos'
import { montoMoratorioCon, periodosDeMas, periodosYaCobrados, notaPeriodos, tasaMensualPactada } from '@/lib/dinero/mora-a-mano'

const HOY = new Date('2026-11-21T17:00:00Z')
afterEach(() => vi.useRealTimers())
const base = (extra = {}) => ({
  id: 'p1', estado: 'activo', frecuencia: 'quincenal', modoInteres: 'fijo',
  montoPrestado: 600000, cuotaDiaria: 145000, totalAPagar: 870000, diasPlazo: 90, tasaInteres: 15,
  fechaInicio: new Date('2026-06-22T17:00:00Z'), fechaFin: new Date('2026-09-20T17:00:00Z'),
  pagos: [{ tipo: 'completo', montoPagado: 700000, fechaPago: new Date('2026-09-01T17:00:00Z'), nota: null }],
  ...extra,
})

describe('opción 2: cada quincena de más cobra otra quincena de interés', () => {
  it('el caso del cliente: 4 quincenas cumplidas a $45.000', () => {
    const r = periodosDeMas(base(), { ahora: HOY })
    expect(r.disponible).toBe(true)
    expect(r.diasDesdeFin).toBe(62)
    expect(r.cumplidos).toBe(4)
    expect(r.interesPorPeriodo).toBe(45000) // (145.000 × 6 − 600.000) ÷ 6
    expect(r.porCobrar).toBe(4)
    expect(r.nombre).toEqual(['quincena', 'quincenas'])
  })
  it('el interés es el PACTADO: un recargo anterior no lo encarece', () => {
    const r = periodosDeMas(base({ totalAPagar: 870000 + 90000 }), { ahora: HOY })
    expect(r.interesPorPeriodo).toBe(45000)
  })
  it('lo ya cobrado se descuenta, leyendo la nota', () => {
    const pagos = [...base().pagos, { tipo: 'recargo', montoPagado: 90000, fechaPago: new Date('2026-10-21T17:00:00Z'), nota: notaPeriodos(2, 'quincenal', new Date('2026-09-20T17:00:00Z')) }]
    const r = periodosDeMas(base({ pagos }), { ahora: HOY })
    expect(r.yaCobrados).toBe(2)
    expect(r.porCobrar).toBe(2)
  })
  it('la nota empieza siempre igual y se vuelve a leer', () => {
    expect(notaPeriodos(1, 'quincenal')).toBe('Interés de 1 quincena de más')
    expect(notaPeriodos(3, 'mensual')).toBe('Interés de 3 meses de más')
    expect(periodosYaCobrados([{ tipo: 'recargo', nota: notaPeriodos(3, 'semanal'), fechaPago: HOY }])).toBe(3)
    // Un recargo cualquiera o un moratorio no cuentan como períodos.
    expect(periodosYaCobrados([{ tipo: 'recargo', nota: 'Interés moratorio: 10 días', fechaPago: HOY }, { tipo: 'recargo', nota: 'mora', fechaPago: HOY }])).toBe(0)
  })
  it('no se ofrece si no ha vencido, si es abierto o si la cuota no lleva interés separable', () => {
    expect(periodosDeMas(base({ fechaFin: new Date('2026-12-01T17:00:00Z') }), { ahora: HOY }).disponible).toBe(false)
    expect(periodosDeMas(base(), { ahora: HOY, esAbierto: true }).disponible).toBe(false)
    expect(periodosDeMas(base({ cuotaDiaria: 90000 }), { ahora: HOY }).disponible).toBe(false) // 90.000 × 6 < 600.000
    expect(periodosDeMas(base({ estado: 'completado' }), { ahora: HOY }).disponible).toBe(false)
  })
})

describe('opción 1: % al mes, la misma cuenta del interés moratorio', () => {
  it('con las piezas de tasa 1, cualquier tasa da lo mismo que el cálculo de siempre', () => {
    const p = base()
    const piezas = calcularInteresMoratorio(p, [], [], 1, 5)
    expect(piezas.diasMoraEfectivos).toBeGreaterThan(0)
    for (const tasa of [2, 5, 10, 15, 20, 40]) {
      expect(montoMoratorioCon(piezas, tasa)).toBe(calcularInteresMoratorio(p, [], [], tasa, 5).montoMoratorio)
    }
  })
  it('sin tasa o sin días no ofrece nada', () => {
    expect(montoMoratorioCon({ montoBase: 100000, diasMoraEfectivos: 10, tope: 50000 }, 0)).toBe(0)
    expect(montoMoratorioCon({ montoBase: 100000, diasMoraEfectivos: 0, tope: 50000 }, 10)).toBe(0)
  })
})

describe('conectado de punta a punta', () => {
  const api = fs.readFileSync('app/api/prestamos/[id]/route.js', 'utf8')
  const ficha = fs.readFileSync('app/(dashboard)/prestamos/[id]/page.jsx', 'utf8')
  const hoja = fs.readFileSync('components/prestamos/CobrarMora.jsx', 'utf8')
  it('la API la manda a todo dueño, con su tasa y la del préstamo', () => {
    expect(api).toMatch(/if \(p\.estado === 'activo' && session\.user\.rol === 'owner'\) \{/)
    expect(api).toMatch(/tasaConfigurada: org\?\.tasaMoratorio > 0 \? org\.tasaMoratorio : 0,/)
    expect(api).toMatch(/tasaDelPrestamo: tasaMensualPactada\(p\),/)
    expect(api).toMatch(/periodosDeMas\(conTiempoComprado\(p\), \{ esAbierto: esAbiertoConDevengo\(p\) \}\)/)
    expect(api).toMatch(/\n    moraAMano,\n  \}\)/)
  })
  it('la ficha la pinta y la hoja escribe un recargo con la nota que la vuelve a leer', () => {
    expect(ficha).toMatch(/\{moraAMano && estaActivo && !completado && esOwner && \(\n\s+<CobrarMora/)
    expect(hoja).toMatch(/body: JSON\.stringify\(\{ montoPagado: Math\.round\(monto\), tipo: 'recargo', nota: nota\(\) \}\)/)
    expect(hoja).toMatch(/`Interés moratorio: \$\{pct\(tasa\)\} % al mes/)
    expect(hoja).toMatch(/notaPeriodos\(n, periodos\.frecuencia, periodos\.vencio\)/)
  })
})

describe('la tasa con la que se prestó', () => {
  it('el caso del cliente: «yo presto al 15 %»', () => {
    // 270.000 de interés ÷ 600.000 ÷ 3 meses
    expect(tasaMensualPactada(base())).toBe(15)
  })
  it('sin interés o sin plazo, no se inventa', () => {
    expect(tasaMensualPactada(base({ cuotaDiaria: 90000 }))).toBeNull()
    expect(tasaMensualPactada(base({ diasPlazo: 0 }))).toBeNull()
  })
})

describe('una sola puerta para la mora en la ficha', () => {
  const ficha = fs.readFileSync('app/(dashboard)/prestamos/[id]/page.jsx', 'utf8')
  const hoja = fs.readFileSync('components/prestamos/CobrarMora.jsx', 'utf8')
  it('la tarjeta y el modal viejos ya no están', () => {
    expect(ficha).not.toMatch(/>\s*Aplicar como recargo\s*</)
    expect(ficha).not.toMatch(/title="Aplicar interés moratorio"/)
    expect(ficha.match(/<CobrarMora/g)?.length).toBe(1)
  })
  it('abre con la tasa del negocio, si no la del préstamo, si no 10', () => {
    expect(hoja).toMatch(/const tasaInicial = tasaConfigurada > 0 \? tasaConfigurada : \(tasaDelPrestamo \?\? 10\)/)
  })
  it('con tasa y todo ya cobrado, no avisa', () => {
    expect(hoja).toMatch(/if \(tasaConfigurada > 0 && !\(conSuTasa > 0\) && !\(periodos\?\.porCobrar > 0\)\) return null/)
  })
})

describe('se lee bien', () => {
  const hoja = fs.readFileSync('components/prestamos/CobrarMora.jsx', 'utf8')
  it('«otro día», «otra quincena», y el porcentaje con coma', () => {
    expect(hoja).toMatch(/const MASCULINOS = new Set\(\['día', 'mes'\]\)/)
    expect(hoja).toMatch(/etiqueta: `\$\{otro\} \$\{uno\} de interés`/)
    expect(hoja).toMatch(/const pct = \(t\) => String\(Number\(t\)\)\.replace\('\.', ','\)/)
  })
})

describe('solo donde la cuota es pareja', () => {
  it('saldo, lineal, lineal dinámico y solo interés: ni otra quincena ni tasa del préstamo', () => {
    for (const modoInteres of ['saldo', 'lineal', 'lineal_dinamico', 'solo_interes']) {
      expect(periodosDeMas(base({ modoInteres }), { ahora: HOY }).disponible, modoInteres).toBe(false)
      expect(tasaMensualPactada(base({ modoInteres })), modoInteres).toBeNull()
    }
  })
  it('clásico, de una vez, proporcional y manual: sí', () => {
    for (const modoInteres of ['fijo', 'unico', 'proporcional', 'manual']) {
      expect(periodosDeMas(base({ modoInteres }), { ahora: HOY }).disponible, modoInteres).toBe(true)
    }
  })
  it('un abierto no, aunque su modo sea clásico', () => {
    expect(periodosDeMas(base({ sinPlazo: true }), { ahora: HOY }).disponible).toBe(false)
    expect(tasaMensualPactada(base({ sinPlazo: true }))).toBeNull()
  })
  it('más de 50 % al mes no se ofrece como «la tasa del préstamo»', () => {
    // manual: prestó 24.000, 4 cuotas quincenales de 20.000 → 116,7 % al mes (caso real de producción)
    expect(tasaMensualPactada(base({ modoInteres: 'manual', montoPrestado: 24000, cuotaDiaria: 20000, diasPlazo: 60 }))).toBeNull()
  })
})

describe('lo que encontró la prueba exhaustiva del espejo (21 nov 2026)', () => {
  it('«de una vez»: cobrar quincenas de más no encarece la siguiente', () => {
    const unico = base({ modoInteres: 'unico', frecuencia: 'diario', diasPlazo: 30, cuotaDiaria: 23000, totalAPagar: 690000, fechaFin: new Date('2026-09-20T17:00:00Z') })
    const antes = periodosDeMas(unico, { ahora: HOY })
    const recargo = { tipo: 'recargo', montoPagado: antes.interesPorPeriodo * 40, fechaPago: HOY, nota: notaPeriodos(40, 'diario') }
    const despues = periodosDeMas({ ...unico, totalAPagar: 690000 + recargo.montoPagado, pagos: [...unico.pagos, recargo] }, { ahora: HOY })
    expect(despues.interesPorPeriodo).toBe(antes.interesPorPeriodo)
    expect(despues.yaCobrados).toBe(40)
  })
  it('la mora no cobra mora: después de aplicarla, no ofrece más por los mismos días', () => {
    // A la fecha del caso: `calcularInteresMoratorio` cuenta los días con el reloj.
    vi.useFakeTimers()
    vi.setSystemTime(HOY)
    const p = base()
    const primera = calcularInteresMoratorio(p, [], [], 15, 5)
    expect(primera.montoMoratorio).toBeGreaterThan(0)
    const recargo = { tipo: 'recargo', montoPagado: primera.montoMoratorio, fechaPago: HOY, nota: 'Interés moratorio: 15 % al mes' }
    const luego = { ...p, totalAPagar: p.totalAPagar + primera.montoMoratorio, pagos: [...p.pagos, recargo] }
    const segunda = calcularInteresMoratorio(luego, [], [], 15, 5)
    expect(segunda.montoBase).toBe(primera.montoBase)
    expect(segunda.montoMoratorio).toBe(0)
    vi.useRealTimers()
  })
  /* 21 dic 2026. Un mes después la mora de este préstamo llega al tope (la
     mitad del saldo, $85.000). Al aplicarla el saldo sube con ella, el tope se
     medía sobre ESE saldo ($127.500) y volvía a ofrecer $1.700 por los mismos
     días: la mora cobraba mora a través del tope. */
  it('con el tope alcanzado, aplicarla no sube el tope', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-21T17:00:00Z'))
    const p = base()
    const primera = calcularInteresMoratorio(p, [], [], 15, 5)
    expect(primera.topado).toBe(true)
    expect(primera.montoMoratorio).toBe(85000)
    const recargo = { tipo: 'recargo', montoPagado: primera.montoMoratorio, fechaPago: new Date('2026-12-21T17:00:00Z'), nota: 'Interés moratorio: 15 % al mes' }
    const luego = { ...p, totalAPagar: p.totalAPagar + primera.montoMoratorio, pagos: [...p.pagos, recargo] }
    const segunda = calcularInteresMoratorio(luego, [], [], 15, 5)
    expect(segunda.tope).toBe(primera.tope)
    expect(segunda.montoMoratorio).toBe(0)
    vi.useRealTimers()
  })
  it('ni sobre las quincenas de más ya cobradas', () => {
    const p = base()
    const sin = calcularInteresMoratorio(p, [], [], 15, 5)
    const recargo = { tipo: 'recargo', montoPagado: 90000, fechaPago: HOY, nota: notaPeriodos(2, 'quincenal') }
    const con = calcularInteresMoratorio({ ...p, totalAPagar: p.totalAPagar + 90000, pagos: [...p.pagos, recargo] }, [], [], 15, 5)
    expect(con.montoBase).toBe(sin.montoBase)
  })
  it('un recargo que no es de mora sí cuenta en la base (es deuda)', () => {
    const p = base()
    const sin = calcularInteresMoratorio(p, [], [], 15, 5)
    const recargo = { tipo: 'recargo', montoPagado: 50000, fechaPago: HOY, nota: 'Gastos de cobranza' }
    const con = calcularInteresMoratorio({ ...p, totalAPagar: p.totalAPagar + 50000, pagos: [...p.pagos, recargo] }, [], [], 15, 5)
    expect(con.montoBase).toBe(sin.montoBase + 50000)
  })
})

/* ══ LA FICHA SE CAÍA (30 nov 2026) ══════════════════════════════════════════
   Negocio con tasa de mora configurada (10 %) y un préstamo quincenal sin días
   de mora pero con quincenas de más: la API manda `porTasa: null`, y
   `montoMoratorioCon(null, 10)` reventaba con «Cannot read properties of null
   (reading 'montoBase')» —el `= {}` por defecto solo cubre `undefined`—. 82
   veces en una semana, la ficha entera en blanco. */
describe('sin días de mora, la ficha no se cae', () => {
  it('montoMoratorioCon con null o undefined da 0', () => {
    expect(montoMoratorioCon(null, 10)).toBe(0)
    expect(montoMoratorioCon(undefined, 10)).toBe(0)
  })
  it('CobrarMora pinta con porTasa null, tasa configurada y quincenas de más', async () => {
    const { createElement } = await import('react')
    const { renderToStaticMarkup } = await import('react-dom/server')
    const { default: CobrarMora } = await import('@/components/prestamos/CobrarMora')
    const moraAMano = {
      porTasa: null, diasGracia: 5, tasaConfigurada: 10, tasaDelPrestamo: 20,
      periodos: { disponible: true, porCobrar: 1, interesPorPeriodo: 50000, nombre: ['quincena', 'quincenas'], frecuencia: 'quincenal', vencio: '2026-11-15' },
    }
    expect(() => renderToStaticMarkup(createElement(CobrarMora, { prestamoId: 'p1', moraAMano, saldoPendiente: 500000 }))).not.toThrow()
  })
})
