'use client'

import { useRef, useState } from 'react'
import { useCountry } from '@/hooks/useCountry'
import { Button } from '@/components/ui/Button'
import Link from 'next/link'
import PreguntaPlataDeHoy from '@/components/cf/PreguntaPlataDeHoy'

export default function PasoConfirmar({ datosImportar, onVolver, onReiniciar, onExito }) {
  const { formatMoney } = useCountry()
  // Desde cuándo mirar lo que movió esta carga (plan 2026-12-04-capital-correcto).
  const abiertaDesde = useRef(new Date().toISOString())
  const [importando, setImportando] = useState(false)
  const [resultado, setResultado] = useState(null)
  const [error, setError] = useState('')

  const { filas, rutaId, crearRuta, noCobrarDomingos } = datosImportar

  const totalClientes = new Set(filas.map((f, i) => f.datos?.cedula || f.datos?.nombre || `fila-${i}`)).size
  const totalPrestamos = filas.filter((f) => f.datos?.tienePrestamo).length
  const totalCapital = filas.reduce((s, f) => s + (f.datos?.tienePrestamo ? (Number(f.datos?.montoPrestado) || 0) : 0), 0)

  const handleImportar = async () => {
    setImportando(true)
    setError('')
    try {
      const res = await fetch('/api/carga-masiva/importar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filas, rutaId, crearRuta, noCobrarDomingos }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Error al importar')
        return
      }
      setResultado(data.resultado)
      onExito?.()
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setImportando(false)
    }
  }

  // --- Vista de resultado ---
  if (resultado) {
    const exitoso = resultado.fallidos === 0
    return (
      <div className="space-y-4">
        <div
          className="rounded-[18px] p-5 text-center"
          style={{ background: '#141519', border: '1px solid rgba(245,197,24,0.32)' }}
        >
          <div
            className="w-14 h-14 rounded-full mx-auto flex items-center justify-center mb-3"
            style={exitoso
              ? { background: 'rgba(22,163,74,0.18)', color: '#4ADE80' }
              : { background: 'rgba(245,197,24,0.18)', color: '#F5C518' }}
          >
            {exitoso ? (
              <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
            )}
          </div>
          <h2 className="text-xl font-bold" style={{ color: '#FFFFFF' }}>
            {exitoso ? 'Importación exitosa' : 'Importación parcial'}
          </h2>
          <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.68)' }}>
            Tu cartera ya quedó lista para cobrar.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-[14px] px-3.5 py-3 text-center" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
            <p className="text-[11px] font-semibold" style={{ color: 'var(--cf-ink-3)' }}>Clientes creados</p>
            <p className="text-2xl font-bold mt-0.5 font-mono-display" style={{ color: 'var(--cf-green-dark)' }}>{resultado.clientesCreados}</p>
          </div>
          <div className="rounded-[14px] px-3.5 py-3 text-center" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
            <p className="text-[11px] font-semibold" style={{ color: 'var(--cf-ink-3)' }}>Préstamos creados</p>
            <p className="text-2xl font-bold mt-0.5 font-mono-display" style={{ color: 'var(--cf-gold-text)' }}>{resultado.prestamosCreados}</p>
          </div>
          {resultado.pagosRegistrados > 0 && (
            <div className="rounded-[14px] px-3.5 py-3 text-center" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
              <p className="text-[11px] font-semibold" style={{ color: 'var(--cf-ink-3)' }}>Abonos previos</p>
              <p className="text-xl font-bold mt-0.5 font-mono-display" style={{ color: 'var(--cf-ink)' }}>{resultado.pagosRegistrados}</p>
            </div>
          )}
          <div className="rounded-[14px] px-3.5 py-3 text-center" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
            <p className="text-[11px] font-semibold" style={{ color: 'var(--cf-ink-3)' }}>Capital importado</p>
            <p className="text-lg font-bold mt-0.5 font-mono-display" style={{ color: 'var(--cf-ink)' }}>{formatMoney(resultado.montoDesembolsado)}</p>
          </div>
        </div>

        {resultado.prestamosRepetidos > 0 && (
          <p className="text-xs text-center" style={{ color: 'var(--cf-ink-3)' }}>
            {resultado.prestamosRepetidos} {resultado.prestamosRepetidos === 1 ? 'préstamo ya estaba' : 'préstamos ya estaban'} en
            el sistema y no se {resultado.prestamosRepetidos === 1 ? 'volvió' : 'volvieron'} a crear.
          </p>
        )}

        {resultado.fallidos > 0 && (
          <div
            className="rounded-[14px] p-4"
            style={{ background: 'var(--cf-red-pill-bg)', border: '1px solid var(--cf-red-pill-border)' }}
          >
            <p className="text-sm font-bold mb-2" style={{ color: 'var(--cf-red-dark)' }}>
              {resultado.fallidos} cliente(s) no se pudieron importar
            </p>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {resultado.errores.map((e, i) => (
                <div key={i} className="text-xs" style={{ color: 'var(--cf-ink-2)' }}>
                  <strong style={{ color: 'var(--cf-ink)' }}>{e.nombre || 'Fila'}</strong>{e.cedula ? ` (${e.cedula})` : ''}: {e.error || e}
                </div>
              ))}
            </div>
          </div>
        )}

        <PreguntaPlataDeHoy desde={abiertaDesde.current} />

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onReiniciar}
            className="flex-1 h-12 rounded-[12px] text-sm font-semibold transition-colors hover:bg-[var(--cf-fill)]"
            style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', color: 'var(--cf-ink)' }}
          >
            Importar más
          </button>
          <Link
            href="/clientes"
            className="flex-1 h-12 rounded-[12px] text-sm font-bold transition-opacity hover:opacity-90 flex items-center justify-center"
            style={{ background: '#F5C518', color: '#141519' }}
          >
            Ver clientes
          </Link>
        </div>
      </div>
    )
  }

  // --- Vista de confirmación antes de importar ---
  return (
    <div className="space-y-4">
      <div
        className="rounded-[18px] p-5 text-center"
        style={{ background: '#141519', border: '1px solid rgba(245,197,24,0.32)' }}
      >
        <div
          className="w-12 h-12 rounded-[14px] mx-auto mb-3 flex items-center justify-center"
          style={{ background: 'rgba(245,197,24,0.16)', color: '#F5C518' }}
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
          </svg>
        </div>
        <h2 className="text-lg font-bold" style={{ color: '#FFFFFF' }}>Confirmar importación</h2>
        <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.72)' }}>
          Se guardarán <strong style={{ color: '#F5C518' }}>{totalClientes}</strong> {totalClientes === 1 ? 'cliente' : 'clientes'} y <strong style={{ color: '#F5C518' }}>{totalPrestamos}</strong> {totalPrestamos === 1 ? 'préstamo' : 'préstamos'} ({formatMoney(totalCapital)}).
        </p>
        <p className="text-[11px] mt-1.5" style={{ color: 'rgba(255,255,255,0.52)' }}>
          Los préstamos importados no alteran tu cierre de caja de hoy.
        </p>
      </div>

      {crearRuta && (
        <div className="rounded-[12px] px-4 py-3" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
          <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cf-ink-3)' }}>Se creará la ruta nueva</p>
          <p className="text-sm font-bold mt-0.5" style={{ color: 'var(--cf-ink)' }}>{crearRuta}</p>
        </div>
      )}

      {noCobrarDomingos && (
        <div className="rounded-[12px] px-4 py-3 text-xs font-medium" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink-2)' }}>
          No cobras los domingos: se guardará en tu configuración al importar.
        </div>
      )}

      {error && (
        <div
          className="text-sm rounded-[12px] px-4 py-3"
          style={{ background: 'var(--cf-red-pill-bg)', border: '1px solid var(--cf-red-pill-border)', color: 'var(--cf-red-dark)' }}
        >
          {error}
        </div>
      )}

      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={onVolver}
          disabled={importando}
          className="flex-1 h-12 rounded-[12px] text-sm font-semibold transition-colors hover:bg-[var(--cf-fill)] disabled:opacity-50"
          style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', color: 'var(--cf-ink)' }}
        >
          Volver a revisar
        </button>
        <Button onClick={handleImportar} loading={importando} className="flex-1 h-12">
          {importando ? 'Importando...' : 'Importar todo'}
        </Button>
      </div>
    </div>
  )
}
