'use client'
// components/cf/Procesando.jsx — LA PANTALLA DE «ESTOY EN ESO» (EDICIÓN 3D ESTUDIO).
//
// El dueño, 20 sep 2026: «cuando se hace un pago el sistema a veces se cuelga,
// no muestra ninguna pantalla… y de repente se abre, boom, la del pago
// registrado. Queda uno como que ¿qué está pasando aquí? No se sabe si se hizo».
//
// Rediseñada y aprobada en V5 (1 ene 2027) con escenas 3D multicapa reales,
// superficie adaptativa al tema del usuario (`var(--cf-surface)` en vez del
// bloque negro forzado), ascenso vertical continuo con amortiguamiento crítico
// C∞ (`ζ = 1.0`), sombra 3D de contorno sin manchas en el piso y estela
// aerodinámica dorada nítida debajo.
//
// ── LO QUE NO HACE ──────────────────────────────────────────────────────────
//   · No alarga una espera larga. Se queda lo que tarda en CONTARSE (~1,9 s) y,
//     si el servidor tarda más, se va en cuanto contesta.
//   · No dice «¡Listo!» ni pone checks en cada renglón: el comprobante que
//     viene detrás ya celebra el cierre.
//   · No decide nada de plata. Solo pinta.

import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { GUIONES, PASO_MS, crearConPantalla } from '@/lib/procesando'
import { menosMovimiento, sonidoPaso } from '@/lib/celebrar'

export { GUIONES, MINIMO_MS, PASO_MS, minimoDe } from '@/lib/procesando'

const CAPAS_PRECARGA = [
  '/procesando-3d/wallet-back.webp',
  '/procesando-3d/wallet-front.webp',
  '/procesando-3d/wallet-ao.webp',
  '/procesando-3d/bill-1.webp',
  '/procesando-3d/bill-2.webp',
  '/procesando-3d/bill-3.webp',
  '/procesando-3d/phone.webp',
  '/procesando-3d/pill.webp',
  '/procesando-3d/card.webp',
  '/procesando-3d/orb.webp',
  '/procesando-3d/coin.webp',
  '/procesando-3d/shield.webp',
]

let precargadas = false
function precargarCapas3D() {
  if (precargadas || typeof window === 'undefined') return
  precargadas = true
  for (const ruta of CAPAS_PRECARGA) {
    const img = new window.Image()
    img.decoding = 'async'
    img.src = ruta
  }
}
if (typeof window !== 'undefined') {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(precargarCapas3D)
  else setTimeout(precargarCapas3D, 600)
}

/* ── FÍSICA CONTINUA C∞ (AMORTIGUAMIENTO CRÍTICO ζ = 1.0, CERO REBOTE) ───── */
function resorteCritico(tSeg, respuesta = 0.55) {
  if (tSeg <= 0) return 0
  const w = (2 * Math.PI) / respuesta
  return 1 - Math.exp(-w * tSeg) * (1 + w * tSeg)
}
const acotar01 = (v) => Math.max(0, Math.min(1, v))

const CAPSULAS_ESTELA = [
  { xOff: -42, len: 34, vel: 155, fase: 0.05, grosor: 2.2 },
  { xOff: -16, len: 52, vel: 185, fase: 0.38, grosor: 2.6 },
  { xOff:  14, len: 48, vel: 172, fase: 0.68, grosor: 2.6 },
  { xOff:  40, len: 32, vel: 148, fase: 0.22, grosor: 2.2 },
]
const DESTELLOS_ESTELA = [
  { xOff: -54, vel: 110, fase: 0.12, r: 3.4, estrella: true  },
  { xOff: -28, vel: 132, fase: 0.54, r: 2.5, estrella: false },
  { xOff:   0, vel: 145, fase: 0.83, r: 3.8, estrella: true  },
  { xOff:  27, vel: 126, fase: 0.31, r: 2.6, estrella: false },
  { xOff:  52, vel: 114, fase: 0.67, r: 3.2, estrella: true  },
]

function dibujarEstrellaCuatroPuntas(ctx, x, y, r) {
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.quadraticCurveTo(x, y, x, y + r)
  ctx.quadraticCurveTo(x, y, x - r, y)
  ctx.quadraticCurveTo(x, y, x, y - r)
  ctx.closePath()
  ctx.fill()
}

/* ── LAS CUATRO ESCENAS 3D MULTICAPA ─────────────────────────────────────── */
function EscenaFajo({ principal, secundario, extra, b1, b2, b3, brillo }) {
  const mascara = "url('/procesando-3d/wallet-front.webp')"
  return (
    <>
      <img className="cf-proc-3d" src="/procesando-3d/wallet-back.webp" alt="" style={{ zIndex: 1 }} />
      <img ref={b1} className="cf-proc-billete" src="/procesando-3d/bill-1.webp" alt="" style={{ zIndex: 2, left: '17.14%', top: '7.86%' }} />
      <img ref={b2} className="cf-proc-billete" src="/procesando-3d/bill-2.webp" alt="" style={{ zIndex: 2, left: '19.64%', top: '9.82%' }} />
      <img ref={b3} className="cf-proc-billete" src="/procesando-3d/bill-3.webp" alt="" style={{ zIndex: 2, left: '21.79%', top: '11.79%' }} />
      <img className="cf-proc-3d" src="/procesando-3d/wallet-ao.webp" alt="" style={{ zIndex: 3 }} />
      <img className="cf-proc-3d" src="/procesando-3d/wallet-front.webp" alt="" style={{ zIndex: 4 }} />
      <div className="cf-proc-brillo-mascara" style={{ zIndex: 5, WebkitMaskImage: mascara, maskImage: mascara }}>
        <div ref={brillo} className="cf-proc-brillo" />
      </div>
    </>
  )
}

function EscenaTelefono({ principal, secundario, extra, b1, b2, b3, brillo }) {
  const mascara = "url('/procesando-3d/phone.webp')"
  return (
    <>
      <img ref={principal} className="cf-proc-3d" src="/procesando-3d/phone.webp" alt="" style={{ zIndex: 1 }} />
      <img ref={extra} className="cf-proc-3d" src="/procesando-3d/coin.webp" alt="" style={{ zIndex: 2, width: '23%', height: '23%', inset: 'auto', right: '10%', top: '14%' }} />
      <img
        ref={secundario}
        className="cf-proc-3d"
        src="/procesando-3d/pill.webp"
        alt=""
        style={{ zIndex: 3, width: '84%', height: '38%', inset: 'auto', left: '11%', top: '31%', filter: 'drop-shadow(0 12px 18px rgba(20,19,18,.18))' }}
      />
      <div className="cf-proc-brillo-mascara" style={{ zIndex: 4, WebkitMaskImage: mascara, maskImage: mascara }}>
        <div ref={brillo} className="cf-proc-brillo" />
      </div>
    </>
  )
}

function EscenaCartulina({ principal, secundario, extra, b1, b2, b3, brillo }) {
  const mascara = "url('/procesando-3d/card.webp')"
  return (
    <>
      <img ref={principal} className="cf-proc-3d" src="/procesando-3d/card.webp" alt="" style={{ zIndex: 1 }} />
      <img
        ref={secundario}
        className="cf-proc-3d"
        src="/procesando-3d/orb.webp"
        alt=""
        style={{ zIndex: 3, width: '25%', height: '25%', inset: 'auto', right: '4%', top: '13%', filter: 'drop-shadow(0 10px 16px rgba(22,163,74,.26))' }}
      />
      <div className="cf-proc-brillo-mascara" style={{ zIndex: 2, WebkitMaskImage: mascara, maskImage: mascara }}>
        <div ref={brillo} className="cf-proc-brillo" />
      </div>
    </>
  )
}

function EscenaMoneda({ principal, secundario, extra, b1, b2, b3, brillo }) {
  const mascara = "url('/procesando-3d/coin.webp')"
  return (
    <>
      <img ref={principal} className="cf-proc-3d" src="/procesando-3d/coin.webp" alt="" style={{ zIndex: 1, width: '84%', height: '84%', inset: 'auto', left: '5%', top: '8%' }} />
      <img
        ref={secundario}
        className="cf-proc-3d"
        src="/procesando-3d/shield.webp"
        alt=""
        style={{ zIndex: 3, width: '42%', height: '42%', inset: 'auto', right: '4%', bottom: '8%', filter: 'drop-shadow(0 12px 18px rgba(22,163,74,.26))' }}
      />
      <div className="cf-proc-brillo-mascara" style={{ zIndex: 2, width: '84%', height: '84%', left: '5%', top: '8%', WebkitMaskImage: mascara, maskImage: mascara }}>
        <div ref={brillo} className="cf-proc-brillo" />
      </div>
    </>
  )
}

const ESCENAS_3D = { fajo: EscenaFajo, cartulina: EscenaCartulina, moneda: EscenaMoneda, telefono: EscenaTelefono }

const CSS = `
@keyframes cf-proc-entra { from { opacity: 0 } to { opacity: 1 } }
@keyframes cf-proc-barrido {
  0% { transform: translateX(-140%) skewX(-24deg); opacity: 0 }
  28% { opacity: .55 }
  72% { opacity: .55 }
  100% { transform: translateX(185%) skewX(-24deg); opacity: 0 }
}
@keyframes cf-proc-paso {
  from { opacity: 0; transform: translate3d(0, 14px, 0); filter: blur(3px) }
  to { opacity: var(--op, 1); transform: none; filter: blur(0) }
}
@keyframes cf-proc-luz-barra {
  0% { transform: translateX(-120%) }
  100% { transform: translateX(300%) }
}
.cf-proc { animation: cf-proc-entra .16s ease-out both; }
.cf-proc[data-saliendo="1"] { opacity: 0; transition: opacity .18s ease-in; }
.cf-proc-portador {
  position: relative; width: 268px; height: 268px;
  transform-style: preserve-3d; will-change: transform, opacity;
  filter: drop-shadow(0 12px 18px rgba(24, 18, 12, .13)) drop-shadow(0 28px 40px rgba(24, 18, 12, .08));
}
html[data-theme="dark"] .cf-proc-portador {
  filter: drop-shadow(0 16px 24px rgba(0, 0, 0, .55)) drop-shadow(0 32px 48px rgba(0, 0, 0, .35));
}
.cf-proc-3d {
  position: absolute; inset: 0; width: 100%; height: 100%;
  object-fit: contain; pointer-events: none; user-select: none;
  will-change: transform, opacity;
}
.cf-proc-billete {
  position: absolute; width: 55%; height: 55%;
  object-fit: contain; pointer-events: none; user-select: none;
  filter: drop-shadow(-2px 5px 7px rgba(15, 10, 8, .28));
  will-change: transform, opacity;
}
.cf-proc-brillo-mascara {
  position: absolute; inset: 0; pointer-events: none; overflow: hidden;
  -webkit-mask-size: contain; mask-size: contain;
  -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
  -webkit-mask-position: center; mask-position: center;
}
.cf-proc-brillo {
  position: absolute; top: -15%; bottom: -15%; width: 40%; left: 0;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, .65), transparent);
  opacity: 0;
}
.cf-proc-brillo.activo { animation: cf-proc-barrido 1.05s cubic-bezier(.22, 1, .36, 1) forwards; }
.cf-proc-pasos {
  position: relative; z-index: 4; flex: none;
  display: flex; flex-direction: column; gap: 6px;
  width: 100%; max-width: 520px; margin: 0 auto;
  transition: opacity .18s ease, transform .18s ease;
}
.cf-proc[data-saliendo="1"] .cf-proc-pasos { opacity: 0; transform: translateY(-8px); }
.cf-proc-paso {
  animation: cf-proc-paso .46s cubic-bezier(.22, 1, .36, 1) both;
}
.cf-proc-barra {
  height: 100%; border-radius: 999px; position: relative; overflow: hidden;
  background: linear-gradient(90deg, var(--cf-gold), var(--cf-gold-light));
  transition: width .72s cubic-bezier(.22, 1, .36, 1);
}
.cf-proc-barra::after {
  content: ''; position: absolute; inset: 0; width: 42%;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, .78), transparent);
  animation: cf-proc-luz-barra 1.3s ease-in-out infinite;
}
@media (prefers-reduced-motion: reduce) {
  .cf-proc, .cf-proc-paso, .cf-proc-brillo.activo, .cf-proc-barra::after { animation: none; }
  .cf-proc-barra { transition: none; }
}
`

/**
 * La pantalla. Se monta con la operación y se desmonta con ella: quien la usa
 * no lleva la cuenta de los pasos, solo dice qué operación es.
 *
 * @param guion     clave de GUIONES ('cobro', 'prestamo', 'cliente'…)
 * @param saliendo  true mientras se desvanece (lo pone `useProcesando`)
 */
export function Procesando({ guion = 'guardando', saliendo = false }) {
  const { pasos, ilustracion } = GUIONES[guion] ?? GUIONES.guardando
  const [paso, setPaso] = useState(0)

  const refRaiz = useRef(null)
  const refEscenario = useRef(null)
  const refLienzo = useRef(null)
  const refPortador = useRef(null)
  const refPrincipal = useRef(null)
  const refSecundario = useRef(null)
  const refExtra = useRef(null)
  const refB1 = useRef(null)
  const refB2 = useRef(null)
  const refB3 = useRef(null)
  const refBrillo = useRef(null)
  const refSaliendoDesde = useRef(0)

  useEffect(() => {
    precargarCapas3D()
    sonidoPaso(0)
  }, [])

  useEffect(() => {
    if (saliendo && !refSaliendoDesde.current) {
      refSaliendoDesde.current = performance.now()
    }
  }, [saliendo])

  useEffect(() => {
    if (paso >= pasos.length - 1) return undefined
    const t = setTimeout(() => {
      setPaso((p) => {
        const sig = p + 1
        sonidoPaso(sig)
        return sig
      })
    }, PASO_MS)
    return () => clearTimeout(t)
  }, [paso, pasos.length])

  useEffect(() => {
    const portador = refPortador.current
    const lienzo = refLienzo.current
    const raizEl = refRaiz.current
    if (!portador || !lienzo || !raizEl) return undefined

    if (menosMovimiento()) {
      portador.style.opacity = '1'
      portador.style.transform = 'none'
      return undefined
    }

    const ctx = lienzo.getContext('2d')
    let ancho = 0
    let alto = 0
    let dpr = 1
    const medir = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1)
      ancho = raizEl.clientWidth || window.innerWidth
      alto = raizEl.clientHeight || window.innerHeight
      const pw = Math.round(ancho * dpr)
      const ph = Math.round(alto * dpr)
      if (lienzo.width !== pw || lienzo.height !== ph) {
        lienzo.width = pw
        lienzo.height = ph
      }
    }
    medir()
    window.addEventListener('resize', medir)

    const t0 = performance.now()
    let brilloLanzado = false
    let idCuadro = 0

    const cuadro = (ahora) => {
      const t = (ahora - t0) / 1000
      const oscuro = document.documentElement.getAttribute('data-theme') === 'dark'

      const sMain = resorteCritico(t, 0.72)
      const resta = 1 - sMain
      const exitU = refSaliendoDesde.current ? acotar01((ahora - refSaliendoDesde.current) / 180) : 0
      const exitC2 = exitU * exitU

      // Deriva ascendente suave C∞ acotada para que ni en esperas largas de 3G se salga del centro.
      const deriva = 12 - 28 * (1 - Math.exp(-t * 0.75))
      const y = 165 * resta + deriva - 125 * exitC2
      const escala = 0.90 + 0.10 * sMain + 0.03 * exitC2
      const alfa = acotar01(t / 0.18) * (1 - exitC2)

      portador.style.opacity = alfa.toFixed(3)
      portador.style.transform = `translate3d(0px, ${y.toFixed(2)}px, 0) scale(${escala.toFixed(4)})`

      if (!brilloLanzado && t >= 0.90) {
        brilloLanzado = true
        refBrillo.current?.classList.add('activo')
      }

      if (ilustracion === 'fajo') {
        const demoras = [0.18, 0.42, 0.66]
        const billetes = [refB1.current, refB2.current, refB3.current]
        for (let idx = 0; idx < 3; idx++) {
          const el = billetes[idx]
          if (!el) continue
          const crudo = t - demoras[idx]
          if (crudo <= 0) {
            el.style.opacity = '0'
            continue
          }
          const p = resorteCritico(crudo, 0.62)
          const dy = (1 - p) * -60
          const dx = (1 - p) * -5
          el.style.opacity = acotar01(crudo / 0.16).toFixed(3)
          el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`
        }
      } else if (ilustracion === 'telefono') {
        if (refPrincipal.current) {
          const pr = resorteCritico(t, 0.80)
          refPrincipal.current.style.transform = `rotateY(${((1 - pr) * -18).toFixed(2)}deg)`
        }
        if (refSecundario.current) {
          const crudo = t - 0.28
          const pp = resorteCritico(crudo, 0.58)
          refSecundario.current.style.opacity = acotar01(crudo / 0.16).toFixed(3)
          refSecundario.current.style.transform = `translate3d(0px, ${((1 - pp) * 24).toFixed(2)}px, 0) scale(${(0.88 + 0.12 * pp).toFixed(4)})`
        }
        if (refExtra.current) {
          const crudo = t - 0.48
          const cp = resorteCritico(crudo, 0.62)
          refExtra.current.style.opacity = acotar01(crudo / 0.18).toFixed(3)
          refExtra.current.style.transform = `translate3d(${((1 - cp) * 10).toFixed(2)}px, ${((1 - cp) * 32).toFixed(2)}px, 0) scale(${(0.82 + 0.18 * cp).toFixed(4)})`
        }
      } else if (ilustracion === 'cartulina') {
        if (refPrincipal.current) {
          const cr = resorteCritico(t, 0.78)
          refPrincipal.current.style.transform = `rotateX(${((1 - cr) * 12).toFixed(2)}deg) rotateY(${((1 - cr) * -14).toFixed(2)}deg)`
        }
        if (refSecundario.current) {
          const crudo = t - 0.36
          const op = resorteCritico(crudo, 0.56)
          refSecundario.current.style.opacity = acotar01(crudo / 0.16).toFixed(3)
          refSecundario.current.style.transform = `translate3d(0px, ${((1 - op) * -22).toFixed(2)}px, 0) scale(${(0.84 + 0.16 * op).toFixed(4)})`
        }
      } else {
        if (refPrincipal.current) {
          const mr = resorteCritico(t, 0.82)
          refPrincipal.current.style.transform = `rotateY(${((1 - mr) * -22).toFixed(2)}deg)`
        }
        if (refSecundario.current) {
          const crudo = t - 0.36
          const sp = resorteCritico(crudo, 0.58)
          refSecundario.current.style.opacity = acotar01(crudo / 0.16).toFixed(3)
          refSecundario.current.style.transform = `translate3d(${((1 - sp) * 10).toFixed(2)}px, ${((1 - sp) * 28).toFixed(2)}px, 0) scale(${(0.82 + 0.18 * sp).toFixed(4)})`
        }
      }

      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, ancho, alto)

        if (alfa > 0.02) {
          const escenario = refEscenario.current
          const centroY = escenario ? escenario.offsetTop + escenario.offsetHeight * 0.5 : alto * 0.42
          const cx = ancho * 0.5
          const yTop = centroY + y + 98
          const tramo = 135

          for (const c of CAPSULAS_ESTELA) {
            const prog = (t * (c.vel / tramo) + c.fase) % 1
            const cy0 = yTop + prog * tramo
            const cy1 = cy0 + c.len * (1 - prog * 0.3)
            const op = Math.sin(Math.PI * prog) * (oscuro ? 0.58 : 0.62) * alfa
            if (op > 0.02) {
              const g = ctx.createLinearGradient(cx + c.xOff, cy0, cx + c.xOff, cy1)
              g.addColorStop(0, `rgba(231, 164, 0, ${op.toFixed(3)})`)
              g.addColorStop(1, 'rgba(231, 164, 0, 0)')
              ctx.strokeStyle = g
              ctx.lineWidth = c.grosor
              ctx.lineCap = 'round'
              ctx.beginPath()
              ctx.moveTo(cx + c.xOff, cy0)
              ctx.lineTo(cx + c.xOff, cy1)
              ctx.stroke()
            }
          }

          for (const sp of DESTELLOS_ESTELA) {
            const prog = (t * (sp.vel / tramo) + sp.fase) % 1
            const sy = yTop + 6 + prog * (tramo - 10)
            const op = Math.sin(Math.PI * prog) * (oscuro ? 0.78 : 0.82) * alfa
            if (op > 0.02) {
              ctx.fillStyle = `rgba(231, 164, 0, ${op.toFixed(3)})`
              const rr = sp.r * (0.7 + 0.3 * Math.sin(Math.PI * prog))
              if (sp.estrella) dibujarEstrellaCuatroPuntas(ctx, cx + sp.xOff, sy, rr * 1.45)
              else {
                ctx.beginPath()
                ctx.arc(cx + sp.xOff, sy, rr, 0, Math.PI * 2)
                ctx.fill()
              }
            }
          }
        }
      }

      idCuadro = requestAnimationFrame(cuadro)
    }

    idCuadro = requestAnimationFrame(cuadro)
    return () => {
      cancelAnimationFrame(idCuadro)
      window.removeEventListener('resize', medir)
    }
  }, [ilustracion])

  const EscenaActiva = ESCENAS_3D[ilustracion] ?? EscenaMoneda
  const avance = saliendo ? 100 : Math.round(((paso + 1) / (pasos.length + 1)) * 100)

  return (
    <div
      ref={refRaiz}
      className="cf-proc" data-saliendo={saliendo ? '1' : '0'}
      role="status" aria-live="polite" aria-busy="true"
      style={{
        position: 'fixed', inset: 0, zIndex: 10010,
        background: 'var(--cf-surface)', color: 'var(--cf-ink)',
        display: 'flex', flexDirection: 'column',
        padding: 'max(24px, env(safe-area-inset-top)) 28px max(36px, env(safe-area-inset-bottom))',
        touchAction: 'none', overscrollBehavior: 'contain', overflow: 'hidden',
      }}
    >
      <style>{CSS}</style>
      <canvas
        ref={refLienzo}
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 1 }}
      />

      <div
        ref={refEscenario}
        style={{
          position: 'relative', zIndex: 3, flex: 1, minHeight: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          perspective: 1000,
        }}
      >
        {/* Nace invisible: sin esto el primer cuadro pintaba el ícono entero en
            su sitio final antes de que la animación lo apagara para subirlo. */}
        <div ref={refPortador} className="cf-proc-portador" aria-hidden="true" style={{ opacity: 0 }}>
          <EscenaActiva
            principal={refPrincipal} secundario={refSecundario} extra={refExtra}
            b1={refB1} b2={refB2} b3={refB3} brillo={refBrillo}
          />
        </div>
      </div>

      <div className="cf-proc-pasos">
        {pasos.slice(0, paso + 1).map((texto, i) => {
          const distancia = paso - i
          if (distancia > 2) return null
          const actual = distancia === 0
          const op = actual ? 1 : distancia === 1 ? 0.34 : 0.16
          return (
            <span
              key={texto}
              className="cf-proc-paso cf-fig"
              aria-hidden={distancia > 0}
              style={{
                fontSize: actual ? 28 : 20,
                fontWeight: actual ? 700 : 600,
                lineHeight: 1.1,
                letterSpacing: '-.03em',
                textWrap: 'balance',
                color: 'var(--cf-ink)',
                opacity: op,
                '--op': op,
              }}
            >{texto}{actual ? '…' : ''}</span>
          )
        })}
        <span style={{
          marginTop: 15, height: 4, borderRadius: 999,
          background: 'var(--cf-border)', overflow: 'hidden', display: 'block',
        }}>
          <span className="cf-proc-barra" style={{ display: 'block', width: `${avance}%` }} />
        </span>
      </div>
    </div>
  )
}

/* ── SE MONTA SOLA, SOBRE EL BODY ───────────────────────────────────────────── */
let raiz = null
function pintar(estado) {
  if (typeof document === 'undefined') return
  if (!raiz) {
    const caja = document.createElement('div')
    caja.setAttribute('data-cf-procesando', '')
    document.body.appendChild(caja)
    raiz = createRoot(caja)
  }
  raiz.render(estado ? <Procesando key={estado.id} guion={estado.guion} saliendo={estado.saliendo} /> : null)
}

export const conPantalla = crearConPantalla(pintar)

export function useProcesando() {
  return { procesando: null, conPantalla }
}
