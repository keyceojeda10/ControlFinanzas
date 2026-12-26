// lib/notificaciones-habito-texto.js — Piezas puras (sin Prisma) para los avisos de hábito.

import { getUtcOffset, formatMoney } from '@/lib/i18n'

/** Hora (0..23), fecha YYYY-MM-DD y día de semana (0=dom..6=sáb) en hora local del país. */
export function horaYDiaLocal(country = 'co', ahora = new Date()) {
  const desfase = Math.abs(getUtcOffset(country))
  const local = new Date(ahora.getTime() - desfase * 3600000)
  return {
    hora: local.getUTCHours(),
    fecha: local.toISOString().slice(0, 10),
    diaSemana: local.getUTCDay(),
  }
}

export function textoArranqueRuta({ pendientes, montoFaltante, country = 'co' }) {
  const cobrosTxt = pendientes === 1 ? '1 cobro pendiente' : `${pendientes} cobros pendientes`
  return {
    titulo: 'Tu ruta de hoy está lista',
    mensaje: `Tienes ${cobrosTxt} por ${formatMoney(montoFaltante, country)}. Toca para arrancar tu jornada.`,
  }
}

export function textoRectaFinal({ faltan, montoFaltante, country = 'co' }) {
  const titulo = faltan === 1
    ? '¡A 1 cobro de cerrar el 100%!'
    : `¡A ${faltan} cobros de cerrar el 100%!`
  const clientesTxt = faltan === 1 ? '1 cliente' : `${faltan} clientes`
  return {
    titulo,
    mensaje: `Te falta${faltan === 1 ? '' : 'n'} solo ${clientesTxt} (${formatMoney(montoFaltante, country)}) para completar tu meta de hoy.`,
  }
}

export function textoMetaCumplida({ cobrados, totalRecaudado, country = 'co' }) {
  return {
    titulo: '¡Meta del día cumplida!',
    mensaje: `Cobraste el 100% de hoy (${cobrados} de ${cobrados} clientes · ${formatMoney(totalRecaudado, country)}). Excelente jornada.`,
  }
}

export function textoResumenSemanal({ recaudado, deltaPct = null, listosRenovar = 0, country = 'co' }) {
  const partes = []
  let recaudoTxt = `Recaudaste ${formatMoney(recaudado, country)}`
  if (typeof deltaPct === 'number' && Number.isFinite(deltaPct) && deltaPct !== 0) {
    recaudoTxt += ` (${deltaPct > 0 ? '+' : ''}${deltaPct}% vs la pasada)`
  }
  partes.push(recaudoTxt)
  if (listosRenovar > 0) {
    partes.push(listosRenovar === 1 ? '1 cliente listo para renovar' : `${listosRenovar} clientes listos para renovar`)
  }
  return {
    titulo: 'Resumen de tu semana',
    mensaje: `${partes.join(' · ')}.`,
  }
}
