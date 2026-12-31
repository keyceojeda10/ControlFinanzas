'use client'
/* ══ EL REGALO DE DICIEMBRE: LUCAS LLEGA ══════════════════════════════════════
 *
 * Carlos, 5 dic 2026, al ver la primera versión: «me pareció muy soso… la gente
 * nunca ha visto a Lucas… no sabe cómo se utiliza, qué cosas le puede preguntar…
 * una animación en el botón de Lucas, como va a aparecer por primera vez, que
 * salga como un regalito que se va inflando así, temblando y explota, y sale
 * Lucas ahí ubicado donde lo dejamos, en el flotante». Y la presentación «como
 * un pequeño video… te regalamos a tu empleado, esto es lo que puedes hacer».
 *
 * Una vez por persona y teléfono mientras dure el regalo (`regaloActivo`, hasta
 * el 31 a las 23:59 de Bogotá):
 *   1. EL REGALITO, justo donde está el botón flotante de verdad (se mide): se
 *      infla, tiembla, explota en pedazos dorados y en su sitio aparece Lucas
 *      saludando. El flotante real se esconde mientras (`cf-regalo-en-curso`).
 *   2. LA PRESENTACIÓN: «Este mes te regalamos a Lucas» + el video de lo que hace
 *      (`DemoLucas`, pasa solo) + dónde está + «Probar con mi negocio».
 * Sin flotante a la vista (pantallas sin pastilla) o con «reducir movimiento»,
 * va derecho a la presentación. Lo que hace la persona queda en
 * `Evento lucas_regalo` (visto, acepto, después).
 */
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { regaloActivo } from '@/lib/lucas/cupo'
import { DONDE_ESTA, DEMOS, DEMOS_COBRADOR } from '@/lib/lucas/regalo-demos'
import { useAuth } from '@/hooks/useAuth'
import { EVENTO_REGALO_CERRADO } from '@/lib/lucas/regalo-turno'
import MarcaLucas from '@/components/lucas/MarcaLucas'
import DemoLucas from '@/components/lucas/DemoLucas'

const CLAVE = 'cf-lucas-regalo-2026'
const EXPLOTA = 1900   // ms: cuando revienta el regalito
const SALUDA = 3700    // ms: cuando abre la presentación
const PEDAZOS = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2
  const r = 46 + (i % 3) * 16
  return { x: Math.round(Math.cos(a) * r), y: Math.round(Math.sin(a) * r), color: i % 3 === 0 ? '#F3F3F6' : '#F5B824', giro: (i * 47) % 360 }
})

function anotar(accion) {
  fetch('/api/asistente/regalo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion }) }).catch(() => {})
}

function Regalito() {
  return (
    <svg width="58" height="58" viewBox="0 0 58 58" aria-hidden="true">
      <rect x="9" y="24" width="40" height="28" rx="5" fill="#E7A400" />
      <rect x="6" y="17" width="46" height="11" rx="4" fill="#F5B824" />
      <rect x="25" y="17" width="8" height="35" fill="#15161A" opacity=".85" />
      <path d="M29 17c-3-7-13-9-13-3 0 4 7 4 13 3zm0 0c3-7 13-9 13-3 0 4-7 4-13 3z" fill="none" stroke="#15161A" strokeWidth="3.2" strokeLinejoin="round" />
    </svg>
  )
}

const ICONO_DONDE = {
  flotante: <span style={{ width: 34, height: 34, borderRadius: 999, background: '#15161A', border: '1px solid rgba(255,255,255,.2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><MarcaLucas tam={16} sobreOscuro /></span>,
  mas: <span style={{ width: 34, height: 34, borderRadius: 999, background: '#15161A', border: '1px solid rgba(255,255,255,.2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#F5B824', fontSize: 22, fontWeight: 700, lineHeight: 1 }}>+</span>,
  fichas: <span style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(255,255,255,.08)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#F3F3F6' }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="8" r="3.5" /><path d="M5 20c1-4 4-6 7-6s6 2 7 6" /></svg></span>,
}

export default function RegaloLucas() {
  const router = useRouter()
  const { esCobrador } = useAuth()
  const [fase, setFase] = useState(null) // null · regalo · presenta
  const [sitio, setSitio] = useState(null) // dónde está el flotante
  const [revento, setRevento] = useState(false)
  const tiempos = useRef([])

  useEffect(() => {
    if (!regaloActivo()) return undefined
    let visto = false
    try { visto = localStorage.getItem(CLAVE) === '1' } catch { visto = true }
    if (visto) return undefined
    anotar('visto')
    // Los avisos del día («Hoy te toca cobrar», la promo) esperan a que se cierre (lib/lucas/regalo-turno).
    document.body.classList.add('cf-regalo-pendiente')

    const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (quieto) { setFase('presenta'); return undefined }

    /* El regalito va donde está el flotante DE VERDAD. Si hay otra ventana abierta
       (p. ej. «Hoy te toca cobrar») el flotante se esconde: se espera a que vuelva,
       hasta 8 s; si no aparece, derecho a la presentación. */
    let hecho = false
    const tiemposDeEste = tiempos.current
    let quietaYa = false // la página terminó de cargar (si no, el regalito se pierde entre esqueletos)
    const empezar = () => {
      if (!quietaYa || document.querySelector('[aria-modal="true"]')) return false
      const el = document.querySelector('.cf-lucas-flotante')
      const r = el?.getBoundingClientRect()
      if (!el || !r || !r.width) return false
      hecho = true
      obs.disconnect(); clearTimeout(rendirse)
      setSitio({ left: r.left, top: r.top, w: r.width, h: r.height, derecha: window.innerWidth - r.left })
      document.body.classList.add('cf-regalo-en-curso')
      setFase('regalo')
      tiemposDeEste.push(setTimeout(() => {
        setRevento(true)
        document.body.classList.remove('cf-regalo-en-curso')
        // El Lucas que aparece va POR ENCIMA del velo mientras saluda.
        document.body.classList.add('cf-regalo-saluda')
        const f = document.querySelector('.cf-lucas-flotante')
        if (f) {
          f.classList.add('cf-lucas-aparece')
          f.addEventListener('animationend', () => f.classList.remove('cf-lucas-aparece'), { once: true })
        }
      }, EXPLOTA))
      tiemposDeEste.push(setTimeout(() => { document.body.classList.remove('cf-regalo-saluda'); setFase('presenta') }, SALUDA))
      return true
    }
    const obs = new MutationObserver(() => { if (!hecho) empezar() })
    const rendirse = setTimeout(() => { if (!hecho) { obs.disconnect(); setFase('presenta') } }, 9000)
    obs.observe(document.body, { childList: true, subtree: true, attributes: true })
    new Promise((ok) => {
      const despues = () => setTimeout(ok, 1200)
      if (document.readyState === 'complete') despues()
      else window.addEventListener('load', despues, { once: true })
    }).then(() => { quietaYa = true; if (!hecho) empezar() })
    return () => {
      obs.disconnect(); clearTimeout(rendirse)
      tiemposDeEste.forEach(clearTimeout)
      document.body.classList.remove('cf-regalo-en-curso', 'cf-regalo-saluda')
    }
  }, [])

  if (!fase) return null

  const cerrar = (accion) => {
    try { localStorage.setItem(CLAVE, '1') } catch { /* sin almacenamiento: se cierra igual */ }
    anotar(accion)
    setFase(null)
    document.body.classList.remove('cf-regalo-pendiente', 'cf-regalo-en-curso', 'cf-regalo-saluda')
    window.dispatchEvent(new CustomEvent(EVENTO_REGALO_CERRADO, { detail: { accion } }))
    if (accion === 'acepto') router.push('/asistente')
  }

  // ── 1 · EL REGALITO, en el sitio del flotante ──────────────────────────────
  if (fase === 'regalo' && sitio) {
    return (
      <div className="cf-regalo-velo" onClick={() => { document.body.classList.remove('cf-regalo-en-curso', 'cf-regalo-saluda'); setFase('presenta') }}
        style={{ position: 'fixed', inset: 0, zIndex: 10040, background: 'rgba(8,9,11,.55)', cursor: 'pointer' }}>
        <span className="cf-regalo-aviso" style={{
          position: 'fixed', right: sitio.derecha + 14, top: sitio.top + sitio.h / 2 - 18,
          padding: '8px 14px', borderRadius: 999, background: '#F3F3F6', color: '#15161A', fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap',
        }}>
          {revento ? 'Hola, soy Lucas' : 'Tienes un regalo'}
        </span>
        <span style={{ position: 'fixed', left: sitio.left, top: sitio.top, width: sitio.w, height: sitio.h }}>
          {!revento && <span className="cf-regalo-infla" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Regalito /></span>}
          {revento && (
            <>
              <span className="cf-regalo-onda" aria-hidden="true" style={{ position: 'absolute', inset: -10, borderRadius: 999, border: '3px solid #F5B824' }} />
              {PEDAZOS.map((p, i) => (
                <span key={i} className="cf-regalo-pedazo" aria-hidden="true" style={{
                  position: 'absolute', left: '50%', top: '50%', width: i % 2 ? 8 : 6, height: i % 2 ? 12 : 6, marginLeft: -4, marginTop: -4,
                  borderRadius: i % 2 ? 2 : 999, background: p.color, '--x': `${p.x}px`, '--y': `${p.y}px`, '--giro': `${p.giro}deg`,
                }} />
              ))}
            </>
          )}
        </span>
      </div>
    )
  }

  // ── 2 · LA PRESENTACIÓN ─────────────────────────────────────────────────
  return (
    <div role="dialog" aria-modal="true" aria-label="Tu regalo de diciembre: Lucas" className="cf-regalo-fondo"
      style={{ position: 'fixed', inset: 0, zIndex: 10050, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(8,9,11,.72)' }}>
      <div className="cf-regalo-caja" style={{
        position: 'relative', overflowY: 'auto', overflowX: 'hidden', background: '#0E0F12', color: '#F3F3F6',
        fontFamily: 'var(--font-manrope), system-ui', boxSizing: 'border-box',
        padding: 'max(22px, env(safe-area-inset-top, 0px)) 20px max(22px, env(safe-area-inset-bottom, 0px))',
      }}>
        <span aria-hidden="true" style={{ position: 'absolute', right: -120, top: -140, width: 380, height: 380, borderRadius: 999, background: 'radial-gradient(circle, rgba(245,184,36,.22), rgba(245,184,36,0) 62%)', pointerEvents: 'none' }} />

        <div className="cf-regalo-texto" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 52, height: 52, flex: 'none', borderRadius: 16, background: '#15161A', border: '1px solid rgba(255,255,255,.14)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            <MarcaLucas tam={28} sobreOscuro estado="trabaja" />
          </span>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 11, letterSpacing: '.12em', textTransform: 'uppercase', color: '#F5B824', fontWeight: 700 }}>Regalo extendido hasta enero</span>
            <span style={{ fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 27, fontWeight: 600, letterSpacing: '-.025em', lineHeight: 1.1 }}>Te presento a Lucas</span>
          </span>
        </div>

        <p className="cf-regalo-texto" style={{ position: 'relative', margin: '14px 0 0', fontSize: 15, lineHeight: 1.5, color: '#C9CBD1' }}>
          {esCobrador
            ? 'Este mes te regalamos a tu ayudante en la calle. Le dices quién pagó o qué gastaste y él lo deja listo. Tú solo confirmas.'
            : 'Este mes te regalamos a tu empleado. Le escribes o le hablas como a una persona: él busca, cuenta y deja todo listo. Tú solo confirmas.'}
        </p>
        <p className="cf-regalo-texto" style={{ position: 'relative', margin: '10px 0 18px', display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderRadius: 999, border: '1px solid color-mix(in srgb, #F5B824 55%, transparent)', color: '#F5B824', fontSize: 13, fontWeight: 700 }}>
          Sin límite hasta el 31 de enero
        </p>

        <div className="cf-regalo-texto" style={{ position: 'relative' }}>
          <DemoLucas demos={esCobrador ? DEMOS_COBRADOR : DEMOS} />
        </div>

        <p style={{ position: 'relative', margin: '22px 0 8px', fontSize: 10, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: '#8E929B' }}>Dónde está</p>
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {DONDE_ESTA.map((x) => (
            <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {ICONO_DONDE[x.id]}
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>{x.titulo}</span>
                <span style={{ fontSize: 12, color: '#A3A8B2' }}>{x.detalle}</span>
              </span>
            </div>
          ))}
        </div>

        <div style={{ position: 'relative', marginTop: 22, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button type="button" onClick={() => cerrar('acepto')} className="cf-pulsa"
            style={{ height: 52, borderRadius: 14, border: 0, background: '#E7A400', color: '#3A2900', fontFamily: 'inherit', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>
            Probar con mi negocio
          </button>
          <button type="button" onClick={() => cerrar('despues')}
            style={{ height: 44, borderRadius: 14, border: 0, background: 'transparent', color: '#A3A8B2', fontFamily: 'inherit', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>
            Después
          </button>
        </div>
      </div>
    </div>
  )
}
