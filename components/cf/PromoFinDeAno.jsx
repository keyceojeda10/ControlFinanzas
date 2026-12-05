'use client'
/* ══ PROMO DE FIN DE AÑO — LA TARJETA FLOTANTE DEL INICIO (1 dic 2026) ═════════
 *
 * Pedido del dueño: «un aviso flotante, bien bonito, que no se vea intrusivo
 * pero que sea bastante resaltable», con la oferta del 35 % por dejar el Nequi
 * para el pago automático, como promo de fin de año. Quién la ve lo decide el
 * servidor (`promoFinDeAno` de /api/pagos/estado, lib/seguimiento/promo-fin-
 * de-ano.js); aquí solo cómo se ve:
 *   · Abierta la primera vez de cada día, abajo y sin oscurecer la pantalla:
 *     sobre la pastilla en el teléfono, en la esquina en el PC.
 *   · «Ahora no» la recoge en una barra fina que sigue a la vista; la X la
 *     quita hasta mañana. Se recuerda por negocio y por día en este aparato.
 *   · Solo en el Inicio y solo para el dueño. Nunca encima de otra ventana:
 *     si hay una abierta, sale recogida.
 *   · Sin emojis: la guirnalda es un SVG. El dorado va donde manda DESIGN.md:
 *     la cifra y la acción.
 * Mientras está la promo, la ventana semanal del 35 % no sale.
 */
import { useEffect, useState } from 'react'
import { regaloPendiente } from '@/lib/lucas/regalo-turno'
import { createPortal } from 'react-dom'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { formatMoney } from '@/lib/i18n'
import { pedirCompartido } from '@/lib/pedir-compartido'
import { PLANES_CONFIG } from '@/lib/planes'
import { precioDeLaOferta } from '@/lib/oferta-nequi-aviso'

const hoyBogota = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10)
const clave = (org) => `cf-promo-fda-${org}`
function leerModo(org) {
  try {
    const g = JSON.parse(localStorage.getItem(clave(org)) || 'null')
    return g?.dia === hoyBogota() ? g.modo : null
  } catch { return null }
}
function guardarModo(org, modo) {
  try { localStorage.setItem(clave(org), JSON.stringify({ dia: hoyBogota(), modo })) } catch {}
}

export function Guirnalda({ alto = 14 }) {
  const ys = [7, 9, 4, 8, 6, 8, 4, 9, 7, 5]
  const colores = ['#F5B824', '#2FBE6A', '#F0575C']
  return (
    <svg aria-hidden width="100%" height={alto} viewBox="0 0 360 14" preserveAspectRatio="none" style={{ display: 'block' }}>
      <path d="M0 3 Q45 12 90 4 T180 4 T270 4 T360 3" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="1" />
      {ys.map((y, i) => <circle key={i} cx={18 + i * 36} cy={y} r="2.6" fill={colores[i % 3]} opacity=".85" />)}
    </svg>
  )
}

export const IconoRegalo = () => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 12v8a1 1 0 01-1 1H5a1 1 0 01-1-1v-8M2 8h20v4H2zM12 21V8M12 8S10.5 3 8 3a2.5 2.5 0 000 5M12 8s1.5-5 4-5a2.5 2.5 0 010 5" />
  </svg>
)

/** El cuerpo de la promo. Lo usa la tarjeta flotante y la pantalla de vencido. */
export function CuerpoPromo({ estado, onCerrar = null, onAhoraNo = null }) {
  const promo = estado.promoFinDeAno
  const enPrueba = estado.planPagado === false
  /* ⚠ En la pantalla de vencido la prueba YA terminó (4 dic 2026): decía «tu
     prueba gratis sigue hasta el 4 de diciembre» debajo de «Acceso
     suspendido», y activar el Nequi ahí sí cobra. */
  const pruebaVigente = enPrueba && !!estado.fechaVencimiento && new Date(estado.fechaVencimiento) > new Date()
  // La misma cuenta del servidor (lista del plan − %, más adicionales), o nada.
  const precio = precioDeLaOferta(estado.proximoCobro, promo.pct)
  const nombrePlan = PLANES_CONFIG[estado.proximoCobro?.plan]?.nombre ?? null
  const dias = Number(promo.diasQuedan) || 0
  return (
    <div style={{ background: '#15161A', color: '#fff', borderRadius: 20, overflow: 'hidden', border: '1px solid rgba(255,255,255,.10)' }}>
      <Guirnalda />
      <div style={{ padding: '10px 18px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, height: 26, padding: '0 10px', borderRadius: 999,
            background: 'rgba(245,184,36,.14)', color: '#F5B824', fontSize: 11, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase',
          }}><IconoRegalo /> Promo de fin de año</span>
          <span style={{ flex: 1 }} />
          {onCerrar && (
            <button type="button" aria-label="Cerrar hasta mañana" onClick={onCerrar} style={{
              width: 44, height: 44, margin: '-10px -12px -10px 0', border: 0, background: 'none', cursor: 'pointer',
              color: 'rgba(255,255,255,.6)', display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          )}
        </div>
        <span style={{ fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 22, fontWeight: 600, letterSpacing: '-.02em', lineHeight: 1.15 }}>
          {enPrueba ? 'Tu primer mes' : 'Tu próximo mes'} {promo.pct}&nbsp;% más barato
        </span>
        {precio && (
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <span className="cf-fig" style={{ fontSize: 15, color: 'rgba(255,255,255,.5)', textDecoration: 'line-through' }}>{formatMoney(precio.normal)}</span>
            <span className="cf-fig" style={{ fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 32, fontWeight: 600, color: '#F5B824', letterSpacing: '-.02em' }}>
              {formatMoney(precio.conOferta)}
            </span>
            <span style={{ fontSize: 13, color: 'rgba(255,255,255,.6)' }}>{nombrePlan ? `plan ${nombrePlan}, ` : ''}ese mes</span>
          </div>
        )}
        {/* Que nadie lea esto como un cobro: en prueba se dice primero. */}
        {pruebaVigente && (
          <span style={{ fontSize: 14, lineHeight: 1.45, fontWeight: 700, color: '#2FBE6A' }}>
            Hoy no se te cobra nada: tu prueba gratis sigue hasta el {new Date(estado.fechaVencimiento).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', timeZone: 'America/Bogota' })}.
          </span>
        )}
        <span style={{ fontSize: 14, lineHeight: 1.5, color: 'rgba(255,255,255,.78)' }}>
          {pruebaVigente ? 'Si quieres, activa' : 'Activa'} el pago automático con tu Nequi antes del <b style={{ color: '#fff' }}>31 de diciembre</b>. Después, el precio normal; lo quitas cuando quieras.
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: '#2FBE6A' }}>
          <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          {dias <= 1 ? 'Último día' : `Quedan ${dias} días`}
        </span>
        <a href="/configuracion/plan?suscribir=1" style={{
          height: 52, borderRadius: 14, background: '#E7A400', color: '#3A2900', fontSize: 16, fontWeight: 800,
          display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none',
        }}>Activar con Nequi</a>
        {onAhoraNo && (
          <button type="button" onClick={onAhoraNo} style={{
            height: 36, marginTop: -6, border: 0, background: 'none', cursor: 'pointer', font: 'inherit',
            fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,.6)',
          }}>Ahora no</button>
        )}
      </div>
    </div>
  )
}

export default function PromoFinDeAno() {
  const { rol, organizationId } = useAuth()
  const pathname = usePathname()
  const [estado, setEstado] = useState(null)
  const [modo, setModo] = useState(null) // 'abierta' | 'recogida' | null
  /* ⚠ NUNCA ENCIMA DE LO QUE SE ESTÁ LLENANDO. Con un campo enfocado (el
     teclado abierto) la tarjeta se esconde y vuelve al soltarlo: tapó el
     formulario de alguien que configuraba su cuenta (1 dic 2026). */
  const [escribiendo, setEscribiendo] = useState(false)
  useEffect(() => {
    const esCampo = (el) => !!el?.closest?.('input, textarea, select, [contenteditable="true"]')
    const entra = (e) => { if (esCampo(e.target)) setEscribiendo(true) }
    const sale = () => setTimeout(() => setEscribiendo(esCampo(document.activeElement)), 0)
    document.addEventListener('focusin', entra)
    document.addEventListener('focusout', sale)
    return () => { document.removeEventListener('focusin', entra); document.removeEventListener('focusout', sale) }
  }, [])

  const enInicio = pathname === '/dashboard'

  useEffect(() => {
    if (rol !== 'owner' || !organizationId || !enInicio) return
    let vivo = true
    // Después de que la página cargue: el #418 de los avisos que abren al hidratar.
    const listo = new Promise((ok) => {
      const despues = () => setTimeout(ok, 1500)
      if (document.readyState === 'complete') despues()
      else window.addEventListener('load', despues, { once: true })
    })
    Promise.all([pedirCompartido('/api/pagos/estado', { ventanaMs: 60_000 }), listo])
      .then(([e]) => {
        if (!vivo || !e?.promoFinDeAno) return
        const guardado = leerModo(organizationId)
        if (guardado === 'oculta') return
        setEstado(e)
        // Nunca encima de otra ventana: si hay una, sale recogida.
        // Ni encima del regalo de Lucas, que se ve una sola vez (lib/lucas/regalo-turno).
        if (guardado === 'recogida' || regaloPendiente() || document.querySelector('[role="dialog"][aria-modal="true"]')) { setModo('recogida'); return }
        setModo('abierta')
        fetch('/api/seguimiento/oferta-vista', { method: 'POST', keepalive: true }).catch(() => {})
      })
      .catch(() => {})
    return () => { vivo = false }
  }, [rol, organizationId, enInicio])

  if (!estado || !modo || !enInicio || escribiendo || typeof document === 'undefined') return null

  const recoger = () => { guardarModo(organizationId, 'recogida'); setModo('recogida') }
  const ocultar = () => { guardarModo(organizationId, 'oculta'); setModo(null) }

  return createPortal(
    <div className="cf-promo-fda" style={{ position: 'fixed', zIndex: 9990 }}>
      <style>{`
        .cf-promo-fda { left: 16px; right: 16px; bottom: calc(96px + env(safe-area-inset-bottom, 0px)); }
        @media (min-width: 1024px) { .cf-promo-fda { left: auto; right: 28px; bottom: 28px; width: 380px; } }
        .cf-promo-fda > div { box-shadow: 0 18px 40px rgba(20,20,28,.28), 0 2px 6px rgba(20,20,28,.18); border-radius: 20px; animation: cfPromoSube .45s cubic-bezier(.2,.8,.2,1) both; }
        @keyframes cfPromoSube { from { opacity: 0; transform: translateY(16px) } to { opacity: 1; transform: none } }
        @media (prefers-reduced-motion: reduce) { .cf-promo-fda > div { animation: none; } }
      `}</style>
      {modo === 'abierta' ? (
        /* `region`, no `dialog`: las ventanas de la app no se abren si ya hay un
           diálogo en pantalla, y esta tarjeta no debe bloquear «Hoy te toca cobrar». */
        <div role="region" aria-label="Promo de fin de año">
          <CuerpoPromo estado={estado} onCerrar={ocultar} onAhoraNo={recoger} />
        </div>
      ) : (
        <div role="region" aria-label="Promo de fin de año" style={{ background: '#15161A', color: '#fff', overflow: 'hidden', border: '1px solid rgba(255,255,255,.10)' }}>
          <Guirnalda alto={8} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 6px 8px 14px', minHeight: 52 }}>
            <button type="button" onClick={() => setModo('abierta')} style={{
              flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, border: 0, background: 'none',
              color: '#fff', cursor: 'pointer', font: 'inherit', textAlign: 'left', padding: 0,
            }}>
              <span style={{ color: '#F5B824', display: 'flex', flex: 'none' }}><IconoRegalo /></span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.3 }}>
                <b>Promo de fin de año:</b> {estado.planPagado === false ? 'tu primer mes' : 'tu próximo mes'} <b style={{ color: '#F5B824' }}>{estado.promoFinDeAno.pct}&nbsp;% más barato</b> con Nequi
              </span>
              <span style={{ height: 36, padding: '0 12px', borderRadius: 10, background: '#E7A400', color: '#3A2900', fontSize: 14, fontWeight: 800, display: 'flex', alignItems: 'center', flex: 'none' }}>Ver</span>
            </button>
            <button type="button" aria-label="Quitar hasta mañana" onClick={ocultar} style={{
              width: 44, height: 44, flex: 'none', border: 0, background: 'none', cursor: 'pointer',
              color: 'rgba(255,255,255,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}
