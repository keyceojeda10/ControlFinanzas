'use client'
/* ══ LA BANDA NEGRA DE LUCAS ══════════════════════════════════════════════════
 *
 * Spec 2026-12-05-lucas-identidad-design, «Por dentro»: el lenguaje de
 * `CabeceraDetalle` (negro, resplandor dorado arriba a la derecha), la salida,
 * el chip del cupo, el logotipo grande y dos cifras que ruedan como en el cobro:
 *
 *   «Hoy te hizo N encargos»     acciones confirmadas hoy (Evento lucas_accion)
 *   «Esperan tu visto bueno N»   gastos pendientes + préstamos por aprobar
 *
 * Con cero se dice cero: el cero es un dato. Solo `null` (todavía cargando, o
 * un cobrador, que no aprueba nada) deja de pintar la cifra.
 *
 * `compacta`: con conversación, en el teléfono, la banda baja a una fila para
 * dejarle sitio a las burbujas. Plan 2026-12-04-lucas-super-empleado, Task 10.
 */
import { useEffect, useRef } from 'react'
import MarcaLucas from './MarcaLucas'
import { construirRodillos, rodarContador, CSS_RODILLOS } from '@/lib/celebrar'
import { NEGRO_FRANJA } from '@/lib/franja'

const TINTA = '#F3F3F6'
const TINTA_2 = '#A3A8B2'
const DORADO = '#F5B824'

/** Una cifra que rueda de ceros a su valor, y luego de valor en valor. */
function Cifra({ valor }) {
  const ref = useRef(null)
  const rodillos = useRef([])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    // Los rodillos son DOM a mano: React no pinta hijos aquí, o se pelearían.
    if (valor == null) { el.textContent = '—'; rodillos.current = []; return }
    const texto = String(valor)
    if (!rodillos.current.length) rodillos.current = construirRodillos(el, texto.replace(/\d/g, '0'))
    rodillos.current = rodarContador(el, rodillos.current, texto)
  }, [valor])
  return (
    <span ref={ref} className="cf-rodillos cf-num" aria-live="polite" style={{
      fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 28, fontWeight: 700, color: TINTA, letterSpacing: '-.01em',
    }} />
  )
}

function BotonBanda({ etiqueta, onClick, children }) {
  return (
    <button type="button" aria-label={etiqueta} title={etiqueta} onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none',
      width: 44, minWidth: 44, height: 44, borderRadius: 12, cursor: 'pointer',
      background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.12)', color: TINTA,
    }}>{children}</button>
  )
}

function Chip({ cupo }) {
  if (!cupo) return null
  const regalo = cupo.regalo && !cupo.agotado
  if (!regalo && !(cupo.limite > 0)) return null
  return (
    <span className="cf-num" style={{
      flex: 'none', whiteSpace: 'nowrap', fontSize: 12, fontWeight: 600, padding: '5px 10px', borderRadius: 999,
      color: regalo || cupo.agotado ? DORADO : TINTA_2,
      background: 'rgba(255,255,255,.06)',
      border: `1px solid ${regalo || cupo.agotado ? 'color-mix(in srgb, #F5B824 55%, transparent)' : 'rgba(255,255,255,.14)'}`,
    }}>
      {regalo ? 'Sin límite hasta el 31' : `${cupo.usado} de ${cupo.limite} hoy`}
    </span>
  )
}

export default function BandaLucas({
  comoPagina = false, onCerrar, onEditar, cupo, encargosHoy = null, esperanVistoBueno = null,
  pensando = false, compacta = false,
}) {
  return (
    <div style={{
      position: 'relative', overflow: 'hidden', flex: 'none', background: NEGRO_FRANJA, color: TINTA,
      padding: `max(8px, env(safe-area-inset-top)) 12px ${compacta ? 10 : 34}px`,
    }}>
      <style>{CSS_RODILLOS}</style>
      <span aria-hidden style={{
        position: 'absolute', top: -120, right: -100, width: 320, height: 320, borderRadius: 999, pointerEvents: 'none',
        background: 'radial-gradient(circle, color-mix(in srgb, #F5B824 30%, transparent) 0%, transparent 65%)',
      }} />

      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, minHeight: 48 }}>
        {comoPagina && onCerrar && (
          <BotonBanda etiqueta="Volver" onClick={onCerrar}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
          </BotonBanda>
        )}
        <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center' }}>
          {compacta && <MarcaLucas tam={26} sobreOscuro conNombre estado={pensando ? 'trabaja' : 'quieto'} />}
        </span>
        <Chip cupo={cupo} />
        <BotonBanda etiqueta="Empezar de nuevo" onClick={onEditar}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" /></svg>
        </BotonBanda>
        {!comoPagina && onCerrar && (
          <BotonBanda etiqueta="Cerrar" onClick={onCerrar}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </BotonBanda>
        )}
      </div>

      {!compacta && (
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 18, padding: '12px 6px 0' }}>
          <MarcaLucas tam={44} sobreOscuro conNombre estado={pensando ? 'trabaja' : 'quieto'} />
          <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase', color: TINTA_2 }}>Hoy te hizo</span>
              <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6 }}>
                <Cifra valor={encargosHoy} />
                <span style={{ fontSize: 14, color: TINTA_2 }}>{encargosHoy === 1 ? 'encargo' : 'encargos'}</span>
              </span>
            </div>
            {esperanVistoBueno != null && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase', color: TINTA_2 }}>Esperan tu visto bueno</span>
                <Cifra valor={esperanVistoBueno} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
