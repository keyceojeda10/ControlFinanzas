// components/ui/BotonCompartirRecibo.jsx
// Comparte el comprobante de pago como IMAGEN (PNG) directo al WhatsApp
// (o cualquier app) via la hoja de compartir nativa — sin descargar archivo.
// Pedido por cliente: "que el comprobante se pueda compartir en imagen
// directamente al WhatsApp y no descargar el archivo".
//
// Se dibuja en canvas (sin dependencias tipo html2canvas) reusando el mismo
// patron probado en QrClienteModal. En escritorio (sin navigator.share de
// archivos) cae a descarga del PNG.
'use client'

import { useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { formatMoney } from '@/lib/i18n'
import { documentoParaMostrar } from '@/lib/documento'
import { referenciaDelCredito } from '@/lib/prestamos/referencia'
import { getDefaultCampos } from '@/components/recibos/CamposReciboEditor'
import { resolverCampo } from '@/components/ui/BotonImprimirRecibo'
// El reparto interés/capital lo MIDE el servidor; aquí solo se comprueba que la
// cifra sea de ESTE pago. Misma disciplina que `saldoAntesDeEstePago`.
import { repartoDeEstePago, tituloDelTipoDePago, notaDelReparto } from '@/lib/recibo-derivados'
import HojaReciboPrevio from '@/components/recibos/HojaReciboPrevio'
// Los iconos de línea y los trazos de seguridad viven aparte: son dibujo puro,
// se prueban sin montar React y los reusa cualquier papel generado como imagen.
import {
  ico, encoge, apilada, raya,
  guilloche, vistoSimple, selloCircular, marcaCF, cartulinaProgreso,
} from '@/lib/recibo-dibujo'

const SHARE_ICON = (
  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" />
  </svg>
)

function fmtFecha(d) {
  if (!d) return 'N/A'
  return new Date(d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })
}
function fmtFechaHora(d) {
  const f = d ? new Date(d) : new Date()
  /* Mes ENTERO y «a las». En corto el ICU nuevo escribe «7 de ago de 2026»,
     con un «de» de mas que chirria, y en un comprobante hay sitio de sobra
     para la fecha completa: es el papel al que se recurre cuando hay una
     discusion sobre si se pago o no. */
  return f.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
    + ' a las ' + f.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
}

// Dibuja el recibo termico en un canvas y lo devuelve.
// Exportada por la misma razón que `generarHTMLRecibo`: la imagen del recibo se
// pide desde los tres caminos y tiene que salir idéntica en todos.
/* ⚠ LAS PIEZAS DE ABAJO SE EXPORTAN, NO SE COPIAN. La imagen de la simulación
 * (`lib/simulacion-imagen.js`) dibuja con las mismas: si se duplicaran, el día
 * que cambie el dorado cambiaría en un papel y no en el otro, y el cliente
 * recibiría dos documentos del mismo negocio con dos estilos. Es la misma razón
 * por la que `dibujarRecibo` ya estaba exportada.
 */
/* ══ LOS COLORES DE LA MARCA, EN HEX ═══════════════════════════════════════
 *
 * ⚠ CANVAS NO RESUELVE `var(--cf-…)`, y NO AVISA. `ctx.strokeStyle =
 * 'var(--cf-border)'` no lanza nada: la propiedad se descarta y se queda el
 * valor anterior, que de fábrica es NEGRO. Este archivo dibujaba el marco del
 * recibo así, y de ahí el borde negro de 2px alrededor de todo: literalmente
 * «un cuadradito feo». El mismo fallo estaba en `FirmaDigital` (5 veces) y en
 * la pantalla de préstamo nuevo.
 *
 * Aquí van en hex, copiados de `app/tokens-2026.css`. Si cambia el dorado en
 * la app, cambia aquí. */
export const TINTA = {
  gold: '#E7A400', goldLight: '#F5C518', goldInk: '#3A2900', goldTint: '#FDF3D6',
  ink: '#15161A', ink2: '#4A4E57', ink3: '#63676F', ink4: '#8E929A',
  green: '#12A150', greenTint: '#E8F6EE',
  card: '#FFFFFF', cardAlt: '#F9F9F6', border: '#E4E4E1', borderSoft: '#EDEDEA',
  surface: '#F1F1EC',   // el hueso del fondo: el PNG no puede salir transparente
}

/* Las familias REALES que está usando la página. `next/font` genera un nombre
   de familia distinto en cada compilación (`__Manrope_abc123`), así que no se
   puede escribir a mano: se lee del DOM. Si algo falla, sans del sistema. */
export function familias() {
  try {
    const raiz = getComputedStyle(document.documentElement)
    const manrope = raiz.getPropertyValue('--font-manrope').trim()
    const grotesk = raiz.getPropertyValue('--font-space-grotesk').trim()
    const sistema = '"Segoe UI", system-ui, -apple-system, sans-serif'
    return {
      texto: manrope ? `${manrope}, ${sistema}` : sistema,
      cifra: grotesk ? `${grotesk}, ${sistema}` : sistema,
    }
  } catch {
    return { texto: 'sans-serif', cifra: 'sans-serif' }
  }
}


/* ══ LAS PIEZAS DEL PAPEL ══════════════════════════════════════════════════ */

/** Un rectángulo redondeado, con salida para navegadores sin `roundRect`. */
export function caja(ctx, x, y, w, h, r) {
  const radio = Math.min(r, h / 2, w / 2)
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, radio)
  else ctx.rect(x, y, w, h)
  return ctx
}


/**
 * Parte un texto en renglones que quepan en `ancho`, sin cortar palabras.
 *
 * ⚠ AQUÍ SE PERDÍA EL NOMBRE DEL NEGOCIO. Antes se encogía la letra en un bucle
 * con suelo de 13px y, pasado ese suelo, lo que sobraba se iba fuera del papel y
 * el recorte del ticket se lo comía. Con un nombre normal no se nota; PRESTA MIL
 * usa de nombre una frase entera —«PRESTA MIL 3223846884 número SUPERVISOR para
 * información sobre su crédito o reclamos»— y en su comprobante se leía hasta
 * «reclam» y se acababa el mundo. Es el dato por el que el cliente sabe a quién
 * le pagó: no puede quedar cortado.
 */
export function renglones(ctx, texto, ancho, maximo = 3) {
  const palabras = String(texto).split(/\s+/).filter(Boolean)
  const lineas = []
  let actual = ''
  for (const pal of palabras) {
    const prueba = actual ? `${actual} ${pal}` : pal
    if (ctx.measureText(prueba).width <= ancho || !actual) { actual = prueba; continue }
    lineas.push(actual)
    actual = pal
    if (lineas.length === maximo) break
  }
  if (lineas.length < maximo && actual) lineas.push(actual)
  return lineas.slice(0, maximo)
}

/**
 * El fondo de garabatos, como el del papel tapiz de WhatsApp.
 *
 * Lo pidió el dueño para que el comprobante se lea como algo hecho, no como una
 * captura. Son trazos del mundo del negocio —billete, moneda, visto, calendario
 * y las barras del logo— repartidos en una rejilla al tresbolillo y girados un
 * poco, para que no se vea la cuadrícula.
 *
 * ⚠ MUY FLOJO A PROPÓSITO. Es papel tapiz, no decoración: en cuanto se ve, le
 * quita sitio a la cifra, que es lo único que este papel tiene que responder.
 */
export function garabatos(ctx, w, h, alfa = 0.055) {
  const PASO = 96
  ctx.save()
  ctx.globalAlpha = alfa
  ctx.strokeStyle = TINTA.ink3
  ctx.fillStyle = TINTA.ink3
  ctx.lineWidth = 1.6
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  let n = 0
  for (let fy = PASO * 0.5; fy < h + PASO; fy += PASO) {
    for (let fx = (n % 2 ? PASO * 0.5 : 0) + PASO * 0.5; fx < w + PASO; fx += PASO) {
      const cual = (n * 7 + Math.round(fx / PASO) * 3) % 5
      ctx.save()
      ctx.translate(fx, fy)
      // Giro fijo por posición: `Math.random()` daría un fondo distinto en cada
      // comprobante del mismo cobro, y el papel tiene que ser reproducible.
      ctx.rotate((((n * 13 + Math.round(fx / PASO) * 29) % 24) - 12) * Math.PI / 180)
      const R = 13
      if (cual === 0) {                       // billete
        ctx.beginPath(); ctx.rect(-R, -R * 0.62, R * 2, R * 1.24); ctx.stroke()
        ctx.beginPath(); ctx.arc(0, 0, R * 0.3, 0, Math.PI * 2); ctx.stroke()
      } else if (cual === 1) {                // moneda con el signo
        ctx.beginPath(); ctx.arc(0, 0, R * 0.85, 0, Math.PI * 2); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(0, -R * 0.5); ctx.lineTo(0, R * 0.5); ctx.stroke()
      } else if (cual === 2) {                // el visto
        ctx.beginPath()
        ctx.moveTo(-R * 0.7, 0); ctx.lineTo(-R * 0.15, R * 0.55); ctx.lineTo(R * 0.75, -R * 0.6)
        ctx.stroke()
      } else if (cual === 3) {                // calendario
        ctx.beginPath(); ctx.rect(-R * 0.8, -R * 0.7, R * 1.6, R * 1.5); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(-R * 0.8, -R * 0.2); ctx.lineTo(R * 0.8, -R * 0.2); ctx.stroke()
      } else {                                // las tres barras de la marca
        const anc = R * 0.32
        ;[R * 0.5, R * 0.85, R * 1.2].forEach((alto, i) => {
          ctx.beginPath()
          ctx.rect(-R * 0.75 + i * (anc * 1.7), R * 0.6 - alto, anc, alto)
          ctx.stroke()
        })
      }
      ctx.restore()
      n++
    }
    n++
  }
  ctx.restore()
}


/** La línea fina que separa bloques. */
export function hairline(ctx, x1, y, x2) {
  ctx.save()
  ctx.strokeStyle = TINTA.borderSoft
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x1, y + 0.5)
  ctx.lineTo(x2, y + 0.5)
  ctx.stroke()
  ctx.restore()
}


/* ══ EL COMPROBANTE · «Obsidiana & Oro» ════════════════════════════════════
 *
 * Evolución aprobada del comprobante PNG para destacar al instante en WhatsApp:
 *
 *   · **Cabezote Obsidiana & Oro (#15161A).** Negocio, franja de estado, monto
 *     héroe, chips de medio/fecha/referencia y sello circular grabado viven
 *     sobre carbón oscuro con ondas guilloché en oro fino — hermanado con la
 *     Tarjeta Digital del Cliente (`/t/`) y la cabecera negra de DESIGN.md.
 *   · **Tres estados visuales reales.** Al día (esmeralda), En mora (carmesí)
 *     y Crédito Saldado / Paz y Salvo (oro + esmeralda cuando saldo <= 0).
 *   · **Hoja blanca flotante.** Superpuesta sobre papel hueso `#F7F7F4` con el
 *     reparto opcional, extracto con iconos y tira de cartulina sellada (nunca
 *     en préstamos `unico` ni si el dueño ocultó el progreso).
 *   · **Pie legal limpio.** Emblema de tres barras + nota explícita de que el
 *     software no presta dinero ni realiza cobros.
 *
 * ── LO QUE ESTE PAPEL HACE, ADEMÁS DE PINTARSE ────────────────────────────
 *
 *   1. El nombre del negocio en hasta tres renglones, sin recortar.
 *   2. El nombre y el documento del cliente bajan de renglón, nunca se cortan.
 *   3. Los campos los elige el prestamista, incluidos los de texto libre.
 *   4. «Progreso» se saca de la lista y se pinta como cartulina de sellos.
 *   5. La referencia son los últimos 8 del id del pago.
 *   6. La línea legal: el software no es el acreedor.
 *   7. Alto mínimo 16:9, medido en seco para no cortar nunca ni dejar huecos.
 */

const ROJO = '#C23B40'
const ROJO_BANDA = '#E5484D'
const AZUL = '#1D4E89'
const OBSIDIANA_TOP = '#1B1D24'
const OBSIDIANA_BOT = '#111216'
const PAPEL_HUESO = '#F7F7F4'

/** El icono de cada renglón es el de ESE dato, no un adorno. */
const ICONO_DE_CAMPO = {
  totalPagado: 'hucha', saldoAntes: 'reloj', saldoPendiente: 'bolsa',
  totalAPagar: 'billete', cuota: 'calendario', montoPrestado: 'billete',
  frecuencia: 'calendario', fechaVencimiento: 'calendario',
  numeroCuota: 'recibo', cuotasRestantes: 'recibo',
  diasMora: 'reloj', moraDiaria: 'reloj', totalMora: 'reloj',
  excedente: 'moneda', excedenteAplicado: 'grafico',
  clienteCedula: 'recibo', clienteTelefono: 'telefono',
  ruta: 'pin', cobrador: 'persona',
}

function medioDeEstePago(pago) {
  if (!pago || ['recargo', 'descuento'].includes(pago.tipo)) return null
  if (pago.metodoPagoRef?.nombre) return String(pago.metodoPagoRef.nombre)
  if (pago.plataforma) return String(pago.plataforma)
  if (pago.metodoPago === 'transferencia') return 'Transferencia'
  if (pago.metodoPago === 'efectivo') return 'Efectivo'
  return null
}

function inicialSegura(texto) {
  const limpio = String(texto || '').trim().replace(/^[^\p{L}\p{N}]+/u, '')
  return (limpio[0] || 'C').toLocaleUpperCase('es')
}

/**
 * Un renglón de la tabla, con su icono.
 *
 * ⚠ SI EL VALOR NO CABE, BAJA DE RENGLÓN. No se encoge ni se recorta: en esta
 * tabla van el nombre, el documento, el teléfono y la dirección, que son lo que
 * identifica a la persona, y cortados no sirven para nada. Devuelve la `y` en
 * que acaba, que puede ser dos o tres renglones más abajo.
 */
function filaExtracto(ctx, L, R, y, d, SANS, MONO, colorIcono) {
  const [rotulo, valor, icono, clase] = d
  const esTexto = clase === 'txt'
  const sangria = 28
  if (icono) ico(ctx, icono, L + 9, y - 5, 18, colorIcono, 1.55)

  ctx.textAlign = 'left'
  ctx.fillStyle = TINTA.ink3
  ctx.font = `500 13.5px ${SANS}`
  const anchoRotulo = ctx.measureText(String(rotulo)).width
  ctx.fillText(String(rotulo), L + sangria, y)

  ctx.font = `${esTexto ? '700' : '600'} 14.5px ${esTexto ? SANS : MONO}`
  const hueco = (R - L) - sangria - anchoRotulo - 16
  if (ctx.measureText(String(valor)).width <= hueco) {
    ctx.textAlign = 'right'
    ctx.fillStyle = TINTA.ink
    ctx.fillText(String(valor), R, y)
    ctx.textAlign = 'left'
    return y
  }
  // No cabe al lado: va debajo, a la izquierda, partido en renglones enteros.
  ctx.fillStyle = TINTA.ink
  for (const linea of renglones(ctx, valor, (R - L) - sangria, 3)) {
    y += 19
    ctx.fillText(linea, L + sangria, y)
  }
  return y
}

/** Pinta una fila de chips redondeados sobre el bloque obsidiana; salta de línea si no caben. */
function pintarChips(ctx, L, R, yInicial, items, SANS, dibujar = true) {
  let x = L
  let y = yInicial
  const alto = 26
  const gap = 8
  for (const item of items) {
    ctx.font = `700 11px ${SANS}`
    const ancho = Math.min(R - L, ctx.measureText(item.texto).width + 20)
    if (x > L && x + ancho > R) {
      x = L
      y += alto + 7
    }
    if (dibujar) {
      caja(ctx, x, y, ancho, alto, 999)
      ctx.fillStyle = item.destacado ? 'rgba(245,197,24,.16)' : 'rgba(255,255,255,.08)'
      ctx.fill()
      ctx.strokeStyle = item.destacado ? 'rgba(245,197,24,.45)' : 'rgba(255,255,255,.13)'
      ctx.lineWidth = 1
      ctx.stroke()

      ctx.textAlign = 'left'
      ctx.fillStyle = item.destacado ? '#F5C518' : '#D5D8E0'
      ctx.fillText(item.texto, x + 10, y + 17)
    }
    x += ancho + gap
  }
  return y + alto
}

export function dibujarRecibo(cliente, prestamo, pago, orgNombre, camposRecibo) {
  /* ⚠ 540 DE ANCHO, NO 620, Y VERTICAL. A escala 2 salen 1080 px de ancho, que
     es la medida de una foto de móvil. */
  const W = 540
  const L = 40
  const R = W - 40
  const CL = 44
  const CR = W - 44
  const { texto: SANS, cifra: MONO } = familias()

  const campos = (Array.isArray(camposRecibo) && camposRecibo.length > 0)
    ? camposRecibo
    : getDefaultCampos()
  const documento = documentoParaMostrar(cliente?.cedula)
  const tieneCedula = !!documento

  const filas = campos
    .map((c) => {
      const v = c.tipo === 'texto' ? c.valor : resolverCampo(c.campo, cliente, prestamo, pago)
      const icono = c.tipo === 'texto' ? 'recibo' : (ICONO_DE_CAMPO[c.campo] || 'recibo')
      const clase = /^[$\d]/.test(String(v ?? '').trim()) ? 'num' : 'txt'
      return [c.nombre, v, icono, clase]
    })
    .filter(([, v]) => v != null && String(v).trim() !== '' && String(v) !== '-' && String(v) !== '—')

  // El progreso se saca de las filas para pintarlo como cartulina de sellos.
  const iProg = filas.findIndex(([r]) => /progreso/i.test(String(r)))
  const progreso = iProg >= 0 ? filas.splice(iProg, 1)[0] : null
  const pct = progreso ? Math.max(0, Math.min(100, parseFloat(String(progreso[1])) || 0)) : null
  const esUnico = prestamo?.frecuencia === 'unico'

  const yaPideCedula = campos.some((c) => c.tipo === 'dato' && c.campo === 'clienteCedula')
  const cabeceraTabla = [['Cliente', cliente?.nombre ?? '—', 'persona', 'txt']]
  if (tieneCedula && !yaPideCedula) {
    cabeceraTabla.push(['Documento', documento, 'recibo', 'txt'])
  }
  /* DE QUÉ CRÉDITO ES ESTE PAGO (6 oct 2026): «si un cliente tiene varios
     créditos y paga uno, no sabe cuál está pagando». Ver lib/prestamos/referencia.js. */
  const credito = referenciaDelCredito(prestamo)
  if (credito) cabeceraTabla.push(['Crédito', credito.replace(/^Crédito (de )?/, ''), 'bolsa', 'txt'])
  const tabla = cabeceraTabla.concat(filas)

  const referencia = pago?.id ? String(pago.id).slice(-8).toUpperCase() : null
  const medio = medioDeEstePago(pago)
  const esAjuste = ['recargo', 'descuento'].includes(pago?.tipo)

  /* ── El estado ─────────────────────────────────────────────────────────
     `diasMora` lo manda el API con la respuesta del pago. ⚠ Cuando NO viene
     —una reimpresión desde la ficha— no se afirma «AL DÍA» sin saberlo. */
  const mora = prestamo?.diasMora == null || !Number.isFinite(Number(prestamo.diasMora))
    ? null
    : Math.max(0, Math.round(Number(prestamo.diasMora)))
  const enMora = mora != null && mora > 0
  const saldoNum = prestamo?.saldoPendiente == null ? null : Number(prestamo.saldoPendiente)
  const saldado = !esAjuste && (
    prestamo?.estado === 'completado' ||
    (saldoNum != null && Number.isFinite(saldoNum) && saldoNum <= 0)
  )

  const acento = saldado ? '#0D7A3C' : (enMora ? ROJO : TINTA.green)
  const glowColor = saldado
    ? 'rgba(245,184,36,.34)'
    : (enMora ? 'rgba(229,72,77,.28)' : 'rgba(231,164,0,.25)')
  const bandaFondo = saldado ? TINTA.gold : (enMora ? ROJO_BANDA : TINTA.green)
  const bandaTinta = saldado ? TINTA.goldInk : '#FFFFFF'
  const textoBanda = saldado
    ? 'CRÉDITO SALDADO · PAZ Y SALVO'
    : (enMora
      ? `PAGO RECIBIDO · ${mora} ${mora === 1 ? 'DÍA' : 'DÍAS'} ATRASO`
      : (mora === 0 ? 'PAGO RECIBIDO · AL DÍA' : 'PAGO RECIBIDO'))

  const selloTexto = saldado
    ? 'PAZ Y SALVO'
    : (pago?.tipo === 'recargo'
      ? 'RECARGO'
      : (pago?.tipo === 'descuento'
        ? 'DESCUENTO'
        : (enMora ? 'ABONADO' : 'PAGADO')))
  const selloSub = saldado ? 'COMPLETADO' : 'VERIFICADO'
  const selloColor = saldado ? '#F5C518' : (enMora ? '#FF8589' : '#5CE094')

  const titulo = tituloDelTipoDePago(pago?.tipo)
  const monto = formatMoney(pago?.montoPagado ?? 0)
  const quiereReparto = campos.some((c) => c.campo === 'repartoDelPago')
  const reparto = quiereReparto ? repartoDeEstePago(prestamo, pago) : null
  const tramos = []
  if (reparto) {
    if (reparto.interes > 0) tramos.push({ rot: 'Interés del período', v: reparto.interes, color: TINTA.green, ico: 'grafico' })
    if (reparto.capital > 0) tramos.push({ rot: 'Abono al capital', v: reparto.capital, color: AZUL, ico: 'hucha' })
  }
  const nota = reparto ? notaDelReparto(pago?.tipo, reparto.interes, reparto.capital) : null

  const chipsHero = []
  if (medio) chipsHero.push({ texto: medio.toUpperCase(), destacado: true })
  chipsHero.push({ texto: fmtFechaHora(pago?.fechaPago), destacado: false })
  if (referencia) chipsHero.push({ texto: `REF ${referencia}`, destacado: false })

  const PIE_H = 78

  const pintar = (ctx, H, aire) => {
    // 1. Medir alturas variables dentro del bloque obsidiana
    ctx.font = `700 18px ${SANS}`
    const lineasOrg = renglones(ctx, orgNombre || 'Mi negocio', W - L * 2 - 64, 3)
    const yOrg = 52
    const ySubOrg = yOrg + (lineasOrg.length - 1) * 22 + 18
    const yBanda = Math.max(106, ySubOrg + 24)
    const ALTO_BANDA = 40

    ctx.font = `500 13px ${SANS}`
    const subCliente = saldado
      ? `Último pago · ${cliente?.nombre ?? '—'}`
      : `${titulo} · ${cliente?.nombre ?? '—'}`
    const lineasCli = renglones(ctx, subCliente, (R - L) - 96, 2)
    const yCli = yBanda + ALTO_BANDA + 34
    const yMonto = yCli + (lineasCli.length - 1) * 18 + 56
    const yChipsInicio = yMonto + 20

    // Pasada rápida para saber dónde acaban los chips
    const yChipsFin = pintarChips(ctx, L, R, yChipsInicio, chipsHero, SANS, false)
    const HERO_H = yChipsFin + 58

    // Si estamos pintando de verdad (no en seco), dibujamos fondos y hero
    if (H != null) {
      // Base papel hueso opaco (nunca transparente)
      ctx.fillStyle = PAPEL_HUESO
      ctx.fillRect(0, 0, W, H)

      // Cabezote Obsidiana
      const bgGrad = ctx.createLinearGradient(0, 0, W, HERO_H)
      bgGrad.addColorStop(0, OBSIDIANA_TOP)
      bgGrad.addColorStop(1, OBSIDIANA_BOT)
      ctx.fillStyle = bgGrad
      ctx.fillRect(0, 0, W, HERO_H)

      // Resplandor radial + ondas guilloché doradas
      const rad = ctx.createRadialGradient(W - 70, 52, 15, W - 70, 52, 290)
      rad.addColorStop(0, glowColor)
      rad.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = rad
      ctx.fillRect(0, 0, W, HERO_H)
      guilloche(ctx, 0, 0, W, HERO_H, saldado ? '#F5C518' : TINTA.gold, saldado ? 0.16 : 0.10)

      // Filete dorado en el borde inferior del hero
      ctx.fillStyle = TINTA.gold
      ctx.fillRect(0, HERO_H - 3, W, 3)

      // Monograma del negocio con borde dorado
      caja(ctx, L, 34, 46, 46, 13)
      ctx.fillStyle = '#24262F'
      ctx.fill()
      ctx.strokeStyle = TINTA.goldLight
      ctx.lineWidth = 1.8
      ctx.stroke()
      ctx.textAlign = 'center'
      ctx.fillStyle = TINTA.goldLight
      ctx.font = `800 20px ${SANS}`
      ctx.fillText(inicialSegura(orgNombre), L + 23, 64)
      ctx.textAlign = 'left'

      // Nombre del negocio (hasta 3 renglones, nunca cortado)
      ctx.fillStyle = '#FFFFFF'
      ctx.font = `700 18px ${SANS}`
      let yy = yOrg
      for (const linea of lineasOrg) {
        ctx.fillText(linea, L + 60, yy)
        yy += 22
      }
      ctx.fillStyle = saldado ? '#F5C518' : '#A3A8B2'
      ctx.font = `700 10.5px ${SANS}`
      ctx.fillText(saldado ? 'PAZ Y SALVO · COMPROBANTE FINAL' : 'COMPROBANTE OFICIAL DE PAGO', L + 60, ySubOrg)

      // Franja de estado (legible incluso en la miniatura de WhatsApp)
      caja(ctx, L, yBanda, R - L, ALTO_BANDA, 12)
      ctx.fillStyle = bandaFondo
      ctx.fill()
      if (enMora && !saldado) {
        ico(ctx, 'reloj', L + 21, yBanda + ALTO_BANDA / 2, 18, bandaTinta, 2)
      } else {
        vistoSimple(ctx, L + 21, yBanda + ALTO_BANDA / 2, 10, bandaTinta, 2.5)
      }
      ctx.fillStyle = bandaTinta
      ctx.font = `800 13px ${SANS}`
      ctx.fillText(textoBanda, L + 39, yBanda + 25)

      // Subtítulo cliente + Monto héroe
      ctx.fillStyle = '#A3A8B2'
      ctx.font = `500 13px ${SANS}`
      let yc = yCli
      for (const linea of lineasCli) {
        ctx.fillText(linea, L, yc)
        yc += 18
      }

      ctx.fillStyle = saldado ? '#F5C518' : '#FFFFFF'
      const tm = encoge(ctx, monto, (R - L) - 102, 56, 26, '800', MONO)
      ctx.font = `800 ${tm}px ${MONO}`
      ctx.fillText(monto, L, yMonto)

      // Sello circular vectorial a la derecha del monto
      selloCircular(ctx, R - 44, yMonto - 22, 41, selloTexto, selloSub, selloColor, SANS, -12)

      // Chips de contexto (Medio · Fecha · Referencia)
      pintarChips(ctx, L, R, yChipsInicio, chipsHero, SANS, true)
    }

    // 2. Tarjeta blanca flotante superpuesta al hero
    const CARD_Y = HERO_H - 32
    if (H != null) {
      const cardH = Math.max(120, H - CARD_Y - PIE_H - 12)
      caja(ctx, 24, CARD_Y, W - 48, cardH, 20)
      ctx.fillStyle = TINTA.card
      ctx.fill()
      ctx.strokeStyle = 'rgba(20,20,28,.08)'
      ctx.lineWidth = 1
      ctx.stroke()
    }

    let y = CARD_Y + 26

    // ── A qué se aplicó ─────────────────────────────────────────────────
    if (tramos.length > 0) {
      y += 6
      ctx.fillStyle = TINTA.ink3
      ctx.font = `800 10px ${SANS}`
      ctx.fillText('A QUÉ SE APLICÓ ESTE PAGO', CL, y)
      y += 12
      apilada(ctx, CL, y, CR - CL, tramos, 9, TINTA.borderSoft)
      y += 28
      for (const t of tramos) {
        ctx.beginPath(); ctx.arc(CL + 5, y - 4, 4.5, 0, Math.PI * 2)
        ctx.fillStyle = t.color; ctx.fill()
        ctx.fillStyle = TINTA.ink2
        ctx.font = `500 13.5px ${SANS}`
        ctx.fillText(t.rot, CL + 17, y)
        ctx.textAlign = 'right'
        ctx.fillStyle = TINTA.ink
        ctx.font = `700 13.5px ${MONO}`
        ctx.fillText(formatMoney(t.v), CR, y)
        ctx.textAlign = 'left'
        y += 24
      }
      if (nota) {
        y += 2
        ctx.fillStyle = TINTA.ink4
        ctx.font = `12px ${SANS}`
        for (const linea of renglones(ctx, nota, CR - CL, 3)) { ctx.fillText(linea, CL, y); y += 16 }
        y -= 8
      }
      y += 8
      raya(ctx, CL, y, CR, TINTA.border)
    }

    // ── La tabla del extracto ───────────────────────────────────────────
    for (let i = 0; i < tabla.length; i++) {
      y += (i === 0 && tramos.length === 0 ? 18 : 34) + aire
      y = filaExtracto(ctx, CL, CR, y, tabla[i], SANS, MONO, acento)
      y += 14
      if (i < tabla.length - 1) raya(ctx, CL, y, CR, TINTA.borderSoft)
    }

    // ── Avance estilo cartulina (oculto en pago único o si el dueño apagó progreso) ─
    if (pct != null && !esUnico) {
      y += 18
      const rotuloProg = saldado
        ? 'CRÉDITO COMPLETADO · PAZ Y SALVO'
        : `${String(progreso[0] || 'AVANCE DEL CRÉDITO').toUpperCase()} · CARTULINA`
      y = cartulinaProgreso(ctx, CL, y, CR - CL, {
        pct, titulo: rotuloProg, acento, saldado, SANS, MONO,
      })
    }

    // ── Pie limpio con logo oficial + aviso legal obligatorio ───────────
    if (H != null) {
      const yBase = H - 58
      marcaCF(ctx, 28, yBase, 30)
      ctx.textAlign = 'left'
      ctx.font = `800 12.5px ${SANS}`
      ctx.fillStyle = TINTA.ink
      const txtControl = 'Control '
      ctx.fillText(txtControl, 66, yBase + 13)
      const wControl = ctx.measureText(txtControl).width
      ctx.fillStyle = '#B07D00'
      ctx.fillText('Finanzas', 66 + wControl, yBase + 13)

      ctx.fillStyle = TINTA.ink3
      const pieLegal = 'Software de gestión: Control Finanzas · no presta dinero ni realiza cobros'
      const tp = encoge(ctx, pieLegal, W - 66 - 24, 10.5, 9, '500', SANS)
      ctx.font = `500 ${tp}px ${SANS}`
      ctx.fillText(pieLegal, 66, yBase + 28)
    }

    return y + 24
  }

  // Pasada en seco: mide altura exacta.
  const seco = document.createElement('canvas').getContext('2d')
  const yFin = pintar(seco, null, 0)

  const MINIMO = Math.round(W * 16 / 9)
  const H = Math.max(MINIMO, Math.ceil(yFin) + PIE_H + 16)

  const sobra = Math.max(0, H - (Math.ceil(yFin) + PIE_H + 16))
  const aire = Math.min(12, sobra / Math.max(1, tabla.length + 1))

  const escala = 2
  const canvas = document.createElement('canvas')
  canvas.width = W * escala
  canvas.height = H * escala
  const ctx = canvas.getContext('2d')
  ctx.scale(escala, escala)

  pintar(ctx, H, aire)

  return canvas
}

export default function BotonCompartirRecibo({ cliente, prestamo, pago, orgNombre = '', camposRecibo, label = 'Compartir recibo' }) {
  const { reciboCliente } = useAuth()
  /* ⚠ EL RECIBO SE VE ANTES DE MANDARSE. Este botón disparaba la hoja del
     teléfono con el PNG ya adjunto, así que el cobrador no veía el papel hasta
     que estaba en el chat del cliente y ya no había vuelta atrás. Ahora abre la
     vista previa y desde ahí se manda o se guarda. Lo pidió el dueño el 14 sep
     2026: «como en Nequi o así». */
  const [previo, setPrevio] = useState(false)

  // El dueño eligió que no se le mande nada al cliente al pagar.
  if (reciboCliente === 'nada') return null

  return (
    <>
      <button
        type="button"
        onClick={() => setPrevio(true)}
        className="flex-1 flex items-center justify-center gap-2 px-3 h-10 rounded-[12px] text-sm font-medium transition-all cursor-pointer bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)] hover:border-[var(--cf-gold)]"
      >
        {SHARE_ICON}
        {label}
      </button>
      {/* Montada SIEMPRE, no dentro de un `&&`: una hoja que nace en el mismo
          cuadro en que se abre pinta su primer fotograma fuera de la pantalla. */}
      <HojaReciboPrevio
        abierta={previo}
        dibujar={dibujarRecibo}
        onCerrar={() => setPrevio(false)}
        cliente={cliente}
        prestamo={prestamo}
        pago={pago}
        orgNombre={orgNombre}
        camposRecibo={camposRecibo}
      />
    </>
  )
}
