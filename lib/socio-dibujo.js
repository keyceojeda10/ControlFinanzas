// lib/socio-dibujo.js — Tarjeta ejecutiva PNG «Estado de Cuenta · Socio»
// en estética Obsidiana & Oro con el logo oficial de Control Finanzas (`marcaCF`).
//
// Pensada para enviar por WhatsApp al socio (que no tiene sesión en la app):
// CERO nombres de clientes, CERO emojis, 100% transparencia en capital y ganancias.

import { marcaCF, guilloche, encoge, raya } from '@/lib/recibo-dibujo'

const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
const MONO = '"Space Grotesk", ui-monospace, SFMono-Regular, Menlo, monospace'

const PALETA = {
  fondo: '#141519',
  panel: '#1C1E26',
  oro: '#F5C518',
  oroOscuro: '#D9A50E',
  verde: '#2FBE6A',
  tinta: '#FFFFFF',
  tinta2: 'rgba(255,255,255,0.74)',
  tinta3: 'rgba(255,255,255,0.52)',
  linea: 'rgba(255,255,255,0.10)',
  bordeOro: 'rgba(245,197,24,0.34)',
}

function rectRedondeado(ctx, x, y, w, h, r) {
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r)
  else ctx.rect(x, y, w, h)
}

export function dibujarEstadoCuentaSocio({
  nombre = 'Socio',
  negocio = '',
  fecha = '',
  capitalInvertido = 0,
  haGanado = 0,
  totalPagosGanancia = 0,
  leDebes = 0,
  capitalEnCalle = 0,
  prestamosActivos = 0,
  participacionPct = null,
  formatear,
}) {
  const W = 420
  const H = 486
  const DPR = 2
  const canvas = document.createElement('canvas')
  canvas.width = W * DPR
  canvas.height = H * DPR
  const ctx = canvas.getContext('2d')
  ctx.scale(DPR, DPR)

  const fmt = typeof formatear === 'function' ? formatear : (n) => `$${Math.round(n || 0).toLocaleString('es-CO')}`

  // Fondo Obsidiana + guilloché dorado
  ctx.fillStyle = PALETA.fondo
  ctx.fillRect(0, 0, W, H)
  guilloche(ctx, 0, 0, W, 200, PALETA.oro, 0.08)

  // Banda superior dorada
  const grad = ctx.createLinearGradient(0, 0, W, 0)
  grad.addColorStop(0, PALETA.oro)
  grad.addColorStop(0.5, PALETA.oroOscuro)
  grad.addColorStop(1, PALETA.oro)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, 5)

  const pad = 26

  // ── Encabezado con logo oficial CF ──
  marcaCF(ctx, pad, 24, 30)

  ctx.textAlign = 'left'
  ctx.fillStyle = PALETA.oro
  ctx.font = `800 10px ${SANS}`
  ctx.fillText('ESTADO DE CUENTA · SOCIO', pad + 40, 36)

  const subFechaRaw = fecha || new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
  const subFecha = negocio ? `${subFechaRaw} · ${negocio}` : subFechaRaw
  ctx.fillStyle = PALETA.tinta2
  const tamSub = encoge(ctx, subFecha, 215, 11.5, 9.5, '600', SANS)
  ctx.font = `600 ${tamSub}px ${SANS}`
  ctx.fillText(subFecha, pad + 40, 51)

  // Chip derecho (% participación o Activo)
  const chipTexto = participacionPct != null && participacionPct > 0
    ? `${String(Math.round(participacionPct * 10) / 10).replace('.', ',')}% capital`
    : 'Al día'
  ctx.font = `700 11px ${SANS}`
  const chipW = Math.max(74, ctx.measureText(chipTexto).width + 20)
  const chipX = W - pad - chipW
  rectRedondeado(ctx, chipX, 26, chipW, 24, 12)
  ctx.fillStyle = 'rgba(245,197,24,0.16)'
  ctx.fill()
  ctx.strokeStyle = PALETA.bordeOro
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.fillStyle = PALETA.oro
  ctx.fillText(chipTexto, chipX + chipW / 2, 42)
  ctx.textAlign = 'left'

  // ── Nombre del socio + cifra principal (Le debes) ──
  const tamNombre = encoge(ctx, nombre, W - pad * 2, 20, 14, '700', SANS)
  ctx.fillStyle = PALETA.tinta
  ctx.font = `700 ${tamNombre}px ${SANS}`
  ctx.fillText(nombre, pad, 92)

  ctx.fillStyle = PALETA.tinta3
  ctx.font = `600 12px ${SANS}`
  ctx.fillText(leDebes > 0 ? 'Ganancia pendiente por entregarte' : 'Ganancias al día', pad, 114)

  const valorHero = fmt(leDebes)
  ctx.fillStyle = leDebes > 0 ? PALETA.oro : PALETA.verde
  const tamHero = encoge(ctx, valorHero, W - pad * 2, 42, 26, '800', MONO)
  ctx.font = `800 ${tamHero}px ${MONO}`
  ctx.fillText(valorHero, pad, 158)

  const subCapital = `Tu capital invertido hoy: ${fmt(capitalInvertido)}`
  ctx.fillStyle = PALETA.tinta2
  const tamCap = encoge(ctx, subCapital, W - pad * 2, 13, 10.5, '600', SANS)
  ctx.font = `600 ${tamCap}px ${SANS}`
  ctx.fillText(subCapital, pad, 182)

  // ── Grid 2×2 de cifras claras ──
  const gridY = 204
  const gap = 10
  const cardW = (W - pad * 2 - gap) / 2
  const cardH = 88

  const celdas = [
    { label: 'CAPITAL INVERTIDO', valor: fmt(capitalInvertido), sub: 'vigente en el negocio', color: PALETA.tinta },
    { label: 'INTERESES GANADOS', valor: fmt(haGanado), sub: 'acumulado a tu favor', color: PALETA.verde },
    { label: 'GANANCIAS ENTREGADAS', valor: fmt(totalPagosGanancia), sub: 'ya pagado', color: PALETA.tinta },
    { label: 'EN LA CALLE HOY', valor: fmt(capitalEnCalle), sub: `${prestamosActivos} ${prestamosActivos === 1 ? 'préstamo' : 'préstamos'}`, color: PALETA.oro },
  ]

  celdas.forEach((c, i) => {
    const col = i % 2
    const row = Math.floor(i / 2)
    const cx = pad + col * (cardW + gap)
    const cy = gridY + row * (cardH + gap)

    rectRedondeado(ctx, cx, cy, cardW, cardH, 16)
    ctx.fillStyle = PALETA.panel
    ctx.fill()
    ctx.strokeStyle = PALETA.linea
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.textAlign = 'left'
    ctx.fillStyle = PALETA.tinta3
    ctx.font = `700 9.5px ${SANS}`
    ctx.fillText(c.label, cx + 14, cy + 24)

    ctx.fillStyle = c.color
    const tv = encoge(ctx, c.valor, cardW - 28, 20, 13, '800', MONO)
    ctx.font = `800 ${tv}px ${MONO}`
    ctx.fillText(c.valor, cx + 14, cy + 54)

    ctx.fillStyle = PALETA.tinta3
    const ts = encoge(ctx, c.sub, cardW - 28, 11, 9, '500', SANS)
    ctx.font = `500 ${ts}px ${SANS}`
    ctx.fillText(c.sub, cx + 14, cy + 74)
  })

  // ── Separador y pie de privacidad ──
  raya(ctx, pad, 422, W - pad, PALETA.linea)

  ctx.textAlign = 'left'
  ctx.fillStyle = PALETA.tinta3
  ctx.font = `600 11px ${SANS}`
  ctx.fillText('Resumen para socio · Sin datos de clientes', pad, 452)

  ctx.textAlign = 'right'
  ctx.fillStyle = PALETA.oro
  ctx.font = `800 12px ${SANS}`
  ctx.fillText('Control Finanzas', W - pad, 452)
  ctx.textAlign = 'left'

  return canvas
}

export async function generarPngEstadoCuentaSocio(opts) {
  const canvas = dibujarEstadoCuentaSocio(opts)
  const blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
  const slug = String(opts?.nombre || 'socio').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'socio'
  return { blob, nombreArchivo: `estado-cuenta-${slug}-control-finanzas.png` }
}
