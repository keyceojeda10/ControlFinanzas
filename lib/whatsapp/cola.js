// lib/whatsapp/cola.js
// Clasificador puro de la cola diaria de cobro por WhatsApp + control local de enviados del día.
// Reutiliza lib/whatsapp-plantillas.js y lib/whatsapp.js: nunca genera un chat vacío.

import { generarTextoPlantilla } from '@/lib/whatsapp-plantillas'
import { formatearTelefono } from '@/lib/whatsapp'

export const STORAGE_PREFIX = 'cf-wa-enviados'

/**
 * Fecha YYYY-MM-DD en zona horaria Bogotá (-5h).
 * Evita que a las 8 p.m. hora Colombia cambie de día por UTC.
 */
export function fechaHoyBogota(ahora = new Date()) {
  const bogota = new Date(ahora.getTime() - 5 * 60 * 60 * 1000)
  return bogota.toISOString().slice(0, 10)
}

export function claveEnviadosHoy(orgId = 'default', fechaIso = fechaHoyBogota()) {
  return `${STORAGE_PREFIX}:${orgId}:${fechaIso}`
}

export function leerEnviadosHoy(orgId = 'default', fechaIso = fechaHoyBogota()) {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(claveEnviadosHoy(orgId, fechaIso))
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function marcarEnviadoHoy(orgId = 'default', itemKey, fechaIso = fechaHoyBogota()) {
  const actual = leerEnviadosHoy(orgId, fechaIso)
  const ahora = new Date()
  const hora = ahora.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })
  const siguiente = { ...actual, [itemKey]: { hora, ts: ahora.getTime() } }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(claveEnviadosHoy(orgId, fechaIso), JSON.stringify(siguiente))
    } catch {}
  }
  return siguiente
}

/**
 * Decide la plantilla de mora según los días de atraso (mismo corte que PLANTILLAS).
 */
export function plantillaMoraPara(diasMora) {
  const d = Number(diasMora) || 0
  if (d > 15) return { id: 'mora_critica', nivel: 'critica', etiqueta: `Mora ${d}d · Crítica`, tono: 'critica' }
  if (d > 3) return { id: 'mora_firme', nivel: 'firme', etiqueta: `Mora ${d}d · Firme`, tono: 'firme' }
  return { id: 'mora_suave', nivel: 'suave', etiqueta: `Mora ${d}d · Suave`, tono: 'suave' }
}

/**
 * Clasifica los préstamos activos en las 3 colas del Centro de WhatsApp:
 *   - `hoy`: al día y con cuota pendiente hoy (sin pago hoy)
 *   - `mora`: días de mora > 0 (ordenados de menor a mayor o por severidad/monto)
 *   - `renovar`: al día y ≥ 80% pagado, listos para ofrecer renovación
 *
 * Los clientes sin teléfono se cuentan en `sinTelefono` para mostrarlo en la UI
 * en vez de desaparecer en silencio.
 */
export function clasificarColaWhatsApp(items = []) {
  const hoy = []
  const mora = []
  const renovar = []
  let sinTelefono = 0

  for (const raw of items) {
    if (!raw?.prestamo || !raw?.cliente) continue
    const tel = String(raw.cliente.telefono || '').replace(/\D/g, '')
    if (!tel) {
      sinTelefono += 1
      continue
    }

    const diasMora = Math.max(0, Number(raw.diasMora || 0))
    const montoEnMora = Math.max(0, Math.round(Number(raw.montoEnMora || 0)))
    const cuotaHoy = Math.max(0, Math.round(Number(raw.cuotaHoy || raw.prestamo.cuotaDiaria || 0)))
    const porcentaje = Math.max(0, Math.min(100, Math.round(Number(raw.porcentaje || 0))))
    const base = {
      prestamoId: raw.prestamo.id,
      clienteId: raw.cliente.id,
      cliente: raw.cliente,
      prestamo: raw.prestamo,
      rutaNombre: raw.rutaNombre || null,
      diasMora,
      montoEnMora,
      cuotaHoy,
      saldoPendiente: Math.max(0, Math.round(Number(raw.saldoPendiente ?? raw.prestamo.saldoPendiente ?? 0))),
      porcentaje,
      calificacion: raw.calificacion || null,
    }

    if (diasMora > 0) {
      const m = plantillaMoraPara(diasMora)
      mora.push({
        ...base,
        key: `mora:${raw.prestamo.id}`,
        cola: 'mora',
        plantillaId: m.id,
        nivelMora: m.nivel,
        etiquetaEstado: m.etiqueta,
        tonoBadge: m.tono,
      })
    } else {
      if (raw.cobroPendienteHoy && !raw.pagoHoy) {
        hoy.push({
          ...base,
          key: `hoy:${raw.prestamo.id}`,
          cola: 'hoy',
          plantillaId: 'recordatorio',
          etiquetaEstado: 'Cuota hoy',
          tonoBadge: 'hoy',
        })
      }
      if (porcentaje >= 80 && raw.prestamo.estado === 'activo') {
        renovar.push({
          ...base,
          key: `renovar:${raw.prestamo.id}`,
          cola: 'renovar',
          plantillaId: 'renovacion',
          etiquetaEstado: `${porcentaje}% · Listo`,
          tonoBadge: 'renovar',
        })
      }
    }
  }

  // Mora: primero los más urgentes/monto más alto
  mora.sort((a, b) => (b.diasMora - a.diasMora) || (b.montoEnMora - a.montoEnMora))
  // Hoy: orden natural de la ruta (ya viene ordenado por ordenRuta, nombre)
  // Renovar: mayor porcentaje pagado primero
  renovar.sort((a, b) => b.porcentaje - a.porcentaje)

  const montoCuotasHoy = hoy.reduce((s, it) => s + it.cuotaHoy, 0)
  const montoMora = mora.reduce((s, it) => s + (it.montoEnMora || it.cuotaHoy), 0)

  return {
    hoy,
    mora,
    renovar,
    sinTelefono,
    totales: {
      hoy: hoy.length,
      mora: mora.length,
      renovar: renovar.length,
      totalMensajes: hoy.length + mora.length + renovar.length,
      montoCuotasHoy,
      montoMora,
    },
  }
}

/**
 * Construye el texto y el enlace wa.me listo para abrir usando el motor oficial
 * de plantillas (`lib/whatsapp-plantillas.js`). Nunca devuelve un enlace vacío.
 */
export function construirMensajeCola(item, { orgNombre = '', orgId = null, ocultarSaldo = false, country = 'co' } = {}) {
  if (!item?.cliente || !item?.prestamo) return { texto: '', enlace: null }
  const ctx = {
    cliente: item.cliente,
    prestamo: {
      ...item.prestamo,
      diasMora: item.diasMora,
      montoEnMora: item.montoEnMora,
      saldoPendiente: item.saldoPendiente,
    },
    orgNombre,
    ocultarSaldo,
    cuentaTransferencia: item.cliente?.ruta?.cuentaTransferencia || null,
  }
  const texto = (generarTextoPlantilla(item.plantillaId, ctx, orgId) || '').trim()

  const tel = formatearTelefono(item.cliente.telefono, country)
  const enlace = tel && texto ? `https://wa.me/${tel}?text=${encodeURIComponent(texto)}` : null
  return { texto, enlace }
}
