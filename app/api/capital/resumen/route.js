// app/api/capital/resumen/route.js
import { esEspejoDeRegistro } from '@/lib/dinero/sugerido'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { capitalEnCalle as capitalEnCalleDe } from '@/lib/dinero/reparto'
import { PAGOS_DEL_CALCULO } from '@/lib/dinero/pagos-del-calculo'
import { CAMPOS_DEL_REPARTO } from '@/lib/dinero/capital-base'
import { TEXTO_REEMPLAZADO } from '@/lib/dinero/corregir-prestamo'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function netoAjustes(movimientos = []) {
  return movimientos.reduce((acc, mov) => {
    const esIngreso = mov.saldoNuevo >= mov.saldoAnterior
    return acc + (esIngreso ? mov.monto : -mov.monto)
  }, 0)
}

// Suma los ajustes que reversan un desembolso o recaudo del mismo mes (préstamo
// eliminado, pago anulado, edición de monto), para no inflar "Prestado"/"Cobrado"
// con actividad que ya fue revertida.
function sumaReversiones(movimientos = [], prefijo) {
  return movimientos.reduce((acc, mov) => {
    return mov.descripcion?.startsWith(prefijo) ? acc + mov.monto : acc
  }, 0)
}

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  if (session.user.rol !== 'owner') {
    return Response.json({ error: 'Solo el administrador' }, { status: 403 })
  }

  const { organizationId } = session.user

  const capital = await prisma.capital.findUnique({ where: { organizationId } })

  // Primer día del mes actual (timezone Colombia UTC-5)
  const now = new Date()
  const colombiaOffset = -5
  const colombiaDate = new Date(now.getTime() + colombiaOffset * 60 * 60 * 1000)
  const inicioMes = new Date(Date.UTC(colombiaDate.getUTCFullYear(), colombiaDate.getUTCMonth(), 1) - colombiaOffset * 60 * 60 * 1000)

  const [
    desembolsos,
    recaudos,
    gastos,
    inyecciones,
    retiros,
    ajustes,
    prestamosHistoricos,
    pagosHistoricos,
    gastosHistoricos,
    movimientosManualesHistoricos,
    refsPrestamos,
    refsPagos,
    refsGastos,
  ] = await Promise.all([
    prisma.movimientoCapital.aggregate({
      where: { organizationId, tipo: 'desembolso', createdAt: { gte: inicioMes } },
      _sum: { monto: true },
      _count: true,
    }),
    prisma.movimientoCapital.aggregate({
      where: { organizationId, tipo: 'recaudo', createdAt: { gte: inicioMes } },
      _sum: { monto: true },
      _count: true,
    }),
    prisma.movimientoCapital.aggregate({
      where: { organizationId, tipo: 'gasto', createdAt: { gte: inicioMes } },
      _sum: { monto: true },
      _count: true,
    }),
    prisma.movimientoCapital.aggregate({
      where: { organizationId, tipo: 'inyeccion', createdAt: { gte: inicioMes } },
      _sum: { monto: true },
    }),
    prisma.movimientoCapital.aggregate({
      where: { organizationId, tipo: 'retiro', createdAt: { gte: inicioMes } },
      _sum: { monto: true },
    }),
    prisma.movimientoCapital.findMany({
      where: { organizationId, tipo: 'ajuste', createdAt: { gte: inicioMes } },
      select: { monto: true, saldoAnterior: true, saldoNuevo: true, descripcion: true },
    }),
    prisma.prestamo.aggregate({
      where: { organizationId, estado: { notIn: ['cancelado', 'pendiente_aprobacion'] } },
      _sum: { montoPrestado: true },
      _count: true,
    }),
    prisma.pago.aggregate({
      where: { organizationId, tipo: { notIn: ['recargo', 'descuento'] } },
      _sum: { montoPagado: true },
      _count: true,
    }),
    prisma.gastoMenor.aggregate({
      where: { organizationId, estado: 'aprobado' },
      _sum: { monto: true },
      _count: true,
    }),
    prisma.movimientoCapital.findMany({
      where: {
        organizationId,
        tipo: { in: ['capital_inicial', 'inyeccion', 'retiro', 'ajuste'] },
      },
      select: {
        tipo: true,
        monto: true,
        saldoAnterior: true,
        saldoNuevo: true,
        descripcion: true,
      },
    }),
    prisma.movimientoCapital.findMany({
      where: {
        organizationId,
        tipo: 'desembolso',
        referenciaTipo: 'prestamo',
        referenciaId: { not: null },
      },
      select: { referenciaId: true },
      distinct: ['referenciaId'],
    }),
    prisma.movimientoCapital.findMany({
      where: {
        organizationId,
        tipo: 'recaudo',
        referenciaTipo: 'pago',
        referenciaId: { not: null },
      },
      select: { referenciaId: true },
      distinct: ['referenciaId'],
    }),
    prisma.movimientoCapital.findMany({
      where: {
        organizationId,
        tipo: 'gasto',
        referenciaTipo: 'gasto',
        referenciaId: { not: null },
      },
      select: { referenciaId: true },
      distinct: ['referenciaId'],
    }),
  ])

  const desembolsado = (desembolsos._sum.monto ?? 0) - sumaReversiones(ajustes, 'Reverso desembolso')
  const recaudado = (recaudos._sum.monto ?? 0) - sumaReversiones(ajustes, 'Reverso recaudo') - sumaReversiones(ajustes, 'Reverso pago anulado')
  const gastado = gastos._sum.monto ?? 0
  const inyectado = inyecciones._sum.monto ?? 0
  const retirado = retiros._sum.monto ?? 0
  const ajustesNetos = netoAjustes(ajustes)
  const flujoOperativo = recaudado - desembolsado - gastado
  const flujoCajaTotal = flujoOperativo + inyectado - retirado + ajustesNetos

  const componentesManuales = movimientosManualesHistoricos.reduce((acc, mov) => {
    if (mov.tipo === 'capital_inicial') acc.capitalInicial += mov.monto
    if (mov.tipo === 'inyeccion') acc.inyecciones += mov.monto
    if (mov.tipo === 'retiro') acc.retiros += mov.monto
    if (mov.tipo === 'ajuste') {
      // El espejo de un préstamo o pago que ya no se cuenta: ver lib/dinero/sugerido.js.
      if (esEspejoDeRegistro(mov.descripcion)) return acc
      /* ⚠ El que dejó el saldo donde estaba no movió capital, y con los dos
         saldos iguales `>=` lo leería como ingreso. Es el interés perdonado,
         que se apunta pero no baja la caja. */
      if (Math.round(mov.saldoAnterior) === Math.round(mov.saldoNuevo)) return acc
      const esIngreso = mov.saldoNuevo >= mov.saldoAnterior
      acc.ajustes += esIngreso ? mov.monto : -mov.monto
    }
    return acc
  }, {
    capitalInicial: 0,
    inyecciones: 0,
    retiros: 0,
    ajustes: 0,
  })

  /* ⚠ AQUÍ SÍ VA LA SUMA DE `montoPrestado`, Y NO ES EL MISMO CASO QUE LA CAJA.
     Lo cambié al efectivo real —como en la caja del día— y MEDÍ QUE EMPEORABA:
     de 22 organizaciones con renovaciones, 16 se ALEJARON del saldo real.
     «Inversiones divinas» pasaba de desviarse $393.394 a $27.360.106.

     El motivo: esto no es el flujo de caja de un día, es una reconstrucción del
     LEDGER completo. Y el ledger apunta la renovación por los dos lados: el
     desembolso por lo que salió Y el recaudo que salda el préstamo viejo. Si
     aquí se resta solo el efectivo, la deuda absorbida se deja de contar en un
     lado y la cuenta se descuadra.

     En la caja del día es al revés: ahí solo interesa el efectivo que salió del
     bolsillo del cobrador. Ver `calcularDesembolsadoDia`. */
  const prestadoHistorico = prestamosHistoricos._sum?.montoPrestado ?? 0
  const cobradoHistorico = pagosHistoricos._sum?.montoPagado ?? 0
  const gastoHistorico = gastosHistoricos._sum?.monto ?? 0
  const baseManual = componentesManuales.capitalInicial + componentesManuales.inyecciones - componentesManuales.retiros + componentesManuales.ajustes
  const saldoSugerido = baseManual + cobradoHistorico - prestadoHistorico - gastoHistorico

  const totalPrestamosHistoricos = prestamosHistoricos._count ?? 0
  const totalPagosHistoricos = pagosHistoricos._count ?? 0
  const totalGastosHistoricos = gastosHistoricos._count ?? 0

  const coberturaPrestamos = totalPrestamosHistoricos > 0 ? Math.min(1, refsPrestamos.length / totalPrestamosHistoricos) : 1
  const coberturaPagos = totalPagosHistoricos > 0 ? Math.min(1, refsPagos.length / totalPagosHistoricos) : 1
  const coberturaGastos = totalGastosHistoricos > 0 ? Math.min(1, refsGastos.length / totalGastosHistoricos) : 1
  const coberturaPromedio = (coberturaPrestamos + coberturaPagos + coberturaGastos) / 3

  const calidadSugerencia = coberturaPromedio >= 0.98
    ? 'alta'
    : coberturaPromedio >= 0.85
      ? 'media'
      : 'baja'

  const saldoPersistido = capital?.saldo ?? 0
  const diferenciaVsPersistido = saldoPersistido - saldoSugerido

  const [carteraAgregada, carteraSinRuta, prestamosVivos] = await Promise.all([
    prisma.prestamo.aggregate({
      where: { organizationId, estado: 'activo', esClavo: false },
      _sum: { totalAPagar: true, totalPagado: true, abonadoCapital: true, montoPrestado: true },
      _count: true,
    }),
    prisma.prestamo.aggregate({
      where: { organizationId, estado: 'activo', esClavo: false, cliente: { rutaId: null } },
      _sum: { totalAPagar: true, totalPagado: true, abonadoCapital: true },
      _count: true,
    }),
    // «Capital en la calle» no se puede agregar en la base: depende de la tabla
    // de amortizacion de cada prestamo y de sus abonos a capital. Se traen los
    // activos con lo justo. `Σ montoPrestado` —lo que habia— no contesta esa
    // pregunta: contesta «cuanto sali a prestar alguna vez», que sobre la
    // cartera real es un 37,2% mas.
    prisma.prestamo.findMany({
      where: { organizationId, estado: 'activo', esClavo: false },
      select: {
        montoPrestado: true, ...CAMPOS_DEL_REPARTO, totalAPagar: true, totalPagado: true, abonadoCapital: true, modoInteres: true, sinPlazo: true,
        /* ⚠ SIN ESTO UN PRÉSTAMO ABIERTO SALE «AL DÍA» SIEMPRE: su mora es el
           interés devengado sin pagar, y un campo que no se pide vale `undefined`
           —no da error, decide en silencio—. Ver lib/dinero/devengar.js. */
        devengos: { select: { periodo: true, interes: true } },
        cuotasAmortizacion: { select: { numeroPeriodo: true, cuotaTotal: true, interes: true } },
        pagos: PAGOS_DEL_CALCULO,
      },
    }),
  ])
  const carteraTotal = Math.max(0, (carteraAgregada._sum.totalAPagar ?? 0) - (carteraAgregada._sum.totalPagado ?? 0))
  const capitalEnCalle = prestamosVivos.reduce((acc, p) => acc + capitalEnCalleDe(p), 0)

  /* ══ LA PLATA QUE SALIÓ Y NO VOLVIÓ ═══════════════════════════════════════
   *
   * «No entendí lo del préstamo de Frank» — Crediya, 25 ago 2026, después de
   * hacer la resta a mano: esperaba $51.586.706 de patrimonio y veía
   * $50.989.245.
   *
   * Su préstamo a FRANK ALMANZA salió el 13 de agosto por $500.000 y él borró
   * el préstamo el 19. Al borrarlo el sistema le devolvió el pago de $75.000
   * —ése era de ese momento— pero NO el desembolso, porque venía de un día ya
   * cerrado: devolverlo hoy rompería la caja del 13 y el cuadre de aquel día.
   * Eso es a propósito, ver `esDelDiaAbierto`.
   *
   * Lo que NO era a propósito es que esos $500.000 desaparecieran del total sin
   * una sola línea que lo dijera. «Una cifra que cambia un total sin aparecer
   * en la lista es de donde salen las preguntas.»
   *
   * ── CÓMO SE MIDE ──
   * Se netean TODOS los asientos de cada préstamo que ya no existe. Si la suma
   * da negativo, esa plata salió y no volvió. Sus tres borrados, al peso:
   *
   *     Nelson Cantillo  −2.119.000 +1.000.001 +2.119.000 −1.000.001 =        0
   *     Zully Villamizar   −450.000   +450.000                       =        0
   *     FRANK ALMANZA    −1.000.000 +1.000.000  −500.000 +75.000 −75.000 = −500.000
   *
   * El filtro son los `referenciaId` que alguna vez tuvieron un DESEMBOLSO:
   * así se sabe que son préstamos y no gastos ni inyecciones, que apuntan a
   * otra cosa con el mismo campo. */
  const noDevuelto = await prisma.$queryRaw`
    SELECT m.referenciaId AS id,
           MAX(CASE WHEN m.tipo = 'desembolso' THEN m.descripcion END) AS descripcion,
           MIN(m.createdAt) AS cuando,
           SUM(CASE WHEN m.saldoNuevo >= m.saldoAnterior THEN m.monto ELSE -m.monto END) AS neto
      FROM MovimientoCapital m
     WHERE m.organizationId = ${organizationId}
       AND m.referenciaId IS NOT NULL
       AND EXISTS (SELECT 1 FROM MovimientoCapital d
                    WHERE d.referenciaId = m.referenciaId
                      AND d.organizationId = m.organizationId
                      AND d.tipo = 'desembolso')
       AND NOT EXISTS (SELECT 1 FROM Prestamo p WHERE p.id = m.referenciaId)
       /* Uno quitado con «Corregir el préstamo» no salió y no volvió: su plata
          ya cuenta en el que lo reemplazó (11 dic 2026, Prestamos juan). */
       AND NOT EXISTS (SELECT 1 FROM ActividadLog a
                        WHERE a.organizationId = m.organizationId
                          AND a.entidadId = m.referenciaId
                          AND a.accion = 'eliminar_prestamo'
                          AND a.detalle LIKE ${`%${TEXTO_REEMPLAZADO}%`})
     GROUP BY m.referenciaId
    HAVING neto < -0.5
     ORDER BY neto ASC
     LIMIT 500`

  /* El nombre sale de la descripción del desembolso —«Desembolso préstamo a
     FRANK ALMANZA»—, que es lo único que queda de un préstamo borrado. Sin
     nombre la cifra vuelve a ser huérfana, que es el fallo que esto arregla. */
  /* ⚠ SE ENSEÑAN LOS PRIMEROS, NO LOS 50. Un negocio de la base tiene 51
     préstamos así, de una limpieza de junio: cincuenta y un renglones en rojo
     en la pantalla que abre cada mañana es alarmar, no informar. Va el total
     entero, los cuatro más grandes con su nombre, y cuántos quedan detrás —que
     es lo que hace falta para reconocer de qué se trata. */
  const TOPE_LISTA = 4
  const casosTodos = noDevuelto.map((x) => ({
    nombre: String(x.descripcion || '')
      .replace(/^Desembolso (préstamo a|por renovación -)\s*/i, '')
      // La marca del seguro descontado (lib/dinero/seguro.js) no es parte del nombre.
      .replace(/\s*\(descontado seguro \$[\d.,]+\)\s*$/i, '').trim() || 'Préstamo borrado',
    monto: Math.round(Math.abs(Number(x.neto) || 0)),
    cuando: x.cuando ?? null,
  }))
  const capitalNoDevuelto = {
    monto: Math.round(casosTodos.reduce((a, x) => a + x.monto, 0)),
    cuantos: casosTodos.length,
    casos: casosTodos.slice(0, TOPE_LISTA),
    mas: Math.max(0, casosTodos.length - TOPE_LISTA),
  }
  const prestamosActivosTotal = carteraAgregada._count ?? 0
  const carteraSinRutaTotal = Math.max(0, (carteraSinRuta._sum.totalAPagar ?? 0) - (carteraSinRuta._sum.totalPagado ?? 0))
  const prestamosSinRuta = carteraSinRuta._count ?? 0

  return Response.json({
    configurado: Boolean(capital),
    saldo: saldoPersistido,
    sugerido: {
      saldo: Math.round(saldoSugerido),
      diferenciaVsPersistido: Math.round(diferenciaVsPersistido),
      calidad: calidadSugerencia,
      cobertura: {
        prestamos: Math.round(coberturaPrestamos * 100),
        pagos: Math.round(coberturaPagos * 100),
        gastos: Math.round(coberturaGastos * 100),
      },
      componentes: {
        baseManual: Math.round(baseManual),
        capitalInicial: Math.round(componentesManuales.capitalInicial),
        inyecciones: Math.round(componentesManuales.inyecciones),
        retiros: Math.round(componentesManuales.retiros),
        ajustes: Math.round(componentesManuales.ajustes),
        prestadoHistorico: Math.round(prestadoHistorico),
        cobradoHistorico: Math.round(cobradoHistorico),
        gastoHistorico: Math.round(gastoHistorico),
      },
    },
    capitalNoDevuelto,
    cartera: {
      total: Math.round(carteraTotal),
      capitalEnCalle: Math.round(capitalEnCalle),
      prestamosActivos: prestamosActivosTotal,
      sinRuta: Math.round(carteraSinRutaTotal),
      prestamosSinRuta,
    },
    mes: {
      desembolsado,
      recaudado,
      gastos: gastado,
      inyectado,
      retirado,
      ajustesNetos,
      flujoNeto: flujoOperativo,
      flujoCajaTotal,
      prestamosOtorgados: desembolsos._count,
      pagosRecibidos: recaudos._count,
    },
  }, {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      'Pragma': 'no-cache',
    },
  })
}
