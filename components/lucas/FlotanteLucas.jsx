'use client'
/* ══ LUCAS, POR FUERA: EL FLOTANTE QUE RESPIRA ═══════════════════════════════
 *
 * Spec 2026-12-05-lucas-identidad-design, «Por fuera». Un círculo carbón de 58 px
 * con «la voz», justo encima del botón + de PastillaNav (misma columna derecha) en el teléfono
 * y en la esquina en PC. NUNCA tapa: la pantalla reserva su sitio
 * (`--cf-hueco-pie` 168 px en el armazón) y se esconde donde estorba.
 *
 * Cuando Lucas tiene algo para ti (sugerencias con cifras reales), se abre en
 * cápsula —«3 cosas para ti · Wilson lleva 19 días sin pagar»— una vez por
 * sesión y por pantalla de primer nivel, y se cierra a los 5 s. Tocarlo abre Lucas.
 */
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import MarcaLucas from '@/components/lucas/MarcaLucas'
import { capsulaDe } from '@/lib/lucas/sugerencias'
import { RUTAS_SIN_LUCAS, PATRON_SIN_LUCAS } from '@/lib/lucas/donde'
import { regaloPendiente } from '@/lib/lucas/regalo-turno'

/** ¿Hay una hoja o un modal abierto encima? Entonces el flotante sobra. */
function useHayModal() {
  const [hay, setHay] = useState(false)
  useEffect(() => {
    const mirar = () => setHay(!!document.querySelector('[aria-modal="true"]'))
    mirar()
    const obs = new MutationObserver(mirar)
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal'] })
    return () => obs.disconnect()
  }, [])
  return hay
}

export default function FlotanteLucas({ onAbrir, ocultar = false }) {
  const pathname = usePathname() ?? ''
  const hayModal = useHayModal()
  const [capsula, setCapsula] = useState(null)
  const [abierta, setAbierta] = useState(false)
  const seccion = pathname.split('/')[1] || 'inicio'

  const fuera = ocultar || hayModal || pathname.startsWith('/asistente')
    || RUTAS_SIN_LUCAS.some((r) => pathname.startsWith(r)) || PATRON_SIN_LUCAS.test(pathname)

  // La cápsula: una vez por sesión y por pantalla de primer nivel.
  useEffect(() => {
    if (fuera) return
    let vivo = true
    let cierre
    const clave = `cf-lucas-capsula:${seccion}`
    let vista = false
    try { vista = sessionStorage.getItem(clave) === '1' } catch { vista = true }
    if (vista) return
    fetch('/api/asistente/estado')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const c = capsulaDe(d?.sugerencias ?? [])
        // Con el regalo de Lucas por verse, la cápsula espera a otra pantalla: abierta, el
        // regalito se medía sobre ella y al explotar salía la cápsula y no Lucas (5 dic).
        if (!vivo || !c || regaloPendiente()) return
        try { sessionStorage.setItem(clave, '1') } catch { /* sin almacenamiento: igual se enseña una vez */ }
        setCapsula(c)
        setAbierta(true)
        cierre = setTimeout(() => vivo && setAbierta(false), 5000)
      })
      .catch(() => {})
    return () => { vivo = false; clearTimeout(cierre) }
  }, [seccion, fuera])

  if (fuera) return null
  return (
    <button type="button" onClick={onAbrir}
      aria-label={abierta && capsula ? `Lucas: ${capsula.linea1}. ${capsula.linea2}` : 'Abrir Lucas'}
      className="cf-lucas-flotante cf-lucas-halo cf-pulsa"
      style={{
        // Encima del + de PastillaNav: 62 px a --cf-nav-side del borde y --cf-nav-inset del fondo.
        position: 'fixed', zIndex: 44, right: 'calc(var(--cf-nav-side) + 2px)',
        bottom: 'calc(var(--cf-nav-inset) + env(safe-area-inset-bottom, 0px) + 74px)',
        height: 58, width: 58, maxWidth: abierta ? 320 : 58,
        ...(abierta ? { width: 'auto' } : {}),
        display: 'flex', flexDirection: 'row-reverse', alignItems: 'center', padding: 0, overflow: 'hidden',
        // Filete claro: sobre las tarjetas negras (banda, «Recaudado hoy») el carbón se fundía.
        border: '1px solid rgba(255,255,255,.18)', borderRadius: 999, background: '#15161A', color: '#F3F3F6', cursor: 'pointer',
        transition: 'max-width .45s cubic-bezier(.22,1,.36,1)',
      }}>
      <span style={{ width: 58, height: 58, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <MarcaLucas tam={30} sobreOscuro estado="quieto" />
      </span>
      {abierta && capsula && (
        <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', padding: '0 2px 0 18px', lineHeight: 1.25, whiteSpace: 'nowrap', textAlign: 'left' }}>
          <span style={{ fontSize: 14, fontWeight: 700 }}>{capsula.linea1}</span>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#A3A8B2' }}>{capsula.linea2}</span>
        </span>
      )}
    </button>
  )
}
