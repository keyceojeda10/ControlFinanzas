// lib/lucas/oportunidades.js
// Lógica pura y determinista (0 costo LLM, 0 queries extra) para las
// oportunidades accionables diarias de Lucas en el Inicio del dueño.

const PREFIJO_PAIS = {
  co: '57', mx: '52', pe: '51', ec: '593', do: '1', ve: '58',
  hn: '504', gt: '502', sv: '503', ni: '505', cr: '506', pa: '507',
  us: '1', ar: '54', cl: '56', bo: '591', py: '595', uy: '598',
}

/** Limpia el teléfono y antepone el indicativo del país si hace falta. */
export function telefonoWhatsApp(tel, country = 'co') {
  const digitos = String(tel ?? '').replace(/\D/g, '')
  if (digitos.length < 7) return null
  const prefijo = PREFIJO_PAIS[country] ?? '57'
  if (digitos.startsWith(prefijo) && digitos.length > 10) return digitos
  if (digitos.length === 10 && prefijo === '57') return `57${digitos}`
  if (digitos.length <= 10 && !digitos.startsWith(prefijo)) return `${prefijo}${digitos}`
  return digitos
}

/** Mensaje cordial listo para ofrecer la renovación a un buen cliente. */
export function mensajeRenovacionWA(cliente, fmt) {
  const primerNombre = String(cliente?.clienteNombre ?? '').trim().split(/\s+/)[0] || 'hola'
  const pct = Math.round(Number(cliente?.porcentaje ?? 80))
  const cuotas = Number(cliente?.cuotasRestantes ?? 0)
  const saldo = fmt ? fmt(cliente?.saldoPendiente ?? 0) : `$${cliente?.saldoPendiente ?? 0}`
  const anterior = Number(cliente?.montoPrestado ?? 0) > 0 && fmt ? fmt(cliente.montoPrestado) : null
  const tramoCuotas = cuotas > 0
    ? ` y solo te ${cuotas === 1 ? 'queda 1 cuota' : `quedan ${cuotas} cuotas`} (${saldo})`
    : ` (saldo ${saldo})`
  const oferta = anterior ? ` por ${anterior}` : ''
  return `Hola ${primerNombre}, ya llevas el ${pct}% de tu crédito al día${tramoCuotas}. Si deseas, hoy mismo te lo renovamos${oferta} para que sigas con plata en mano sin perder tu cupo.`
}

/**
 * Extrae las oportunidades reales del resumen del Dashboard:
 *  1. Buenos pagadores al día con >= 80% pagado listos para renovar.
 *  2. Plata quieta en caja (>= 30% del capital total y con cartera activa).
 */
export function detectarOportunidadesInicio(data) {
  if (!data) return { renovables: [], potencialRenovar: 0, cajaQuieta: null }

  const brutos = Array.isArray(data?.alertas?.proximosACompletar)
    ? data.alertas.proximosACompletar
    : []

  // Solo clientes AL DÍA (alDia !== false y sin mora) y con saldo vivo.
  const renovables = brutos
    .filter((p) => {
      if (!p || !p.prestamoId) return false
      if (p.alDia === false || Number(p.diasMora ?? 0) > 0) return false
      const pct = Number(p.porcentaje ?? 0)
      const saldo = Number(p.saldoPendiente ?? 0)
      return pct >= 80 && pct < 100 && saldo > 0
    })
    .sort((a, b) => Number(b.porcentaje ?? 0) - Number(a.porcentaje ?? 0) || Number(b.montoPrestado ?? 0) - Number(a.montoPrestado ?? 0))

  const potencialRenovar = renovables.reduce((s, p) => s + Math.max(0, Number(p.montoPrestado ?? 0)), 0)

  const caja = Number(data?.finanzas?.cajaDisponible ?? 0)
  const enCalle = Math.max(0, Number(data?.prestamos?.capitalEnCalle ?? 0))
  const activos = Number(data?.prestamos?.activos ?? 0)
  let cajaQuieta = null

  if (caja > 0 && activos > 0 && enCalle > 0) {
    const capitalTotal = caja + enCalle
    const pctQuieta = Math.round((caja / capitalTotal) * 100)
    if (pctQuieta >= 30) {
      cajaQuieta = {
        monto: Math.round(caja),
        pctCapital: pctQuieta,
        estimado20: Math.round(caja * 0.2),
      }
    }
  }

  return {
    renovables,
    potencialRenovar: Math.round(potencialRenovar),
    cajaQuieta,
  }
}
