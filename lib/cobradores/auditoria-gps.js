// lib/cobradores/auditoria-gps.js
// Motor puro de control GPS antifraude y liquidación de comisiones de cobradores (#11).
// Cero dependencias de Prisma o DOM: 100% testeable.

import { formatMoney } from '@/lib/i18n'

const RADIO_TIERRA_M = 6371000

/**
 * Distancia Haversine en metros entre dos coordenadas válidas.
 * Devuelve null si alguna coordenada falta o no es finita.
 */
export function distanciaMetros(lat1, lng1, lat2, lng2) {
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return null
  if (lat1 === '' || lng1 === '' || lat2 === '' || lng2 === '') return null
  const a1 = Number(lat1), o1 = Number(lng1), a2 = Number(lat2), o2 = Number(lng2)
  if (![a1, o1, a2, o2].every(Number.isFinite)) return null
  if ((a1 === 0 && o1 === 0) || (a2 === 0 && o2 === 0)) return null
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(a2 - a1)
  const dLng = toRad(o2 - o1)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a1)) * Math.cos(toRad(a2)) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * RADIO_TIERRA_M * Math.asin(Math.min(1, Math.sqrt(h))))
}

export function formatearDistancia(metros) {
  const m = Math.round(Number(metros) || 0)
  if (m >= 1000) return `${(Math.round(m / 100) / 10).toFixed(1).replace('.', ',')} km`
  return `${m} m`
}

/**
 * Analiza los pagos de un cobrador y detecta 3 señales antifraude:
 *   1. `lejos`: pago con GPS a más de `umbralMetros` (400m) del punto del cliente.
 *   2. `rafaga`: `minimoRafaga` (3+) pagos distintos registrados en <= `ventanaRafagaSeg` (60s).
 *   3. `sin_gps`: tasa alta (>=40% con mínimo 3 pagos) sin coordenadas.
 */
export function analizarAnomaliasGPS(
  pagos = [],
  { umbralMetros = 400, ventanaRafagaSeg = 60, minimoRafaga = 3 } = {},
) {
  const lista = Array.isArray(pagos) ? pagos : []
  const alertas = []
  let conGps = 0
  let sinGps = 0
  let lejos = 0

  for (const p of lista) {
    const tieneGpsPago = Number.isFinite(Number(p.latitud)) && Number.isFinite(Number(p.longitud)) && p.latitud != null && p.longitud != null
    if (tieneGpsPago) {
      conGps += 1
      const cLat = p.cliente?.latitud
      const cLng = p.cliente?.longitud
      if (cLat != null && cLng != null) {
        const dist = distanciaMetros(p.latitud, p.longitud, cLat, cLng)
        if (dist != null && dist > umbralMetros) {
          lejos += 1
          alertas.push({
            id: `lejos:${p.id}`,
            tipo: 'lejos',
            severidad: dist >= 1500 ? 'alta' : 'media',
            fechaPago: p.fechaPago,
            montoPagado: Math.round(Number(p.montoPagado || 0)),
            clienteId: p.cliente?.id || null,
            clienteNombre: p.cliente?.nombre || 'Cliente',
            distanciaM: dist,
            latitud: Number(p.latitud),
            longitud: Number(p.longitud),
            titulo: `Cobro a ${formatearDistancia(dist)} del cliente`,
            detalle: `${p.cliente?.nombre || 'Cliente'} · ${formatMoney(Math.round(Number(p.montoPagado || 0)))}`,
          })
        }
      }
    } else {
      sinGps += 1
    }
  }

  // Detectar ráfagas: 3 o más pagos en <= 60 segundos (ordenados por fechaPago asc)
  const ordenados = [...lista]
    .filter((p) => p.fechaPago)
    .sort((a, b) => new Date(a.fechaPago).getTime() - new Date(b.fechaPago).getTime())

  let rafagas = 0
  let i = 0
  while (i < ordenados.length) {
    const tInicio = new Date(ordenados[i].fechaPago).getTime()
    let j = i
    while (
      j + 1 < ordenados.length &&
      new Date(ordenados[j + 1].fechaPago).getTime() - tInicio <= ventanaRafagaSeg * 1000
    ) {
      j += 1
    }
    const grupo = ordenados.slice(i, j + 1)
    const clientesUnicos = new Set(grupo.map((g) => g.cliente?.id || g.prestamoId || g.id))
    if (grupo.length >= minimoRafaga && clientesUnicos.size >= minimoRafaga) {
      rafagas += 1
      const segs = Math.max(
        1,
        Math.round((new Date(grupo[grupo.length - 1].fechaPago).getTime() - tInicio) / 1000),
      )
      const totalGrupo = grupo.reduce((s, g) => s + Math.round(Number(g.montoPagado || 0)), 0)
      alertas.push({
        id: `rafaga:${grupo[0].id}`,
        tipo: 'rafaga',
        severidad: grupo.length >= 5 ? 'alta' : 'media',
        fechaPago: grupo[0].fechaPago,
        montoPagado: totalGrupo,
        cantidad: grupo.length,
        segundos: segs,
        clienteNombre: grupo.map((g) => g.cliente?.nombre).filter(Boolean).slice(0, 3).join(', '),
        titulo: `${grupo.length} cobros registrados en ${segs}s`,
        detalle: `Posible registro en lote · Total ${formatMoney(totalGrupo)}`,
      })
      i = j + 1
    } else {
      i += 1
    }
  }

  // Aviso informativo si gran parte de los pagos llega sin GPS
  const totalPagos = lista.length
  const pctSinGps = totalPagos > 0 ? Math.round((sinGps / totalPagos) * 100) : 0
  if (totalPagos >= 3 && pctSinGps >= 40) {
    alertas.push({
      id: 'sin_gps:resumen',
      tipo: 'sin_gps',
      severidad: pctSinGps >= 80 ? 'media' : 'baja',
      fechaPago: ordenados[ordenados.length - 1]?.fechaPago || null,
      titulo: `${sinGps} de ${totalPagos} cobros sin ubicación (${pctSinGps}%)`,
      detalle: 'Revisa que el celular del cobrador tenga el permiso de ubicación activo.',
    })
  }

  // Orden: alta -> media -> baja, luego más reciente primero
  const peso = { alta: 3, media: 2, baja: 1 }
  alertas.sort((a, b) => {
    const diff = (peso[b.severidad] || 0) - (peso[a.severidad] || 0)
    if (diff !== 0) return diff
    return new Date(b.fechaPago || 0).getTime() - new Date(a.fechaPago || 0).getTime()
  })

  const nivelRiesgo =
    lejos >= 2 || rafagas >= 2 || alertas.some((a) => a.severidad === 'alta')
      ? 'alto'
      : lejos >= 1 || rafagas >= 1 || pctSinGps >= 60
        ? 'medio'
        : 'bajo'

  return {
    alertas,
    resumen: {
      totalPagos,
      conGps,
      sinGps,
      pctConGps: totalPagos > 0 ? Math.round((conGps / totalPagos) * 100) : 100,
      lejos,
      rafagas,
      nivelRiesgo,
    },
  }
}

/**
 * Calcula la liquidación del cobrador para un período dado (al peso).
 */
export function calcularLiquidacionCobrador({
  recaudado = 0,
  gastosAprobados = 0,
  sueldoBase = 0,
  porcentajeComision = 0,
  bonoMeta = 0,
  descontarGastos = false,
} = {}) {
  const rec = Math.max(0, Math.round(Number(recaudado) || 0))
  const gastos = Math.max(0, Math.round(Number(gastosAprobados) || 0))
  const base = Math.max(0, Math.round(Number(sueldoBase) || 0))
  const pct = Math.max(0, Math.min(100, Number(porcentajeComision) || 0))
  const bono = Math.max(0, Math.round(Number(bonoMeta) || 0))
  const comision = Math.round((rec * pct) / 100)
  const descuento = descontarGastos ? gastos : 0
  const bruto = base + comision + bono
  const totalAPagar = Math.max(0, bruto - descuento)

  return {
    recaudado: rec,
    sueldoBase: base,
    porcentajeComision: pct,
    comision,
    bonoMeta: bono,
    descuentoGastos: descuento,
    bruto,
    totalAPagar,
  }
}

export function textoLiquidacionWhatsApp({
  cobradorNombre = 'Cobrador',
  periodoLabel = 'Últimos 7 días',
  liquidacion,
  orgNombre = '',
  country = 'co',
}) {
  const fmt = (n) => formatMoney(n, country)
  const lineas = [
    `*Liquidación · ${cobradorNombre}*`,
    `Período: ${periodoLabel}`,
    `Recaudado en el período: ${fmt(liquidacion.recaudado)}`,
    '',
  ]
  if (liquidacion.sueldoBase > 0) lineas.push(`• Sueldo base: ${fmt(liquidacion.sueldoBase)}`)
  if (liquidacion.porcentajeComision > 0) {
    lineas.push(`• Comisión (${liquidacion.porcentajeComision}%): ${fmt(liquidacion.comision)}`)
  }
  if (liquidacion.bonoMeta > 0) lineas.push(`• Bono: ${fmt(liquidacion.bonoMeta)}`)
  if (liquidacion.descuentoGastos > 0) {
    lineas.push(`• Descuento gastos: -${fmt(liquidacion.descuentoGastos)}`)
  }
  lineas.push('', `*Total a pagar: ${fmt(liquidacion.totalAPagar)}*`)
  if (orgNombre) lineas.push('', `_${orgNombre}_`)
  return lineas.join('\n')
}
