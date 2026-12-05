'use client'
/* ══ LAS CONVERSACIONES CON LUCAS ══════════════════════════════════════════════
 *
 * Carlos, 5 dic 2026: «si quiere retomar una conversación de ayer, o quiere tener
 * varias conversaciones diferentes con Lucas». Se abre desde el botón de la banda
 * (antes un lápiz que borraba sin decirlo). Arriba, «Nueva conversación»; debajo,
 * las de los últimos 60 días por día. Tocar una la retoma: el texto vuelve igual y
 * las tarjetas vuelven como registro, sin Confirmar (lib/lucas/conversaciones.js).
 */
import { useEffect, useState } from 'react'
import { BotonPrimario } from '@/components/cf/primitivos'

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
// El día de Bogotá, no el del navegador (como el resto de la app).
const diaDe = (fecha) => new Date(new Date(fecha).getTime() - 5 * 3600000).toISOString().slice(0, 10)

function rotuloDia(dia) {
  const hoy = diaDe(Date.now())
  const ayer = diaDe(Date.now() - 864e5)
  if (dia === hoy) return 'Hoy'
  if (dia === ayer) return 'Ayer'
  return `${Number(dia.slice(8, 10))} de ${MESES[Number(dia.slice(5, 7)) - 1]}`
}
const hora = (fecha) => new Date(fecha).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' })

export default function ListaConversaciones({ onNueva, onAbrir, onCerrar }) {
  const [lista, setLista] = useState(null)

  useEffect(() => {
    let vivo = true
    fetch('/api/asistente/conversaciones').then((r) => (r.ok ? r.json() : [])).then((d) => { if (vivo) setLista(Array.isArray(d) ? d : []) }).catch(() => vivo && setLista([]))
    return () => { vivo = false }
  }, [])

  const grupos = []
  for (const c of lista ?? []) {
    const dia = diaDe(c.updatedAt)
    const g = grupos.at(-1)
    if (g && g.dia === dia) g.items.push(c)
    else grupos.push({ dia, items: [c] })
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Conversaciones con Lucas"
      style={{ position: 'absolute', inset: 0, zIndex: 20, display: 'flex', flexDirection: 'column', background: 'var(--cf-surface)' }}>
      <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 10, padding: 'max(12px, env(safe-area-inset-top)) 16px 12px', borderBottom: '1px solid var(--cf-border)', background: 'var(--cf-card)' }}>
        <p style={{ flex: 1, margin: 0, fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 20, fontWeight: 600, letterSpacing: '-.02em', color: 'var(--cf-ink)' }}>Conversaciones</p>
        <button type="button" aria-label="Cerrar" onClick={onCerrar} className="cf-pulsa"
          style={{ width: 44, height: 44, borderRadius: 12, border: '1px solid var(--cf-border)', background: 'var(--cf-card)', color: 'var(--cf-ink)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <BotonPrimario onClick={onNueva} style={{ height: 'var(--cf-h-btn-2)' }}>Nueva conversación</BotonPrimario>

        {lista === null && <p className="text-sm" style={{ color: 'var(--cf-ink-3)', margin: 0 }}>Buscando tus conversaciones…</p>}
        {lista?.length === 0 && (
          <p className="text-sm" style={{ color: 'var(--cf-ink-3)', margin: 0, lineHeight: 1.5 }}>
            Aquí quedan tus conversaciones con Lucas para retomarlas otro día, desde cualquier teléfono.
          </p>
        )}

        {grupos.map((g) => (
          <div key={g.dia}>
            <p style={{ margin: '0 0 6px', fontSize: 10, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--cf-ink-3)' }}>{rotuloDia(g.dia)}</p>
            <div className="cf-tarjeta-lucas" style={{ padding: 0, overflow: 'hidden' }}>
              {g.items.map((c, k) => (
                <button key={c.id} type="button" onClick={() => onAbrir(c.id)} className="cf-pulsa w-full text-left"
                  style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 56, padding: '10px 14px', border: 0, borderTop: k ? '1px solid var(--cf-border)' : 0, background: 'transparent', cursor: 'pointer', font: 'inherit' }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="block text-[15px] font-semibold" style={{ color: 'var(--cf-ink)', overflowWrap: 'anywhere' }}>{c.titulo}</span>
                    <span className="block text-xs" style={{ color: 'var(--cf-ink-3)' }}>{hora(c.updatedAt)}</span>
                  </span>
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--cf-ink-3)', flex: 'none' }}><path d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
