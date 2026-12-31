// lib/lucas/soporte-whatsapp.js — Mensaje de soporte a WhatsApp con diagnóstico seguro.
// Solo incluye metadatos de la cuenta del negocio (correo, negocio, plan, saldos propios)
// y el motivo resumido. NUNCA incluye nombres, cédulas ni teléfonos de clientes finales.

export const WHATSAPP_SOPORTE_DEFAULT = '573011993001'

const fmtPesos = (n) => `$${Math.round(Number(n) || 0).toLocaleString('es-CO')}`

const MOTIVO_TEXTO = {
  renovar_plan: 'Renovar o cambiar de plan',
  bug: 'Falla o error en la aplicación',
  cuenta: 'Problema con mi cuenta o acceso',
  otro: 'Consulta de soporte',
}

/**
 * Construye el texto prellenado para escribir a soporte por WhatsApp.
 * Cuando el usuario llega desde Lucas, incluye su correo, negocio, plan,
 * resumen del caso y estado actual de caja para evitar idas y vueltas.
 */
export function construirMensajeSoporteWhatsApp({
  email = '',
  orgNombre = '',
  orgPlan = '',
  rol = '',
  motivo = '',
  resumen = '',
  disponible = null,
  enLaCalle = null,
  desdeLucas = false,
} = {}) {
  const lineas = [
    desdeLucas
      ? 'Hola, vengo desde Lucas y necesito ayuda en Control Finanzas.'
      : 'Hola, necesito ayuda con Control Finanzas.',
  ]

  const correoLimpio = String(email ?? '').trim()
  if (correoLimpio) lineas.push(`• Cuenta: ${correoLimpio}`)

  const negocioLimpio = String(orgNombre ?? '').trim()
  const planLimpio = String(orgPlan ?? '').trim()
  const rolTexto = rol === 'cobrador' ? 'Cobrador' : rol === 'owner' ? 'Dueño' : ''
  if (negocioLimpio || planLimpio) {
    const detalle = [planLimpio ? `Plan ${planLimpio}` : '', rolTexto].filter(Boolean).join(' · ')
    lineas.push(`• Negocio: ${negocioLimpio || 'Mi negocio'}${detalle ? ` (${detalle})` : ''}`)
  }

  const motivoLimpio = String(motivo ?? '').trim()
  const motivoLegible = MOTIVO_TEXTO[motivoLimpio] || motivoLimpio
  if (motivoLegible) lineas.push(`• Motivo: ${motivoLegible}`)

  const resumenLimpio = String(resumen ?? '').replace(/\s+/g, ' ').trim().slice(0, 240)
  if (resumenLimpio) lineas.push(`• Resumen: ${resumenLimpio}`)

  const tieneDisp = Number.isFinite(Number(disponible)) && disponible !== null
  const tieneCalle = Number.isFinite(Number(enLaCalle)) && enLaCalle !== null
  if (desdeLucas && (tieneDisp || tieneCalle)) {
    const partes = []
    if (tieneDisp) partes.push(`Disponible ${fmtPesos(disponible)}`)
    if (tieneCalle) partes.push(`En la calle ${fmtPesos(enLaCalle)}`)
    lineas.push(`• Caja hoy: ${partes.join(' · ')}`)
  }

  return lineas.join('\n')
}

export function urlSoporteWhatsApp(opts = {}, numero = WHATSAPP_SOPORTE_DEFAULT) {
  const num = String(numero || WHATSAPP_SOPORTE_DEFAULT).replace(/\D/g, '') || WHATSAPP_SOPORTE_DEFAULT
  return `https://wa.me/${num}?text=${encodeURIComponent(construirMensajeSoporteWhatsApp(opts))}`
}
