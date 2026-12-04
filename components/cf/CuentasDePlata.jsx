'use client'

/* ══ CUÁNTA PLATA HAY EN CADA CUENTA ══════════════════════════════════════════
 *
 * Las filas que usan «¿Cuánta plata tienes hoy?» (Inicio y cargas) y la hoja al
 * entregar el primer préstamo nuevo. El efectivo viene puesto; las demás
 * cuentas del negocio salen con «+ Otra cuenta». Plan 2026-12-04-capital-correcto.
 *
 * `filas`: [{ cuenta: 'efectivo' | <MetodoPago.id>, monto: string }].
 * `saldos`: [{ key, neto }] de la ruta; una fila en blanco con saldo dice cuánto
 * tiene y que en blanco se queda así (`loQueDiceConLoQueHay`). */
import { useState } from 'react'
import MoneyInput from '@/components/ui/MoneyInput'
import { formatMoney } from '@/lib/i18n'

/** «¿Quisiste decir $500.000?»: una cifra de más de cero y menos de $10.000 no
 *  es plata para prestar; casi siempre son miles escritos sin los ceros. */
export const pareceEnMiles = (monto) => {
  const n = Number(monto)
  return Number.isFinite(n) && n > 0 && n < 10000
}

export const totalDe = (filas) => filas.reduce((a, f) => a + (Number(f.monto) || 0), 0)

export default function CuentasDePlata({ filas, onChange, metodos = [], pais, saldos = [] }) {
  const [eligiendo, setEligiendo] = useState(false)
  const nombreDe = (cuenta) => cuenta === 'efectivo' ? 'Efectivo' : (metodos.find((m) => m.id === cuenta)?.nombre ?? 'Cuenta')
  const quedan = metodos.filter((m) => !filas.some((f) => f.cuenta === m.id))
  const saldoDe = (cuenta) => Math.round(Number((saldos ?? []).find((c) => c.key === cuenta)?.neto) || 0)
  const cambiar = (i, monto) => onChange(filas.map((f, j) => (j === i ? { ...f, monto } : f)))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {filas.map((f, i) => (
        <div key={f.cuenta}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: '0 0 96px', fontSize: 14, fontWeight: 600, color: 'var(--cf-ink-2)', overflowWrap: 'anywhere' }}>{nombreDe(f.cuenta)}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <MoneyInput value={f.monto} onChange={(e) => cambiar(i, e.target.value)} placeholder={saldoDe(f.cuenta) > 0 ? saldoDe(f.cuenta).toLocaleString('es-CO') : '0'} aria-label={`Plata en ${nombreDe(f.cuenta)}`} />
            </div>
          </div>
          {(() => {
            const saldo = saldoDe(f.cuenta)
            return saldo > 0 && String(f.monto).trim() === '' && (
              <p style={{ margin: '4px 0 0 106px', fontSize: 13, color: 'var(--cf-ink-3)' }}>{`Hoy tiene ${formatMoney(saldo, pais)}. Si está bien, déjala en blanco.`}</p>
            )
          })()}
          {pareceEnMiles(f.monto) && (
            <button type="button" onClick={() => cambiar(i, String(Number(f.monto) * 1000))}
              style={{ marginTop: 6, background: 'none', border: 0, padding: 0, fontSize: 13, color: 'var(--cf-blue)', textDecoration: 'underline', cursor: 'pointer' }}>
              ¿Quisiste decir {formatMoney(Number(f.monto) * 1000, pais)}?
            </button>
          )}
        </div>
      ))}

      {quedan.length > 0 && !eligiendo && (
        <button type="button" onClick={() => setEligiendo(true)}
          style={{ alignSelf: 'flex-start', background: 'none', border: 0, padding: '4px 0', fontSize: 14, fontWeight: 600, color: 'var(--cf-ink-2)', cursor: 'pointer' }}>+ Otra cuenta</button>
      )}
      {eligiendo && (
        <div role="group" aria-label="Elige la cuenta" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {quedan.map((m) => (
            <button key={m.id} type="button"
              onClick={() => { onChange([...filas, { cuenta: m.id, monto: '' }]); setEligiendo(false) }}
              style={{ height: 36, padding: '0 14px', borderRadius: 'var(--cf-r-control)', border: '1px solid var(--cf-border)', background: 'var(--cf-fill)', fontSize: 14, color: 'var(--cf-ink)', cursor: 'pointer' }}>
              {m.nombre}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
