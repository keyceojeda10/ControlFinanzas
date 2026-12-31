/* ══ CUADRAR CAPITAL Y CUENTAS A UN SALDO OBJETIVO ═══════════════════════════
 *
 * Caso real de soporte (29 dic 2026): «tengo $21M disponibles en Bancolombia y
 * $0 en efectivo/Nequi/Daviplata; no me toques préstamos ni ganancias».
 *
 * Antes había que hacerlo a mano por SQL en producción. Aquí vive el algoritmo
 * exacto, puro en su planificación y atómico en su ejecución:
 *   1. Reasigna ajustes históricos sin cuenta a la cuenta principal para que
 *      «Ajustes sin cuenta» quede en $0.
 *   2. Asienta UN solo movimiento de capital (`capital_inicial` / `inyeccion` /
 *      `ajuste`) por el delta neto del capital total (`totalObjetivo − saldoActual`),
 *      directo en la cuenta principal (sin inflar el efectivo del día si el saldo
 *      está en banco).
 *   3. Balancea las cuentas restantes al peso exacto con traslados internos
 *      (`noMueveCapital: true`, `pasarEntreCuentas`), que NO alteran el capital
 *      total ni `recalcularSaldosCapital`, ni tocan préstamos, pagos o ganancias.
 */
import { getSaldosPorCuenta, columnasDeCuenta, pasarEntreCuentas } from '@/lib/capital'
import { yaDijoSuPlata } from '@/lib/dinero/plata-de-hoy'
import { esSinCuentaConocida, capitalSinRepartir, SIN_REPARTIR, NOMBRE_SIN_REPARTIR } from '@/lib/dinero/sin-repartir'

export const REF_CUADRE_CUENTAS = 'cuadre_cuentas'

/**
 * Empareja cuentas con sobrante (neto > objetivo) contra cuentas con faltante
 * (neto < objetivo) en el mínimo número de traslados internos. Pura.
 *
 * @param {{ key: string, nombre: string, actual: number, objetivo: number }[]} cuentas
 * @returns {{ desde: string, desdeNombre: string, hacia: string, haciaNombre: string, monto: number }[]}
 */
export function calcularTrasladosDeCuadre(cuentas) {
  const sobrantes = []
  const faltantes = []
  for (const c of cuentas) {
    const diff = Math.round(c.objetivo) - Math.round(c.actual)
    if (diff < 0) sobrantes.push({ key: c.key, nombre: c.nombre, restante: -diff })
    else if (diff > 0) faltantes.push({ key: c.key, nombre: c.nombre, restante: diff })
  }

  const traslados = []
  let i = 0
  let j = 0
  while (i < sobrantes.length && j < faltantes.length) {
    const s = sobrantes[i]
    const f = faltantes[j]
    const monto = Math.min(s.restante, f.restante)
    if (monto > 0) {
      traslados.push({
        desde: s.key,
        desdeNombre: s.nombre,
        hacia: f.key,
        haciaNombre: f.nombre,
        monto,
      })
    }
    s.restante -= monto
    f.restante -= monto
    if (s.restante <= 0) i++
    if (f.restante <= 0) j++
  }
  return traslados
}

/**
 * Arma el plan completo de cuadre (Antes → Después) sin tocar la base.
 * Sirve tanto para la tarjeta de confirmación de Lucas como para la ejecución.
 */
export function planearCuadreCuentas({ saldoActual, cuentasActuales = [], objetivos = [], restoEnCero = false }) {
  const reales = cuentasActuales.filter((c) => !esSinCuentaConocida(c))
  const objMap = new Map()
  for (const o of objetivos) {
    const key = String(o.cuenta ?? '').trim()
    const monto = Math.round(Number(o.monto))
    if (!key || !Number.isFinite(monto) || monto < 0) throw new Error('MONTO_INVALIDO')
    objMap.set(key, monto)
  }
  if (!objMap.size) throw new Error('SIN_OBJETIVOS')

  // Validar que cada cuenta pedida exista entre las reales del negocio
  const realesPorKey = new Map(reales.map((c) => [c.key, c]))
  for (const key of objMap.keys()) {
    if (!realesPorKey.has(key)) throw new Error(`CUENTA_INVALIDA:${key}`)
  }

  const filas = reales.map((c) => {
    const antes = Math.round(Number(c.neto) || 0)
    const despues = objMap.has(c.key)
      ? objMap.get(c.key)
      : (restoEnCero ? 0 : antes)
    return { key: c.key, nombre: c.nombre, antes, despues }
  })

  // Cuenta principal: primera cuenta objetivo con monto > 0, o primera con despues > 0, o efectivo.
  const cuentaPrincipal =
    filas.find((f) => objMap.has(f.key) && f.despues > 0)?.key
    ?? filas.find((f) => f.despues > 0)?.key
    ?? filas.find((f) => objMap.has(f.key))?.key
    ?? 'efectivo'

  const totalAntes = Math.round(Number(saldoActual) || 0)
  const totalDespues = filas.reduce((a, f) => a + f.despues, 0)
  const deltaCapital = totalDespues - totalAntes

  const sinCuenta = cuentasActuales
    .filter((c) => esSinCuentaConocida(c))
    .reduce((a, c) => a + Math.round(Number(c.neto) || 0), 0)

  // Proyectar cómo quedan las cuentas después de aplicar deltaCapital en cuentaPrincipal
  // e incluir «Capital sin repartir» (sin_registrar + ajuste sin cuenta + transferencia sin cuenta)
  // con objetivo $0 para que el cuadre absorba toda plata sin cuenta al peso exacto.
  const postCapital = [
    ...filas.map((f) => ({
      key: f.key,
      nombre: f.nombre,
      actual: f.key === cuentaPrincipal ? f.antes + deltaCapital : f.antes,
      objetivo: f.despues,
    })),
    ...(sinCuenta !== 0 ? [{ key: SIN_REPARTIR, nombre: NOMBRE_SIN_REPARTIR, actual: sinCuenta, objetivo: 0 }] : []),
  ]

  const traslados = calcularTrasladosDeCuadre(postCapital)

  return {
    totalAntes,
    totalDespues,
    deltaCapital,
    sinCuentaAbsorbido: sinCuenta,
    cuentaPrincipal,
    filas,
    traslados,
  }
}

/**
 * Ejecuta el cuadre completo dentro de una transacción Prisma (después de `asegurarCapital`).
 */
export async function ejecutarCuadreCuentas(tx, { organizationId, usuarioId, objetivos, restoEnCero = false, motivo = '' }) {
  const capRows = await tx.$queryRaw`
    SELECT id, saldo FROM Capital WHERE organizationId = ${organizationId} FOR UPDATE
  `
  if (!Array.isArray(capRows) || !capRows.length) throw new Error('CAPITAL_NO_ENCONTRADO')
  const capitalId = capRows[0].id
  const saldoActual = Math.round(Number(capRows[0].saldo || 0))

  const [cuentasActuales, yaLaDijo] = await Promise.all([
    getSaldosPorCuenta(tx, organizationId),
    yaDijoSuPlata(tx, organizationId),
  ])

  const plan = planearCuadreCuentas({ saldoActual, cuentasActuales, objetivos, restoEnCero })
  const colPrincipal = columnasDeCuenta(plan.cuentaPrincipal)
  const notaBase = String(motivo || '').trim()

  // Paso A: un único movimiento de capital por el delta neto (sin tocar movimientos históricos)
  if (plan.deltaCapital !== 0) {
    const tipo = plan.deltaCapital > 0
      ? (yaLaDijo ? 'inyeccion' : 'capital_inicial')
      : 'ajuste'
    const descripcion = notaBase
      ? `Cuadre de cuentas: ${notaBase}`.slice(0, 190)
      : `Cuadre de cuentas: disponible en $${plan.totalDespues.toLocaleString('es-CO')}`

    await tx.movimientoCapital.create({
      data: {
        capitalId,
        organizationId,
        tipo,
        monto: Math.abs(plan.deltaCapital),
        saldoAnterior: saldoActual,
        saldoNuevo: plan.totalDespues,
        descripcion,
        referenciaTipo: REF_CUADRE_CUENTAS,
        creadoPorId: usuarioId,
        ajusteArranqueRuta: false,
        noMueveCapital: false,
        ...colPrincipal,
      },
    })

    await tx.capital.update({
      where: { id: capitalId },
      data: { saldo: plan.totalDespues },
    })
  }

  // Paso B: releer saldos reales post-Paso A y balancear TODAS las cuentas + «Capital sin repartir»
  // (sin_registrar, ajustes sin cuenta y transferencias sin cuenta) mediante traslados internos
  // (`noMueveCapital: true`), igual que /api/caja/cuentas/cuadrar.
  const cuentasPostA = await getSaldosPorCuenta(tx, organizationId)
  const netosPostA = new Map(cuentasPostA.map((c) => [c.key, Math.round(Number(c.neto) || 0)]))
  const sinRepartirPostA = capitalSinRepartir(cuentasPostA)

  const paraTrasladar = [
    ...plan.filas.map((f) => ({
      key: f.key,
      nombre: f.nombre,
      actual: netosPostA.get(f.key) ?? 0,
      objetivo: f.despues,
    })),
    ...(sinRepartirPostA !== 0 ? [{ key: SIN_REPARTIR, nombre: NOMBRE_SIN_REPARTIR, actual: sinRepartirPostA, objetivo: 0 }] : []),
  ]
  const trasladosReales = calcularTrasladosDeCuadre(paraTrasladar)

  // Si hubo deriva histórica entre Capital.saldo y la suma de movimientos por cuenta,
  // cualquier remanente en una cuenta real se nivela contra SIN_REPARTIR para garantizar
  // que cada cuenta real quede EXACTA al peso objetivo.
  const proyectado = new Map(paraTrasladar.map((x) => [x.key, x.actual]))
  for (const t of trasladosReales) {
    proyectado.set(t.desde, (proyectado.get(t.desde) ?? 0) - t.monto)
    proyectado.set(t.hacia, (proyectado.get(t.hacia) ?? 0) + t.monto)
  }
  for (const f of plan.filas) {
    const quedo = proyectado.get(f.key) ?? 0
    const faltante = f.despues - quedo
    if (faltante > 0) {
      trasladosReales.push({ desde: SIN_REPARTIR, desdeNombre: NOMBRE_SIN_REPARTIR, hacia: f.key, haciaNombre: f.nombre, monto: faltante })
    } else if (faltante < 0) {
      trasladosReales.push({ desde: f.key, desdeNombre: f.nombre, hacia: SIN_REPARTIR, haciaNombre: NOMBRE_SIN_REPARTIR, monto: -faltante })
    }
  }

  for (const t of trasladosReales) {
    await pasarEntreCuentas(tx, {
      organizationId,
      desde: t.desde,
      hacia: t.hacia,
      monto: t.monto,
      descripcion: `Cuadre de cuentas (${t.desdeNombre} → ${t.haciaNombre})`,
      creadoPorId: usuarioId,
    })
  }

  return {
    ...plan,
    trasladosAplicados: trasladosReales.length,
  }
}
