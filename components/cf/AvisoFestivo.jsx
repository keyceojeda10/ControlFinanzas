'use client'

/* ══ «HOY ES FESTIVO» / «MAÑANA ES FESTIVO» ═══════════════════════════════════
 *
 * El aviso del Inicio del DUEÑO (28 nov 2026). En los festivos del 2 y el 16 de
 * noviembre se cobró menos de la mitad, pero casi todos los negocios salieron a
 * cobrar, y solo UNO marcó el día: para los demás, quien no pagó ese día quedó
 * como atrasado. Aquí se le pregunta una vez, el mismo día y la víspera.
 *
 * Quién decide CUÁNDO avisar es `avisoDeFestivo` (lib/festivos-colombia.js): solo
 * Colombia, solo si ese día se cobra, nadie lo marcó y nadie lo contestó. Esto solo
 * lo pinta y manda la respuesta (POST /api/festivos/respuesta):
 *   «no se cobra» → nace el `Festivo` (lo que miran los plazos y la mora);
 *   «sí cobro»    → se apunta la respuesta y no se vuelve a preguntar ese día.
 * Si nadie contesta, se cobra normal: aquí no se crea nada por su cuenta.
 *
 * ⚠ NUNCA ROMPE EL INICIO. Mientras carga, o si el servidor no contesta, no pinta
 *   nada. Las fechas llegan como 'YYYY-MM-DD' (el día de Bogotá, `getLocalDateStr`)
 *   y los festivos guardados se leen por su día UTC (`marcadosDeFestivos`), jamás
 *   por la hora del aparato.
 * ⚠ Los hooks van ANTES de cualquier `return null`: ponerlos después tira la
 *   pantalla en blanco cuando el aviso aparece o desaparece.
 */
import { useEffect, useState } from 'react'
import { avisoDeFestivo } from '@/lib/festivos-colombia'
import { getLocalDateStr } from '@/lib/i18n'
import { marcadosDeFestivos, respondidosDeRespuestas, diaDeLaFecha, conRespondido } from '@/lib/festivos/aviso'

const BOTON = {
  flex: 1, height: 44, borderRadius: 12, font: 'inherit', fontSize: 14, fontWeight: 700,
  display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
}
const BOTON_PRINCIPAL = { ...BOTON, background: 'var(--cf-ink)', color: 'var(--cf-card)', border: 0 }
const BOTON_SECUNDARIO = { ...BOTON, background: 'var(--cf-card)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border-strong)' }

export default function AvisoFestivo({ pais, diasSinCobro, onListo }) {
  // { marcados, respondidos } cuando el servidor contestó; null mientras tanto.
  const [datos, setDatos] = useState(null)
  // La fecha que el dueño acaba de contestar: se esconde al instante, sin esperar a
  // que el Inicio recargue. Es una fecha y no un sí/no porque la pantalla puede
  // quedarse abierta de la víspera al festivo y la pregunta de ese día es otra.
  const [contestado, setContestado] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (pais !== 'co') return
    let vivo = true
    fetch('/api/festivos', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!vivo || !d?.success) return
        setDatos({ marcados: marcadosDeFestivos(d.festivos), respondidos: respondidosDeRespuestas(d.respuestas) })
      })
      .catch(() => {})
    return () => { vivo = false }
  }, [pais])

  // Sin lo del servidor, o sin saber qué días no se cobra, no se pregunta: preguntar
  // por un domingo festivo a quien no cobra los domingos sería un aviso falso.
  const aviso = datos && Array.isArray(diasSinCobro)
    ? avisoDeFestivo({
        hoy: getLocalDateStr(pais),
        pais,
        diasSinCobro,
        marcados: datos.marcados,
        respondidos: datos.respondidos,
      })
    : null

  if (!aviso || contestado === aviso.fecha) return null

  const esHoy = aviso.cuando === 'hoy'
  /* 'antes': entre hoy y el festivo solo hay días sin cobro (lunes festivo con el
     domingo cerrado), así que se avisa hoy, el último día que se cobra antes
     (Carlos, 29 nov 2026). No es «mañana»: «El lunes 10 es festivo». */
  const esAntes = aviso.cuando === 'antes'
  // «Mañana martes 8 es festivo»: el día sale de la fecha del festivo, no de la hora
  // del teléfono. Si por lo que fuera no se puede decir, queda «Mañana es festivo».
  const dia = diaDeLaFecha(aviso.fecha)
  const titulo = esHoy
    ? 'Hoy es festivo'
    : esAntes
      ? (dia ? `El ${dia} es festivo` : 'Viene un festivo')
      : ['Mañana', dia, 'es festivo'].filter(Boolean).join(' ')

  const contestar = async (cobra) => {
    if (guardando) return
    setGuardando(true)
    setError('')
    try {
      const res = await fetch('/api/festivos/respuesta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fecha: aviso.fecha, cobra }),
      })
      const d = await res.json().catch(() => null)
      if (!res.ok || !d?.success) { setError('No se pudo guardar. Intenta otra vez.'); return }
      // La fecha se anota también en lo respondido: así, con festivos seguidos (Jueves y
      // Viernes Santo), `avisoDeFestivo` pasa enseguida a la víspera del siguiente. Solo
      // `contestado` bastaría para esconder este aviso, pero no para mostrar el otro.
      setContestado(aviso.fecha)
      setDatos((previos) => conRespondido(previos, aviso.fecha))
      onListo?.()
    } catch {
      setError('No se pudo guardar. Intenta otra vez.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <section
      aria-label={titulo}
      style={{
        background: 'var(--cf-gold-tint)', border: '1px solid var(--cf-gold-border)',
        borderRadius: 16, padding: 14,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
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
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--cf-ink)' }}>
            {titulo}
          </div>
          <div style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--cf-ink-2)', marginTop: 2 }}>
            {aviso.nombre}. {esHoy ? '¿Tus cobradores salen hoy?' : '¿Cobras?'}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button type="button" disabled={guardando} onClick={() => contestar(false)}
          style={{ ...BOTON_PRINCIPAL, opacity: guardando ? 0.6 : 1 }}
        >{esHoy ? <>Hoy no se cobra</> : <>No cobro</>}</button>
        <button type="button" disabled={guardando} onClick={() => contestar(true)}
          style={{ ...BOTON_SECUNDARIO, opacity: guardando ? 0.6 : 1 }}
        >{esHoy ? <>Sí cobro hoy</> : <>Sí cobro</>}</button>
      </div>

      {error && (
        <p role="alert" style={{ margin: '10px 0 0', fontSize: 13, color: 'var(--cf-red-dark)' }}>{error}</p>
      )}

      <p style={{ margin: '10px 0 0', fontSize: 12, lineHeight: 1.4, color: 'var(--cf-ink-2)' }}>
        {esHoy
          ? 'Si no se cobra, a nadie se le cuenta atraso por hoy y sus cuotas pasan al próximo día de cobro.'
          : `Si no se cobra, a nadie se le cuenta atraso por ${esAntes ? 'ese día' : 'mañana'} y sus cuotas pasan al próximo día de cobro.`}
      </p>
    </section>
  )
}
