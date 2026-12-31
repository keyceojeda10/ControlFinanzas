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
import { NEGRO_FRANJA, BRILLO_FRANJA, RADIO_HOJA } from '@/lib/franja'

const TINTA = '#F3F3F6'
const TINTA_2 = '#A3A8B2'
const DORADO = '#F5B824'

/** Una cifra que rueda de ceros a su valor, y luego de valor en valor. */
function Cifra({ valor, compacta = false }) {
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
      fontFamily: 'var(--font-space-grotesk), system-ui',
      fontSize: compacta ? 13 : 28,
      fontWeight: 700,
      color: TINTA,
      letterSpacing: '-.01em',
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
  comoPagina = false, onCerrar, onConversaciones, cupo, encargosHoy = null, esperanVistoBueno = null,
  pensando = false, compacta = false,
}) {
  return (
    <div style={{
      position: 'relative', overflow: 'hidden', flex: 'none', background: `${BRILLO_FRANJA}, ${NEGRO_FRANJA}`, color: TINTA,
      // Debajo, el radio de la hoja: la conversación sube redondeada sobre la banda, también compacta.
      padding: `max(8px, env(safe-area-inset-top)) 12px ${compacta ? 10 + RADIO_HOJA : 34 + RADIO_HOJA - 20}px`,
    }}>
      <style>{CSS_RODILLOS}</style>
      {/* El brillo dorado es el de las cabeceras de la app (BRILLO_FRANJA): nace a la
          altura de los botones y arriba queda negro, como la barra del teléfono.
          El de antes tocaba el borde de arriba y chocaba con ella (Carlos, 5 dic). */}

      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, minHeight: 44 }}>
        {comoPagina && onCerrar && (
          <BotonBanda etiqueta="Volver" onClick={onCerrar}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
          </BotonBanda>
        )}
        <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center' }}>
          <MarcaLucas tam={26} sobreOscuro conNombre estado={pensando ? 'trabaja' : 'quieto'} />
        </span>
        <Chip cupo={cupo} />
        {/* Era un lápiz («empezar de nuevo») que borraba la conversación sin decirlo.
            Carlos, 5 dic: «no sé para qué sirve». Ahora abre las conversaciones
            guardadas, con «Nueva conversación» arriba (lib/lucas/conversaciones). */}
        <BotonBanda etiqueta="Conversaciones" onClick={onConversaciones}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20.25 8.51c.88.28 1.5 1.12 1.5 2.08v4.29c0 1.14-.85 2.1-1.98 2.2-.34.02-.68.05-1.02.07v3.1l-3-3c-1.35 0-2.69-.06-4.02-.16a2.1 2.1 0 0 1-.83-.24m9.35-8.34a2.1 2.1 0 0 0-.48-.1 48.3 48.3 0 0 0-8.04 0c-1.13.1-1.98 1.05-1.98 2.19v4.29c0 .84.46 1.58 1.16 1.95m9.35-8.34V6.64c0-1.62-1.15-3.03-2.76-3.24A48.4 48.4 0 0 0 11.25 3c-2.12 0-4.2.14-6.24.4C3.4 3.62 2.25 5.03 2.25 6.65v6.22c0 1.62 1.15 3.03 2.76 3.24.58.08 1.16.14 1.74.2V21l4.16-4.16" /></svg>
        </BotonBanda>
        {!comoPagina && onCerrar && (
          <BotonBanda etiqueta="Cerrar" onClick={onCerrar}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </BotonBanda>
        )}
      </div>

      {!compacta && (
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 10, padding: '10px 4px 0' }}>
          <div>
            <p style={{ margin: 0, fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 19, fontWeight: 700, color: TINTA, letterSpacing: '-.02em', lineHeight: 1.2 }}>
              ¿Qué hacemos o arreglamos hoy?
            </p>
            <p style={{ margin: '3px 0 0', fontSize: 12, color: TINTA_2, lineHeight: 1.35 }}>
              Escríbeme, graba un audio o mándame una captura.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 999,
              background: 'rgba(255,255,255,.07)', fontSize: 12, fontWeight: 600, color: '#D4D7E0',
            }}>
              <span style={{ width: 6, height: 6, borderRadius: 999, background: '#2FBE6A' }} aria-hidden="true" />
              {pensando ? 'Trabajando…' : 'Listo'}
            </span>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 999,
              background: 'rgba(255,255,255,.07)', fontSize: 12, color: TINTA_2,
            }}>
              <span>Hoy te hizo</span>
              <Cifra valor={encargosHoy} compacta />
            </span>
            {esperanVistoBueno != null && (
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 999,
                background: 'rgba(255,255,255,.07)', fontSize: 12, color: TINTA_2,
              }}>
                <span>Esperan tu visto bueno</span>
                <Cifra valor={esperanVistoBueno} compacta />
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
