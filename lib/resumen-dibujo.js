// lib/resumen-dibujo.js — Tarjeta ejecutiva PNG «Obsidiana & Oro» para el
// resumen del día y de la semana.
//
// Se dibuja 100% en Canvas con la marca oficial de Control Finanzas (`marcaCF`
// de `lib/recibo-dibujo.js`) y CERO emojis. No incluye ningún nombre de cliente
// ni cédula: está pensada para enviarla por WhatsApp a un socio, a la pareja o
// guardarla como registro diario del negocio.

import { marcaCF, guilloche, encoge, raya } from '@/lib/recibo-dibujo'
import { armarResumenSemana, nombreDelDia } from '@/lib/resumen-del-dia'

const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
const MONO = '"Space Grotesk", ui-monospace, SFMono-Regular, Menlo, monospace'

const PALETA = {
  fondo: '#141519',
  panel: '#1C1E26',
  oro: '#F5C518',
  oroOscuro: '#D9A50E',
  verde: '#2FBE6A',
  rojo: '#F87171',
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

/**
 * Dibuja la tarjeta ejecutiva del resumen (diario o semanal) en un canvas 2x
 * retina (840×960 px físicos, 420×480 lógicos).
 */
export function dibujarTarjetaResumen({ r, modo = 'dia', fecha = '', negocio = '', formatear }) {
  const W = 420
  const H = 486
  const DPR = 2
  const canvas = document.createElement('canvas')
  canvas.width = W * DPR
  canvas.height = H * DPR
  const ctx = canvas.getContext('2d')
  ctx.scale(DPR, DPR)

  const fmt = typeof formatear === 'function' ? formatear : (n) => `$${Math.round(n || 0).toLocaleString('es-CO')}`
  const esSemana = modo === 'semana'
  const sem = esSemana ? armarResumenSemana(r) : null

  // Fondo Obsidiana con borde dorado sutil y ondas guilloché en la zona alta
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

  // ── Encabezado: logo oficial CF + título + chip estado ──
  marcaCF(ctx, pad, 24, 30)

  ctx.textAlign = 'left'
  ctx.fillStyle = PALETA.oro
  ctx.font = `800 10px ${SANS}`
  ctx.fillText(esSemana ? 'RESUMEN SEMANAL · 7 DÍAS' : 'CIERRE DEL DÍA', pad + 40, 36)

  const subFechaRaw = esSemana
    ? sem.rangoTexto
    : (fecha ? `${fecha.charAt(0).toUpperCase()}${fecha.slice(1)}` : 'Hoy')
  const subFecha = negocio ? `${subFechaRaw} · ${negocio}` : subFechaRaw
  ctx.fillStyle = PALETA.tinta2
  const tamSub = encoge(ctx, subFecha, 215, 11.5, 9.5, '600', SANS)
  ctx.font = `600 ${tamSub}px ${SANS}`
  ctx.fillText(subFecha, pad + 40, 51)

  // Chip derecho (avance del día o días activos de la semana)
  const chipTexto = esSemana
    ? `${sem.diasConCobro}/${sem.totalDias || 7} días`
    : (r?.avance != null ? `${r.avance}% meta` : `${r?.cobros ?? 0} cobros`)
  const chipVerde = esSemana ? sem.diasConCobro >= 5 : (r?.avance != null ? r.avance >= 70 : (r?.cobrado ?? 0) > 0)
  ctx.font = `700 11px ${SANS}`
  const chipW = Math.max(76, ctx.measureText(chipTexto).width + 20)
  const chipX = W - pad - chipW
  rectRedondeado(ctx, chipX, 26, chipW, 24, 12)
  ctx.fillStyle = chipVerde ? 'rgba(47,190,106,0.18)' : 'rgba(245,197,24,0.16)'
  ctx.fill()
  ctx.strokeStyle = chipVerde ? 'rgba(47,190,106,0.40)' : PALETA.bordeOro
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.fillStyle = chipVerde ? PALETA.verde : PALETA.oro
  ctx.fillText(chipTexto, chipX + chipW / 2, 42)
  ctx.textAlign = 'left'

  // ── Cifra hero ──
  const labelHero = esSemana ? 'Total cobrado en 7 días' : 'Cobrado hoy'
  const valorHero = fmt(esSemana ? sem.totalCobrado : (r?.cobrado ?? 0))

  ctx.fillStyle = PALETA.tinta3
  ctx.font = `600 12px ${SANS}`
  ctx.fillText(labelHero, pad, 94)

  ctx.fillStyle = PALETA.oro
  const tamHero = encoge(ctx, valorHero, W - pad * 2, 42, 26, '800', MONO)
  ctx.font = `800 ${tamHero}px ${MONO}`
  ctx.fillText(valorHero, pad, 138)

  // Subtítulo comparativo
  let subHero = ''
  if (esSemana) {
    const pCobros = sem.totalCobros != null ? `${sem.totalCobros} ${sem.totalCobros === 1 ? 'cobro' : 'cobros'} · ` : ''
    subHero = `${pCobros}Promedio ${fmt(sem.promedioDiario)} / día`
  } else {
    const cTxt = `${r?.cobros ?? 0} ${r?.cobros === 1 ? 'cobro' : 'cobros'}`
    if (r?.vsAyer != null) {
      subHero = `${cTxt} · ${r.vsAyer >= 0 ? '+' : '−'}${Math.abs(r.vsAyer)}% frente a ayer`
    } else {
      subHero = cTxt
    }
  }
  ctx.fillStyle = PALETA.tinta2
  const tamSubHero = encoge(ctx, subHero, W - pad * 2, 13, 10.5, '600', SANS)
  ctx.font = `600 ${tamSubHero}px ${SANS}`
  ctx.fillText(subHero, pad, 162)

  // ── Bloque visual central (barra progreso en Día · 7 barras en Semana) ──
  const boxY = 184
  const boxH = 108
  rectRedondeado(ctx, pad, boxY, W - pad * 2, boxH, 16)
  ctx.fillStyle = PALETA.panel
  ctx.fill()
  ctx.strokeStyle = PALETA.linea
  ctx.lineWidth = 1
  ctx.stroke()

  if (!esSemana) {
    const pct = r?.avance ?? 0
    const innerX = pad + 16
    const innerW = W - pad * 2 - 32

    ctx.fillStyle = PALETA.tinta3
    ctx.font = `700 10px ${SANS}`
    ctx.fillText('AVANCE DE LA JORNADA', innerX, boxY + 24)

    ctx.textAlign = 'right'
    ctx.fillStyle = PALETA.oro
    ctx.font = `800 13px ${MONO}`
    ctx.fillText(r?.tocaba > 0 ? `${pct}%` : 'Sin meta', innerX + innerW, boxY + 24)
    ctx.textAlign = 'left'

    // Pista y barra
    rectRedondeado(ctx, innerX, boxY + 38, innerW, 12, 6)
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fill()
    if (pct > 0) {
      const bw = Math.max(12, Math.round((Math.min(100, pct) / 100) * innerW))
      const barGrad = ctx.createLinearGradient(innerX, 0, innerX + bw, 0)
      barGrad.addColorStop(0, PALETA.oro)
      barGrad.addColorStop(1, pct >= 90 ? PALETA.verde : PALETA.oroOscuro)
      rectRedondeado(ctx, innerX, boxY + 38, bw, 12, 6)
      ctx.fillStyle = barGrad
      ctx.fill()
    }

    // Pie de la barra
    ctx.fillStyle = PALETA.tinta2
    ctx.font = `600 12px ${SANS}`
    const izqPie = r?.tocaba > 0 ? `Tocaba hoy: ${fmt(r.tocaba)}` : 'Día sin cuotas programadas'
    ctx.fillText(izqPie, innerX, boxY + 76)

    ctx.textAlign = 'right'
    ctx.fillStyle = (r?.clientesSinCobrar ?? 0) > 0 ? PALETA.oro : PALETA.verde
    ctx.font = `700 12px ${SANS}`
    const derPie = r?.tocaba > 0
      ? ((r?.clientesSinCobrar ?? 0) > 0 ? `Faltaron ${r.clientesSinCobrar}` : 'Todo al día')
      : ''
    if (derPie) ctx.fillText(derPie, innerX + innerW, boxY + 76)
    ctx.textAlign = 'left'

    // Línea extra de medios (efectivo / transferencia) si existe
    if (r?.medios && (r.medios.efectivo > 0 || r.medios.transferencia > 0)) {
      ctx.fillStyle = PALETA.tinta3
      ctx.font = `500 11px ${SANS}`
      ctx.fillText(`Efectivo ${fmt(r.medios.efectivo)}  ·  Transferencia ${fmt(r.medios.transferencia)}`, innerX, boxY + 95)
    }
  } else {
    const dias = Array.isArray(r?.dias) ? r.dias.slice(-7) : []
    const innerX = pad + 16
    const innerW = W - pad * 2 - 32
    const maxMonto = Math.max(...dias.map((d) => Number(d?.monto) || 0), 1)
    const count = Math.max(dias.length, 1)
    const gap = 8
    const barW = (innerW - gap * (count - 1)) / count
    const baseY = boxY + 82

    ctx.fillStyle = PALETA.tinta3
    ctx.font = `700 10px ${SANS}`
    ctx.fillText('RITMO DIARIO (7 DÍAS)', innerX, boxY + 20)

    dias.forEach((d, idx) => {
      const m = Math.round(Number(d?.monto) || 0)
      const h = m <= 0 ? 5 : Math.max(10, Math.round((m / maxMonto) * 48))
      const bx = innerX + idx * (barW + gap)
      const esMax = m > 0 && m === maxMonto
      rectRedondeado(ctx, bx, baseY - h, barW, h, 4)
      ctx.fillStyle = esMax ? PALETA.oro : (m === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.34)')
      ctx.fill()

      const info = d?.fecha ? nombreDelDia(d.fecha) : null
      const lbl = info ? info.corto : `D${idx + 1}`
      ctx.textAlign = 'center'
      ctx.fillStyle = esMax ? PALETA.oro : PALETA.tinta3
      ctx.font = `700 10px ${SANS}`
      ctx.fillText(lbl, bx + barW / 2, boxY + 98)
    })
    ctx.textAlign = 'left'
  }

  // ── 3 KPIs ejecutivos (Ganancia neta = interés − gastos, NUNCA recaudado − gastos) ──
  const kpiY = 312
  const kpiH = 82
  const kpiGap = 10
  const kpiW = (W - pad * 2 - kpiGap * 2) / 3

  const kpis = !esSemana
    ? [
        {
          label: 'GANANCIA HOY',
          valor: r?.gananciaNetaHoy != null ? fmt(r.gananciaNetaHoy) : '—',
          sub: r?.gastos > 0 ? 'interés − gastos' : 'en intereses',
          color: (r?.gananciaNetaHoy ?? 0) >= 0 ? PALETA.verde : PALETA.rojo,
        },
        {
          label: 'PRESTADO HOY',
          valor: fmt(r?.prestado ?? 0),
          sub: `${r?.prestamos ?? 0} ${r?.prestamos === 1 ? 'nuevo' : 'nuevos'}`,
          color: PALETA.tinta,
        },
        {
          label: 'EN CAJA',
          valor: r?.enCaja != null ? fmt(r.enCaja) : '—',
          sub: 'disponible',
          color: PALETA.oro,
        },
      ]
    : [
        {
          label: 'MEJOR DÍA',
          valor: sem.mejorDia ? fmt(sem.mejorDia.monto) : '—',
          sub: sem.mejorDia ? sem.mejorDia.etiqueta : 'sin cobros',
          color: PALETA.oro,
        },
        {
          label: 'GANANCIA MES',
          valor: r?.mes?.ganancia != null ? fmt(r.mes.ganancia) : '—',
          sub: 'interés − gastos',
          color: (r?.mes?.ganancia ?? 0) >= 0 ? PALETA.verde : PALETA.rojo,
        },
        {
          label: 'EN CAJA',
          valor: r?.enCaja != null ? fmt(r.enCaja) : '—',
          sub: 'disponible',
          color: PALETA.tinta,
        },
      ]

  kpis.forEach((k, idx) => {
    const kx = pad + idx * (kpiW + kpiGap)
    rectRedondeado(ctx, kx, kpiY, kpiW, kpiH, 14)
    ctx.fillStyle = PALETA.panel
    ctx.fill()
    ctx.strokeStyle = PALETA.linea
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.textAlign = 'left'
    ctx.fillStyle = PALETA.tinta3
    ctx.font = `700 9px ${SANS}`
    ctx.fillText(k.label, kx + 10, kpiY + 21)

    ctx.fillStyle = k.color
    const tv = encoge(ctx, k.valor, kpiW - 20, 16, 11, '800', MONO)
    ctx.font = `800 ${tv}px ${MONO}`
    ctx.fillText(k.valor, kx + 10, kpiY + 48)

    ctx.fillStyle = PALETA.tinta3
    const ts = encoge(ctx, k.sub, kpiW - 20, 10, 8.5, '500', SANS)
    ctx.font = `500 ${ts}px ${SANS}`
    ctx.fillText(k.sub, kx + 10, kpiY + 68)
  })

  // ── Separador y pie de marca + privacidad ──
  raya(ctx, pad, 422, W - pad, PALETA.linea)

  ctx.textAlign = 'left'
  ctx.fillStyle = PALETA.tinta3
  ctx.font = `600 11px ${SANS}`
  ctx.fillText('Resumen ejecutivo · Sin datos de clientes', pad, 452)

  ctx.textAlign = 'right'
  ctx.fillStyle = PALETA.oro
  ctx.font = `800 12px ${SANS}`
  ctx.fillText('Control Finanzas', W - pad, 452)
  ctx.textAlign = 'left'

  return canvas
}

export async function generarPngResumen(opts) {
  const canvas = dibujarTarjetaResumen(opts)
  const blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
  const sufijo = opts?.modo === 'semana' ? 'semanal' : 'del-dia'
  return { blob, nombreArchivo: `resumen-${sufijo}-control-finanzas.png` }
}
