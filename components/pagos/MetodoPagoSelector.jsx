'use client'

import { useState, useEffect } from 'react'
import { getPlataformaInfo, PlataformaIcon } from '@/components/ui/LogoPlataforma'

const ICON_EFECTIVO = (
  <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2" y="6" width="20" height="12" rx="2.5" />
    <circle cx="12" cy="12" r="2.8" />
    <path d="M6 12h.01M18 12h.01" />
  </svg>
)

const ICON_TRANSFER = (
  <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
    <path d="M10.5 5.5h3M12 18h.01" />
  </svg>
)

const ICON_CHECK = (
  <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 13l4 4L19 7" />
  </svg>
)

/**
 * Selector de método de pago reutilizable (línea visual 2026).
 *
 * Modo acción (cobros-hoy, rutas): `value === null` — onSelect dispara el pago directamente.
 * Modo formulario (RegistrarPago, Renovar, Nuevo préstamo, Ficha): `value` controla la selección.
 *
 * Las cuentas (Nequi, Daviplata, Bancolombia…) se despliegan inline debajo de la fila
 * principal sin saltar a otra pantalla ni ocultar «Efectivo».
 */
export default function MetodoPagoSelector({
  metodosPago = [],
  onSelect,
  disabled = false,
  value = null,
  compact = false,
}) {
  const [mostrarCuentas, setMostrarCuentas] = useState(false)
  const [ultimoMetodo, setUltimoMetodo] = useState(null)
  const [ultimoMedioId, setUltimoMedioId] = useState(null)

  const controlado = value !== null
  const metodoActivo = controlado ? value.metodoPago : ultimoMetodo
  const medioActivo = controlado ? value.metodoPagoId : ultimoMedioId

  useEffect(() => {
    if (controlado) return
    try {
      setUltimoMetodo(sessionStorage.getItem('cf-ultimo-metodo-pago'))
      setUltimoMedioId(sessionStorage.getItem('cf-ultimo-medio-id'))
    } catch {}
  }, [controlado])

  const guardarUltimo = (metodo, medioId) => {
    if (!controlado) {
      try {
        sessionStorage.setItem('cf-ultimo-metodo-pago', metodo)
        if (medioId) sessionStorage.setItem('cf-ultimo-medio-id', medioId)
      } catch {}
      setUltimoMetodo(metodo)
      setUltimoMedioId(medioId)
    }
  }

  const seleccionarEfectivo = () => {
    setMostrarCuentas(false)
    guardarUltimo('efectivo', null)
    onSelect({ metodoPago: 'efectivo', metodoPagoId: null, plataforma: null })
  }

  const seleccionarMedio = (medio) => {
    guardarUltimo('transferencia', medio.id)
    onSelect({ metodoPago: 'transferencia', metodoPagoId: medio.id, plataforma: medio.nombre })
    if (!controlado) setMostrarCuentas(false)
  }

  const tocarTransferencia = () => {
    if (metodosPago.length === 0) {
      setMostrarCuentas(false)
      guardarUltimo('transferencia', null)
      onSelect({ metodoPago: 'transferencia', metodoPagoId: null, plataforma: null })
      return
    }
    if (controlado) {
      setMostrarCuentas(true)
      // Si solo hay una cuenta (ej. Nequi) o aún no eligió ninguna, selecciona la primera al vuelo.
      if (metodosPago.length === 1 || metodoActivo !== 'transferencia') {
        const elegida = metodosPago.find((m) => m.id === medioActivo) || metodosPago[0]
        seleccionarMedio(elegida)
      }
      return
    }
    // En modo acción (calle), abrir inline las cuentas para elegir cuál recibe sin disparar por accidente.
    setMostrarCuentas((v) => !v)
  }

  const medioNombre = medioActivo && metodosPago.find((m) => m.id === medioActivo)?.nombre
  const efSeleccionado = controlado && metodoActivo === 'efectivo'
  const trSeleccionado = controlado
    ? (metodoActivo === 'transferencia' || mostrarCuentas)
    : mostrarCuentas
  const verChipsCuentas = metodosPago.length > 0 && (
    controlado ? (metodoActivo === 'transferencia' || mostrarCuentas) : mostrarCuentas
  )
  const altoFila = compact ? 48 : 54

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {/* Efectivo */}
        <button
          type="button"
          onClick={seleccionarEfectivo}
          disabled={disabled}
          aria-pressed={controlado ? efSeleccionado : undefined}
          className="transition-all active:scale-[0.98] disabled:opacity-50"
          style={{
            height: altoFila,
            padding: '0 13px',
            borderRadius: 14,
            cursor: disabled ? 'not-allowed' : 'pointer',
            font: 'inherit',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            background: efSeleccionado ? 'var(--cf-ink)' : 'var(--cf-card)',
            color: efSeleccionado ? 'var(--cf-card)' : 'var(--cf-ink)',
            border: efSeleccionado ? '1.5px solid var(--cf-ink)' : '1px solid var(--cf-border)',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
            <span style={{
              width: 30,
              height: 30,
              borderRadius: 9,
              flex: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: efSeleccionado ? 'rgba(18,161,80,.20)' : 'var(--cf-fill)',
              color: 'var(--cf-green)',
            }}>
              {ICON_EFECTIVO}
            </span>
            <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap' }}>Efectivo</span>
          </span>

          {efSeleccionado && (
            <span style={{ color: 'var(--cf-green)', display: 'inline-flex', flex: 'none' }}>
              {ICON_CHECK}
            </span>
          )}
          {!controlado && metodoActivo === 'efectivo' && (
            <span style={{
              fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 999, flex: 'none',
              background: 'var(--cf-fill)', color: 'var(--cf-ink-3)',
            }}>
              Último
            </span>
          )}
        </button>

        {/* Transferencia */}
        <button
          type="button"
          onClick={tocarTransferencia}
          disabled={disabled}
          aria-pressed={controlado ? trSeleccionado : undefined}
          aria-expanded={metodosPago.length > 0 ? verChipsCuentas : undefined}
          className="transition-all active:scale-[0.98] disabled:opacity-50"
          style={{
            height: altoFila,
            padding: '0 13px',
            borderRadius: 14,
            cursor: disabled ? 'not-allowed' : 'pointer',
            font: 'inherit',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            background: trSeleccionado ? 'var(--cf-ink)' : 'var(--cf-card)',
            color: trSeleccionado ? 'var(--cf-card)' : 'var(--cf-ink)',
            border: trSeleccionado ? '1.5px solid var(--cf-ink)' : '1px solid var(--cf-border)',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
            <span style={{
              width: 30,
              height: 30,
              borderRadius: 9,
              flex: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: trSeleccionado ? 'rgba(231,164,0,.20)' : 'var(--cf-fill)',
              color: trSeleccionado ? 'var(--cf-gold)' : 'var(--cf-ink-2)',
            }}>
              {ICON_TRANSFER}
            </span>
            <span style={{ minWidth: 0, textAlign: 'left' }}>
              <span style={{ display: 'block', fontSize: 14, fontWeight: 700, lineHeight: 1.15 }}>
                Transferencia
              </span>
              {trSeleccionado && medioNombre && (
                <span style={{
                  display: 'block', fontSize: 11, fontWeight: 600, opacity: 0.78, marginTop: 1,
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                }}>
                  {medioNombre}
                </span>
              )}
            </span>
          </span>

          {controlado && trSeleccionado && (
            <span style={{ color: 'var(--cf-gold)', display: 'inline-flex', flex: 'none' }}>
              {ICON_CHECK}
            </span>
          )}
          {!controlado && !verChipsCuentas && metodoActivo === 'transferencia' && (
            <span style={{
              fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 999, flex: 'none',
              background: 'var(--cf-fill)', color: 'var(--cf-ink-3)',
            }}>
              {medioNombre || 'Último'}
            </span>
          )}
        </button>
      </div>

      {/* Cuentas inline (Nequi, Daviplata, Bancolombia…) — cero saltos de pantalla */}
      {verChipsCuentas && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {metodosPago.map((m) => {
            const selected = controlado && metodoActivo === 'transferencia' && medioActivo === m.id
            const esUltimoAccion = !controlado && metodoActivo === 'transferencia' && medioActivo === m.id
            const platInfo = getPlataformaInfo(m.nombre)
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => seleccionarMedio(m)}
                disabled={disabled}
                aria-pressed={controlado ? selected : undefined}
                className="transition-all active:scale-[0.97] disabled:opacity-50"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  height: 40,
                  padding: '0 12px',
                  borderRadius: 12,
                  cursor: disabled ? 'not-allowed' : 'pointer',
                  font: 'inherit',
                  fontSize: 13,
                  fontWeight: 700,
                  background: selected ? 'var(--cf-ink)' : 'var(--cf-card)',
                  color: selected ? 'var(--cf-card)' : 'var(--cf-ink)',
                  border: selected
                    ? '1.5px solid var(--cf-ink)'
                    : (esUltimoAccion ? '1.5px solid var(--cf-gold)' : '1px solid var(--cf-border)'),
                }}
              >
                {platInfo ? (
                  <span style={{
                    width: 26, height: 26, borderRadius: 7, flex: 'none',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    background: '#FFFFFF', padding: 2,
                    border: selected ? 'none' : '1px solid var(--cf-hairline)',
                  }}>
                    <PlataformaIcon plataforma={m.nombre} size={20} />
                  </span>
                ) : (
                  <span style={{
                    width: 22, height: 22, borderRadius: 6, flex: 'none',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    background: selected ? 'rgba(255,255,255,.14)' : 'var(--cf-fill)',
                    color: selected ? 'var(--cf-card)' : 'var(--cf-ink-2)',
                  }}>
                    {ICON_TRANSFER}
                  </span>
                )}
                <span>{m.nombre}</span>
                {selected && (
                  <span style={{ color: 'var(--cf-gold)', display: 'inline-flex' }}>
                    {ICON_CHECK}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
