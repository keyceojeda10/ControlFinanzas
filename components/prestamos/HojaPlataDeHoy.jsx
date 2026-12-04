'use client'

/* ══ «ANTES DE ESTE PRÉSTAMO, ¿CUÁNTA PLATA TENÍAS?» ═════════════════════════
 *
 * Carlos, 4 dic 2026: «No sé si es correcto pedir el capital inicial
 * literalmente al inicio o en qué fase». Se pide aquí, al entregar el primer
 * préstamo nuevo: es el único momento en que hace falta (va a salir plata) y
 * el momento en que la persona lo sabe. Lo que pasó antes —el cuaderno entero—
 * queda dentro de la cifra, y este préstamo resta de ella.
 *
 * No bloquea: «Ahora no» entrega igual, y el Inicio pregunta después. Si lo
 * que dice no alcanza, se avisa sin trabar: pudo meter plata de otro lado.
 * Plan 2026-12-04-capital-correcto. */
import { useState } from 'react'
import { useCountry } from '@/hooks/useCountry'
import HojaInferior from '@/components/cf/HojaInferior'
import { BotonPrimario, AyudaCampo, Aviso } from '@/components/cf/primitivos'
import CuentasDePlata from '@/components/cf/CuentasDePlata'
import { filasConSaldo, loQueDiceConLoQueHay, totalDicho } from '@/lib/dinero/plata-de-hoy-filas'

const filasIniciales = (cuentaDesembolso, saldos) => {
  // El efectivo y las cuentas que ya tienen plata (quedan en blanco = siguen igual).
  const filas = filasConSaldo(saldos)
  // La cuenta de la que sale el préstamo viene abierta: sin ella, esa cuenta
  // quedaba en «faltan» al entregar por Nequi.
  if (cuentaDesembolso?.metodoPago === 'transferencia' && cuentaDesembolso.metodoPagoId && !filas.some((f) => f.cuenta === cuentaDesembolso.metodoPagoId)) {
    filas.push({ cuenta: cuentaDesembolso.metodoPagoId, monto: '' })
  }
  return filas
}

export default function HojaPlataDeHoy({ abierta, monto, entrega, cuentaDesembolso, metodosPago = [], saldos = [], onEntregar, onAhoraNo, onCerrar }) {
  const { formatMoney, country: pais } = useCountry()
  const [filas, setFilas] = useState(() => filasIniciales(cuentaDesembolso, saldos))
  const [error, setError] = useState('')
  const dice = loQueDiceConLoQueHay(filas, saldos)
  const total = totalDicho(filas, saldos)
  const noAlcanza = !!dice && total < entrega

  const entregar = () => {
    if (!dice || dice.some((f) => !Number.isFinite(f.monto) || f.monto < 0)) {
      setError('Escribe cuánta plata tenías. Si no tenías nada, escribe 0.')
      return
    }
    onEntregar(dice)
  }

  return (
    <HojaInferior
      abierta={abierta}
      onCerrar={onCerrar}
      titulo={`Vas a entregar ${formatMoney(monto)}`}
      accion={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%' }}>
          <BotonPrimario onClick={entregar} style={{ width: '100%' }}>{`Entregar ${formatMoney(entrega)}`}</BotonPrimario>
          <button type="button" onClick={onAhoraNo}
            style={{ height: 44, border: 0, background: 'none', cursor: 'pointer', font: 'inherit', fontSize: 15, fontWeight: 600, color: 'var(--cf-ink-3)' }}>Ahora no</button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 8 }}>
        <div>
          <p style={{ margin: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.35, color: 'var(--cf-ink)' }}>Antes de este préstamo, ¿cuánta plata tenías para prestar?</p>
          <AyudaCampo>En efectivo y en tus cuentas. Lo que ya está en la calle lo suma el sistema.</AyudaCampo>
        </div>

        <CuentasDePlata filas={filas} onChange={(f) => { setFilas(f); setError('') }} metodos={metodosPago} pais={pais} saldos={saldos} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '14px 16px', borderRadius: 'var(--cf-r-card-sm)', background: 'var(--cf-fill)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14, color: 'var(--cf-ink-2)' }}>
            <span>Tenías</span>
            <span className="cf-num" style={{ fontWeight: 700, color: 'var(--cf-ink)' }}>{formatMoney(total)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14, color: 'var(--cf-ink-2)' }}>
            <span>Te queda después de entregar</span>
            <span className="cf-num" style={{ fontWeight: 700, color: noAlcanza ? 'var(--cf-red-dark)' : 'var(--cf-ink)' }}>{formatMoney(total - entrega)}</span>
          </div>
        </div>

        {noAlcanza && (
          <Aviso tono="rojo">{`Con ${formatMoney(total)} no te alcanza para ${formatMoney(entrega)}. ¿Lo corriges?`}</Aviso>
        )}
        {error && <Aviso tono="rojo">{error}</Aviso>}
      </div>
    </HojaInferior>
  )
}
