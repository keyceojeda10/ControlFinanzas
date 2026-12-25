// lib/dinero/socios-cuenta.js — Regla única de cuentas de un socio.
//
// Los cuatro tipos de movimiento en `AporteSocio.tipo`:
//   · 'aporte'   — capital que puso el socio (sube su capital y entra al negocio)
//   · 'retiro'   — devolución de capital al socio (baja su capital y sale del negocio)
//   · 'utilidad' — ganancia repartida por % de capital (sube lo ganado, NO toca caja, NO sube su %)
//   · 'pago'     — pago de ganancia al socio (baja «Le debes» y sale del negocio, NO baja su capital)
//
// Además, un préstamo asignado a un socio (`Prestamo.socioId`) puede llevar
// `socioPorcentaje` (1–100; `null` = 100% por compatibilidad con préstamos
// anteriores). El socio gana ese % exclusivamente sobre los INTERESES cobrados
// del préstamo, cuota a cuota — nunca sobre el capital devuelto.

/** Normaliza un porcentaje de socio (1..100, hasta 1 decimal). Vacío/null → null. */
export function normalizarPorcentajeSocio(valor) {
  if (valor === null || valor === undefined || valor === '') return null
  const n = Number(valor)
  if (!Number.isFinite(n)) return null
  const clamped = Math.max(1, Math.min(100, Math.round(n * 10) / 10))
  return clamped
}

/** Parte de los intereses cobrados de un préstamo que corresponde al socio. */
export function interesDelSocioEnPrestamo(interesTotal, socioPorcentaje) {
  const base = Number(interesTotal) || 0
  if (base <= 0) return 0
  const pct = socioPorcentaje == null ? 100 : normalizarPorcentajeSocio(socioPorcentaje) ?? 100
  return Math.round(base * (pct / 100))
}

/** Clasifica los movimientos de `AporteSocio` sin mezclar capital con ganancias. */
export function clasificarMovimientosSocio(aportes = []) {
  let capitalAportado = 0
  let utilidadesAsignadas = 0
  let totalPagosGanancia = 0
  let totalRetirosCapital = 0

  for (const a of aportes || []) {
    const m = Number(a?.monto) || 0
    if (m <= 0) continue
    if (a.tipo === 'retiro') totalRetirosCapital += m
    else if (a.tipo === 'pago') totalPagosGanancia += m
    else if (a.tipo === 'utilidad') utilidadesAsignadas += m
    else capitalAportado += m
  }

  const capitalInvertido = Math.max(0, Math.round(capitalAportado - totalRetirosCapital))
  return {
    capitalAportado: Math.round(capitalAportado),
    utilidadesAsignadas: Math.round(utilidadesAsignadas),
    totalPagosGanancia: Math.round(totalPagosGanancia),
    totalRetirosCapital: Math.round(totalRetirosCapital),
    capitalInvertido,
  }
}

/**
 * Resume la cuenta de un socio unificando ambos modelos sin doble conteo:
 *   · Préstamos con `socioPorcentaje` explícito (1..100) siempre suman su parte
 *     directa de intereses cobrados.
 *   · Si hubo repartos por % de capital (`utilidadesAsignadas > 0`), los
 *     préstamos legados sin `socioPorcentaje` solo sirven de trazabilidad (no
 *     se suman encima del reparto para no contar doble).
 *   · Si no hubo repartos (`utilidadesAsignadas === 0`), también cuentan los
 *     préstamos legados asignados al socio (`socioPorcentaje == null` → 100%).
 */
export function resumenCuentaSocio({ aportes = [], prestamos = [] } = {}) {
  const mov = clasificarMovimientosSocio(aportes)

  let interesesPorcentajeExplicito = 0
  let interesesLegadoSinPct = 0

  for (const p of prestamos || []) {
    const interesSocio = Number(p?.interesSocio ?? interesDelSocioEnPrestamo(p?.interesesCobrados, p?.socioPorcentaje)) || 0
    if (p?.socioPorcentaje != null) {
      interesesPorcentajeExplicito += interesSocio
    } else {
      interesesLegadoSinPct += interesSocio
    }
  }

  const haGanado = Math.round(
    mov.utilidadesAsignadas > 0
      ? mov.utilidadesAsignadas + interesesPorcentajeExplicito
      : interesesPorcentajeExplicito + interesesLegadoSinPct
  )

  const leDebes = Math.max(0, Math.round(haGanado - mov.totalPagosGanancia))

  return {
    ...mov,
    interesesPrestamosSocio: Math.round(interesesPorcentajeExplicito + interesesLegadoSinPct),
    haGanado,
    leDebes,
  }
}

export const TIPOS_MOVIMIENTO_SOCIO = {
  aporte:   { concepto: 'Puso capital',        signo: '+', tono: 'aporte' },
  utilidad: { concepto: 'Ganancia repartida',  signo: '+', tono: 'reparto' },
  pago:     { concepto: 'Le pagaste ganancia', signo: '−', tono: 'pago' },
  retiro:   { concepto: 'Retiró capital',      signo: '−', tono: 'retiro' },
}
