'use client'
/* ══ LOS BOTONES BAJO LA PREGUNTA DE LUCAS ════════════════════════════════════
 *
 * Carlos, 5 dic 2026: «¿le puede dar como unas tarjetas o unos botones para que
 * seleccione el modo de interés?». Tocar uno le contesta a Lucas con ese texto,
 * como si se hubiera escrito (`responde`).
 *
 * Solo los del ÚLTIMO mensaje se pueden tocar: los de una pregunta ya
 * contestada se quedan como registro, apagados, para que nadie conteste dos
 * veces la misma cosa.
 * Spec 2026-12-05-lucas-opciones-y-fichas-design, Task 18.
 */
export default function OpcionesLucas({ opciones = [], activas = true, onElegir }) {
  if (!opciones.length) return null
  return (
    <div role="group" aria-label="Opciones para contestar"
      style={{ display: 'flex', flexDirection: 'column', gap: 6, opacity: activas ? 1 : 0.55 }}>
      {opciones.map((o, k) => (
        <button key={k} type="button" disabled={!activas} onClick={() => onElegir?.(o)}
          className={activas ? 'cf-pulsa' : undefined}
          style={{
            display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left',
            minHeight: 48, padding: '10px 14px', borderRadius: 14, font: 'inherit',
            background: 'var(--cf-card)', border: '1.5px solid var(--cf-border-strong)',
            cursor: activas ? 'pointer' : 'default', color: 'var(--cf-ink)',
          }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="block text-[15px] font-semibold" style={{ lineHeight: 1.3 }}>{o.texto}</span>
            {o.detalle && <span className="block text-xs" style={{ color: 'var(--cf-ink-3)', marginTop: 2, overflowWrap: 'anywhere' }}>{o.detalle}</span>}
          </span>
          {activas && (
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--cf-ink-3)', flex: 'none' }}>
              <path d="m8.25 4.5 7.5 7.5-7.5 7.5" />
            </svg>
          )}
        </button>
      ))}
    </div>
  )
}
