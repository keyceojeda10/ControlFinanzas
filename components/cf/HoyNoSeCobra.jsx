'use client'

/* ══ «HOY NO SE COBRA» EN COBROS DE HOY ═══════════════════════════════════════
 *
 * Arriba de la lista de cobros (28 nov 2026, plan «Festivos: aviso, víspera,
 * calendario y botón a mano»). Dos caras de lo mismo:
 *
 *   hoy MARCADO   → dice que hoy no se cobra y a qué día pasan las cuotas
 *                   («Las cuotas de hoy pasan al miércoles 9.»). El dueño puede
 *                   «Deshacer»; el cobrador solo lo lee.
 *   hoy SIN MARCAR → al dueño le deja «No cobro hoy», sin ir a Configuración ni a la
 *                   ruta (donde ya hay un «festivo hoy» suelto). El cobrador no ve nada.
 *
 * No hay lógica de negocio nueva aquí. Marcar es contestar «no cobro» a la respuesta de
 * hoy (POST /api/festivos/respuesta, la misma del aviso del Inicio) y deshacer es quitar
 * el festivo (DELETE /api/festivos/[id], que además apunta «sí cobro»). El día al que
 * pasan las cuotas lo calcula `proximoDiaDeCobro` con los días sin cobro del negocio y
 * los demás festivos marcados; que la lista de abajo ya no traiga a nadie lo hace el
 * servidor (/api/cobros-hoy lee los festivos). Tras cada cambio se avisa con `onCambio`
 * para que la pantalla recargue esa lista.
 *
 * ⚠ NUNCA ROMPE COBROS DE HOY. Mientras carga, si el servidor no contesta o si no se
 *   sabe qué días no se cobra, no pinta nada: decir «pasan al lunes» sin saber que el
 *   negocio tampoco cobra los lunes sería mentirle a un cobrador en la calle.
 * ⚠ «Hoy» es el día de Bogotá (`getLocalDateStr`); un festivo guardado se lee por su día
 *   UTC (`marcadosDeFestivos`), jamás por la hora del aparato: en Bogotá la medianoche UTC
 *   del 8 son las 19:00 del 7.
 * ⚠ Los hooks van ANTES de cualquier `return null`: ponerlos después tira la pantalla en
 *   blanco cuando el aviso aparece o desaparece.
 */
import { useCallback, useEffect, useState } from 'react'
import { festivoColombiaEn, proximoDiaDeCobro } from '@/lib/festivos-colombia'
import { getLocalDateStr } from '@/lib/i18n'
import { marcadosDeFestivos, diaDeLaFecha } from '@/lib/festivos/aviso'

const MENSAJE_ERROR = 'No se pudo guardar. Intenta otra vez.'

const BOTON = {
  height: 44, borderRadius: 12, font: 'inherit', fontSize: 14, fontWeight: 700,
  display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flex: 'none',
}
const BOTON_PRINCIPAL = { ...BOTON, background: 'var(--cf-ink)', color: 'var(--cf-card)', border: 0, padding: '0 16px' }
const BOTON_DESHACER = {
  ...BOTON, background: 'var(--cf-card)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border-strong)', padding: '0 14px',
}

export default function HoyNoSeCobra({ esOwner, diasSinCobro, onCambio, pais = 'co' }) {
  // Los festivos del negocio como los devuelve el servidor; null mientras no contestó.
  const [festivos, setFestivos] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const leerFestivos = useCallback(() => (
    fetch('/api/festivos', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.success && Array.isArray(d.festivos)) setFestivos(d.festivos) })
      .catch(() => {})
  ), [])

  useEffect(() => {
    leerFestivos()
    // La pantalla puede quedarse abierta en segundo plano y el dueño marcar el día desde
    // otro sitio: al volver se vuelve a leer, igual que la lista de cobros.
    const alVolver = () => { if (document.visibilityState === 'visible') leerFestivos() }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [leerFestivos])

  if (!Array.isArray(festivos) || !Array.isArray(diasSinCobro)) return null

  const hoy = getLocalDateStr(pais)
  // `marcadosDeFestivos([f])` salta lo que no se entiende (una fecha rota no tira nada).
  const festivoHoy = festivos.find((f) => marcadosDeFestivos([f])[0] === hoy) ?? null

  const marcar = async () => {
    if (guardando) return
    setGuardando(true)
    setError('')
    try {
      const res = await fetch('/api/festivos/respuesta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fecha: hoy, cobra: false }),
      })
      const d = await res.json().catch(() => null)
      if (!res.ok || !d?.success) { setError(MENSAJE_ERROR); return }
      // El servidor devuelve el festivo con su id (lo que «Deshacer» necesita). Si por lo
      // que fuera no vino, se vuelve a leer en vez de quedarse sin aviso.
      if (d.festivo?.id) setFestivos((previos) => [...(previos ?? []).filter((f) => f.id !== d.festivo.id), d.festivo])
      else await leerFestivos()
      onCambio?.()
    } catch {
      setError(MENSAJE_ERROR)
    } finally {
      setGuardando(false)
    }
  }

  const deshacer = async () => {
    if (guardando || !festivoHoy?.id) return
    setGuardando(true)
    setError('')
    try {
      const res = await fetch(`/api/festivos/${festivoHoy.id}`, { method: 'DELETE' })
      const d = await res.json().catch(() => null)
      if (!res.ok || !d?.success) { setError(MENSAJE_ERROR); return }
      setFestivos((previos) => (previos ?? []).filter((f) => f.id !== festivoHoy.id))
      onCambio?.()
    } catch {
      setError(MENSAJE_ERROR)
    } finally {
      setGuardando(false)
    }
  }

  const fallo = error && (
    <p role="alert" style={{ margin: '10px 0 0', fontSize: 13, color: 'var(--cf-red-dark)' }}>{error}</p>
  )

  /* ── HOY MARCADO ── */
  if (festivoHoy) {
    // Título largo solo si es festivo de Colombia; un día marcado a mano (o en otro país)
    // es «Hoy no se cobra».
    const titulo = pais === 'co' && !!festivoColombiaEn(hoy) ? 'Hoy es festivo: no se cobra' : 'Hoy no se cobra'
    const siguiente = diaDeLaFecha(proximoDiaDeCobro({ desde: hoy, diasSinCobro, festivos: marcadosDeFestivos(festivos) }))
    return (
      <section
        aria-label={titulo}
        style={{
          margin: '8px 0 12px', background: 'var(--cf-gold-tint)', border: '1px solid var(--cf-gold-border)',
          borderRadius: 16, padding: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div
              aria-hidden
              style={{
                width: 36, height: 36, borderRadius: 10, flex: 'none', background: 'var(--cf-card)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cf-gold-text)',
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4.5" width="18" height="16" rx="2" />
                <path d="M3 9h18M8 2.5v4M16 2.5v4" />
                <path d="M12 13.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z" fill="currentColor" stroke="none" />
              </svg>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--cf-ink)' }}>{titulo}</div>
              <div style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--cf-ink-2)', marginTop: 2 }}>
                {siguiente ? `Las cuotas de hoy pasan al ${siguiente}.` : 'Las cuotas de hoy pasan al próximo día de cobro.'}
              </div>
            </div>
          </div>
          {esOwner && festivoHoy.id && (
            <button type="button" disabled={guardando} onClick={deshacer}
              style={{ ...BOTON_DESHACER, opacity: guardando ? 0.6 : 1 }}
            >Deshacer</button>
          )}
        </div>
        {fallo}
      </section>
    )
  }

  /* ── UN DÍA NORMAL ── Solo el dueño, y solo si hoy se cobraría: en un día que el negocio
     ya no cobra (el domingo cerrado) no hay cuotas que mover y el botón sobra. */
  const hoyYaNoSeCobra = diasSinCobro.includes(new Date(`${hoy}T12:00:00Z`).getUTCDay())
  if (!esOwner || hoyYaNoSeCobra) return null

  return (
    <section
      aria-label="¿Hoy no salen a cobrar?"
      style={{
        margin: '8px 0 12px', background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
        borderRadius: 16, padding: 14,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--cf-ink-2)' }}>¿Hoy no salen a cobrar?</span>
        <button type="button" disabled={guardando} onClick={marcar}
          style={{ ...BOTON_PRINCIPAL, opacity: guardando ? 0.6 : 1 }}
        >No cobro hoy</button>
      </div>
      {fallo}
    </section>
  )
}
