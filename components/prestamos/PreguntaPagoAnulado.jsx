'use client'

/* ══ ¿ESTE PAGO REEMPLAZA AL QUE ANULASTE? (14 dic 2026) ══════════════════════
   Anular un cobro de un día cerrado no lo quita del capital. Si se registra de
   nuevo —para cambiarle el tipo, por ejemplo— la plata entraba dos veces (Simón
   pintura, Prestamos juan). Si es el mismo pago, vuelve a la fecha del anulado
   y no se cuenta otra vez. Ver lib/dinero/reemplazo-anulado.js. */
export default function PreguntaPagoAnulado({ anulado, reemplaza, onResponder, formatMoney }) {
  if (!anulado) return null
  const boton = (activo) => ({
    background: activo ? 'var(--cf-ink)' : 'var(--cf-card)',
    color: activo ? 'var(--cf-card)' : 'var(--cf-ink)',
    border: '1px solid var(--cf-border)',
  })
  return (
    <div className="rounded-[12px] px-4 py-3 space-y-2"
      style={{ background: 'var(--cf-gold-bg)', border: '1px solid var(--cf-gold-border)' }}>
      <p className="text-sm font-semibold" style={{ color: 'var(--cf-ink)' }}>
        Anulaste un pago de {formatMoney(anulado.monto)}{anulado.delDia ? ` del ${anulado.delDia}` : ''}. ¿Este es el mismo pago?
      </p>
      <p className="text-[12px] leading-snug" style={{ color: 'var(--cf-ink-2)' }}>
        Esa plata ya entró aquel día y sigue contada. Si es el mismo, se anota con aquella fecha y no se cuenta dos veces.
      </p>
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" onClick={() => onResponder(true)} className="rounded-[10px] px-3 py-2 text-[13px] font-semibold" style={boton(reemplaza === true)}>
          Sí, es el mismo pago
        </button>
        <button type="button" onClick={() => onResponder(false)} className="rounded-[10px] px-3 py-2 text-[13px] font-semibold" style={boton(reemplaza === false)}>
          No, es un pago nuevo
        </button>
      </div>
    </div>
  )
}
