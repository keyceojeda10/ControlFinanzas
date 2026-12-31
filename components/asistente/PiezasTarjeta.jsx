'use client'
/* ══ LAS PIEZAS DE LAS TARJETAS DE LUCAS ══════════════════════════════════════
 *
 * Carlos, 5 dic 2026, al ver las capturas: «se ven muy raras las interfaces
 * dentro del chat… sobre todo las burbujas y las que tienen funciones».
 * Lo raro, medido en la captura: la tarjeta iba sobre gris con borde teñido
 * (DESIGN.md · 4 dice superficie BLANCA, el estado en el acento), todo en letra
 * de 12 px gris, y el monto —lo único que importa al confirmar— perdido en una
 * fila más. Aquí: el monto como cifra principal y el resto en filas legibles.
 * Plan 2026-12-04-lucas-super-empleado, Task 17.
 */

const ETIQUETAS_MONTO = ['Monto', 'Valor', 'Monto prestado', 'Lo que se le presta', 'Préstamo']

/** La cifra que se confirma: la fila de monto, o la primera en pesos. */
export function cifraPrincipal(fields = []) {
  const i = fields.findIndex((f) => ETIQUETAS_MONTO.includes(f?.label) && /\$/.test(String(f?.value ?? '')))
  const k = i >= 0 ? i : fields.findIndex((f) => /^\s*\$/.test(String(f?.value ?? '')))
  if (k < 0) return { cifra: null, resto: fields }
  return { cifra: fields[k], resto: fields.filter((_, j) => j !== k) }
}

/** Las filas de detalle: rótulo a la izquierda, valor a la derecha, separador fino.
 *  Si una fila trae «Antes → Después» (cuadre de cuentas), tacha el valor viejo y
 *  resalta el nuevo en verde/dorado; la nota de tranquilidad va en píldora verde. */
export function FilasDetalle({ fields = [] }) {
  if (!fields.length) return null
  const destacado = fields.find((f) => f.label === 'Disponible total' && /→/.test(String(f.value ?? '')))
  const selloSeguro = fields.find((f) => f.label === 'Préstamos y ganancias')
  const normales = fields.filter((f) => f !== destacado && f !== selloSeguro)

  const partirFlecha = (v) => {
    const m = /^(.+?)\s*→\s*(.+)$/.exec(String(v ?? ''))
    return m ? { antes: m[1].trim(), despues: m[2].trim() } : null
  }
  const parDest = destacado ? partirFlecha(destacado.value) : null

  return (
    <div style={{ marginTop: 12 }}>
      {parDest && (
        <div
          data-cuadre-total="1"
          style={{
            background: 'var(--cf-surface)',
            border: '1px solid var(--cf-border)',
            borderRadius: 12,
            padding: '10px 12px',
            marginBottom: 8,
          }}
        >
          <span style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--cf-ink-3)' }}>
            {destacado.label}
          </span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginTop: 3 }}>
            <span className="cf-num" style={{ fontSize: 13, color: 'var(--cf-ink-4)', textDecoration: 'line-through' }}>
              {parDest.antes}
            </span>
            <span className="cf-fig cf-num" style={{ fontSize: 21, fontWeight: 700, color: 'var(--cf-gold-dark)' }}>
              {parDest.despues}
            </span>
          </div>
        </div>
      )}

      {normales.length > 0 && (
        <dl style={{ margin: 0, borderTop: '1px solid var(--cf-border)' }}>
          {normales.map((f, i) => {
            const par = partirFlecha(f.value)
            return (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, padding: '9px 0', borderBottom: '1px solid var(--cf-border)' }}>
                <dt className="text-sm shrink-0" style={{ color: 'var(--cf-ink-3)' }}>{f.label}</dt>
                <dd className="text-sm font-semibold text-right cf-num" style={{ margin: 0, color: 'var(--cf-ink)', overflowWrap: 'anywhere' }}>
                  {par ? (
                    <>
                      <span style={{ color: 'var(--cf-ink-4)', textDecoration: 'line-through', fontWeight: 500, fontSize: 12, marginRight: 6 }}>{par.antes}</span>
                      <span style={{ color: 'var(--cf-green-dark)', fontWeight: 700 }}>{par.despues}</span>
                    </>
                  ) : f.value}
                </dd>
              </div>
            )
          })}
        </dl>
      )}

      {selloSeguro && (
        <div
          data-cuadre-seguro="1"
          style={{
            marginTop: 10,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 10px',
            borderRadius: 10,
            background: 'var(--cf-green-pill-bg)',
            border: '1px solid var(--cf-green-pill-border)',
            color: 'var(--cf-green-dark)',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
          </svg>
          Préstamos, pagos y ganancias quedan intactos
        </div>
      )}
    </div>
  )
}

/** El monto grande de la tarjeta. */
export function CifraTarjeta({ cifra }) {
  if (!cifra) return null
  return (
    <div style={{ marginTop: 10 }}>
      <p className="cf-fig" style={{ margin: 0, fontSize: 26, lineHeight: 1, letterSpacing: '-.03em', color: 'var(--cf-ink)' }}>{cifra.value}</p>
      <p className="text-xs" style={{ margin: '2px 0 0', color: 'var(--cf-ink-3)' }}>{cifra.label}</p>
    </div>
  )
}
