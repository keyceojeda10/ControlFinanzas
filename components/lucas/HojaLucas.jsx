'use client'
/* ══ LUCAS EN UNA HOJA, SIN SALIR DE LA FICHA ═════════════════════════════════
 *
 * Carlos, 5 dic 2026: «Lucas está presente en muchas tarjetas… pero son
 * solamente recomendaciones con el sello de Lucas. Sería conveniente colocar un
 * Lucas real en esas tarjetas».
 *
 * El sello se vuelve una puerta: esta hoja abre el chat de siempre
 * (`AsistenteChat`, con sus tarjetas y su Confirmar) en una columna y con el
 * `contexto` de la ficha, así «¿cómo va pagando?» es de ESE cliente.
 *   · Teléfono: sube desde abajo y mide lo que de verdad se ve (con teclado),
 *     igual que /asistente (`useAltoVisible`).
 *   · PC: cajón a la derecha de 440, la ficha sigue a la vista.
 * Spec 2026-12-05-lucas-opciones-y-fichas-design, Task 19.
 */
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import AsistenteChat from '@/components/asistente/AsistenteChat'
import { useAltoVisible } from '@/lib/alto-visible'
import MarcaLucas from '@/components/lucas/MarcaLucas'

export default function HojaLucas({ abierta, onCerrar, contexto }) {
  const visible = useAltoVisible()
  // ⚠ EN UN PORTAL (medido el 5 dic): dentro de la ficha, un contenedor con su
  // propio orden de capas dejaba la pastilla y el botón flotante POR ENCIMA de la
  // hoja aunque ella fuera z-90. Igual que el reproductor del profe.
  const [montado, setMontado] = useState(false)
  useEffect(() => { setMontado(true) }, [])

  useEffect(() => {
    if (!abierta) return
    const alTeclado = (e) => { if (e.key === 'Escape') onCerrar?.() }
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', alTeclado)
    return () => { document.body.style.overflow = antes; window.removeEventListener('keydown', alTeclado) }
  }, [abierta, onCerrar])

  if (!abierta || !montado) return null
  /* ⚠ LA CAPA MIDE LO QUE SE VE, NO LA PANTALLA (Carlos, 6 dic 2026, captura de
     un iPhone dentro de una ruta: «cuando se pica en escribir… se pierde
     completamente»). Con `inset-0` la capa medía la pantalla entera; en iPhone el
     teclado no la encoge, así que la hoja, pegada al fondo, quedaba DEBAJO del
     teclado y solo asomaba la banda. Ahora arranca arriba y mide el alto visible,
     como /asistente. Con teclado, la hoja ocupa todo: el aire de arriba sobra. */
  const alto = visible.teclado ? '100%' : (visible.alto ? `${Math.round(visible.alto * 0.92)}px` : '92dvh')

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Lucas · ${contexto?.nombre ?? ''}`}
      className="fixed inset-x-0 top-0 z-[90]"
      style={{
        height: visible.alto ? `${visible.alto}px` : '100dvh',
        transform: visible.arriba ? `translateY(${visible.arriba}px)` : undefined,
      }}>
      <button type="button" aria-label="Cerrar Lucas" onClick={onCerrar}
        className="absolute inset-0 w-full h-full" style={{ background: 'rgba(10,10,14,.45)', border: 0, cursor: 'default' }} />
      <div className="cf-hoja-lucas absolute inset-x-0 bottom-0 lg:inset-y-0 lg:left-auto lg:right-0 lg:w-[440px] lg:!h-full"
        style={{ height: alto, borderRadius: '20px 20px 0 0', overflow: 'hidden', background: 'var(--cf-surface)', boxShadow: '0 -8px 30px rgba(10,10,14,.25)' }}>
        <AsistenteChat enHoja contexto={contexto} onClose={onCerrar} />
      </div>
    </div>,
    document.body,
  )
}

/** La puerta: una fila que abre la hoja. `sobre`: «este préstamo», «este cliente». */
export function PuertaLucas({ sobre = 'este cliente', onAbrir }) {
  return (
    <button type="button" onClick={onAbrir} className="cf-pulsa w-full text-left"
      style={{
        display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 14px', borderRadius: 16,
        background: 'var(--cf-card)', border: '1px solid var(--cf-border)', font: 'inherit', cursor: 'pointer', color: 'var(--cf-ink)',
      }}>
      <PuertaMarca />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="block text-[15px] font-semibold">Pregúntale a Lucas</span>
        <span className="block text-xs" style={{ color: 'var(--cf-ink-3)' }}>Sobre {sobre}: cuánto debe, cómo va, anotar un pago</span>
      </span>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--cf-ink-3)', flex: 'none' }}>
        <path d="m8.25 4.5 7.5 7.5-7.5 7.5" />
      </svg>
    </button>
  )
}

function PuertaMarca() {
  return (
    <span aria-hidden="true" className="inline-flex items-center justify-center" style={{ width: 36, height: 36, flex: 'none', borderRadius: 999, background: '#15161A' }}>
      <MarcaLucas tam={18} sobreOscuro />
    </span>
  )
}
