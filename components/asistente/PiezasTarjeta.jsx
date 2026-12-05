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

/** Las filas de detalle: rótulo a la izquierda, valor a la derecha, separador fino. */
export function FilasDetalle({ fields = [] }) {
  if (!fields.length) return null
  return (
    <dl style={{ margin: '12px 0 0', borderTop: '1px solid var(--cf-border)' }}>
      {fields.map((f, i) => (
        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, padding: '9px 0', borderBottom: '1px solid var(--cf-border)' }}>
          <dt className="text-sm shrink-0" style={{ color: 'var(--cf-ink-3)' }}>{f.label}</dt>
          <dd className="text-sm font-semibold text-right cf-num" style={{ margin: 0, color: 'var(--cf-ink)', overflowWrap: 'anywhere' }}>{f.value}</dd>
        </div>
      ))}
    </dl>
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
