'use client'
/* ══ EL REGALO DE DICIEMBRE ═══════════════════════════════════════════════════
 *
 * Carlos, 5 dic 2026: «Diciembre con Lucas sin límite». Se ve UNA vez por
 * persona y teléfono, al abrir la app mientras dure el regalo (hasta el 31 a las
 * 23:59 de Bogotá, `regaloActivo`). Las cuatro barras de «la voz» se levantan una
 * a una, la dorada suelta un destello y «Lucas» se cierra letra a letra.
 * Lo que la persona hace queda en `Evento lucas_regalo` (visto, acepto, después).
 * Spec 2026-12-05-lucas-identidad-design; lienzo «El regalo · las barras se
 * levantan». Teléfono: pantalla entera; PC: diálogo de 480 px.
 */
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { regaloActivo } from '@/lib/lucas/cupo'

const CLAVE = 'cf-lucas-regalo-2026'
const BARRAS = [[200, '#F3F3F6'], [92, '#F3F3F6'], [56, '#F3F3F6'], [38, '#F5B824']]

function anotar(accion) {
  fetch('/api/asistente/regalo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion }) }).catch(() => {})
}

export default function RegaloLucas() {
  const router = useRouter()
  const [ver, setVer] = useState(false)

  useEffect(() => {
    if (!regaloActivo()) return
    let visto = false
    try { visto = localStorage.getItem(CLAVE) === '1' } catch { visto = true }
    if (visto) return
    setVer(true)
    anotar('visto')
  }, [])

  if (!ver) return null
  const cerrar = (accion) => {
    try { localStorage.setItem(CLAVE, '1') } catch { /* sin almacenamiento: se cierra igual */ }
    anotar(accion)
    setVer(false)
    if (accion === 'acepto') router.push('/asistente')
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Tu regalo de diciembre" className="cf-regalo-fondo"
      style={{ position: 'fixed', inset: 0, zIndex: 10050, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(8,9,11,.72)' }}>
      <div className="cf-regalo-caja" style={{
        position: 'relative', overflow: 'hidden', background: '#0E0F12', color: '#F3F3F6',
        fontFamily: 'var(--font-manrope), system-ui', display: 'flex', flexDirection: 'column', alignItems: 'center',
        padding: '56px 24px max(28px, env(safe-area-inset-bottom, 0px))', boxSizing: 'border-box',
      }}>
        <span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: 80, width: 440, height: 440, marginLeft: -220, borderRadius: 999, background: 'radial-gradient(circle, rgba(245,184,36,.20), rgba(245,184,36,0) 62%)', pointerEvents: 'none' }} />
        <span style={{ position: 'relative', fontSize: 12, letterSpacing: '.14em', textTransform: 'uppercase', color: '#F5B824', fontWeight: 700 }}>Tu regalo de diciembre</span>

        <div aria-hidden="true" style={{ position: 'relative', marginTop: 36, height: 200, display: 'flex', alignItems: 'flex-end', gap: 18 }}>
          {BARRAS.map(([alto, color], i) => (
            <span key={i} style={{ position: 'relative', width: 30, height: alto }}>
              <span className={`cf-regalo-barra cf-regalo-b${i}`} style={{ position: 'absolute', inset: 0, borderRadius: 999, background: color, ...(i === 3 ? { boxShadow: '0 0 24px rgba(245,184,36,.7)' } : {}) }} />
              {i === 3 && <span className="cf-regalo-chispa" style={{ position: 'absolute', left: -25, top: -66, width: 80, height: 80, borderRadius: 999, background: 'radial-gradient(circle, rgba(255,226,140,.95), rgba(245,184,36,0) 60%)' }} />}
            </span>
          ))}
        </div>

        <span className="cf-regalo-letras" style={{ position: 'relative', marginTop: 26, fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 52, fontWeight: 700, letterSpacing: '-.01em', lineHeight: 1 }}>Lucas</span>

        <div className="cf-regalo-texto" style={{ position: 'relative', marginTop: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center', maxWidth: 340 }}>
          <span style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.3 }}>Trabaja para ti sin límite<br />hasta el 31 de diciembre</span>
          <span style={{ fontSize: 15, color: '#C9CBD1', lineHeight: 1.5 }}>Dile «María me pagó 20 mil» o mándale una foto de tu cuaderno. Él lo deja listo; tú confirmas.</span>
        </div>

        <div style={{ position: 'relative', marginTop: 'auto', paddingTop: 28, width: '100%', maxWidth: 380, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button type="button" onClick={() => cerrar('acepto')} className="cf-pulsa"
            style={{ height: 54, borderRadius: 14, border: 0, background: '#E7A400', color: '#3A2900', fontFamily: 'inherit', fontSize: 17, fontWeight: 700, cursor: 'pointer' }}>
            Háblale a Lucas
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
