'use client'
// components/cobradores/ControlCobrador.jsx
// Control Antifraude GPS + Liquidación de Sueldo y Comisión del Cobrador (#11).
// Visible únicamente para el dueño en /cobradores/[id].

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useCountry } from '@/hooks/useCountry'
import { formatMoney } from '@/lib/i18n'
import { abrirWhatsApp, formatearTelefono } from '@/lib/whatsapp'
import {
  calcularLiquidacionCobrador,
  textoLiquidacionWhatsApp,
} from '@/lib/cobradores/auditoria-gps'
import { Toggle } from '@/components/ui/Toggle'

const PERIODOS = [
  { dias: 1, label: 'Hoy' },
  { dias: 7, label: '7 días' },
  { dias: 15, label: '15 días' },
  { dias: 30, label: '30 días' },
]

const CHIPS_COMISION = [0, 3, 5, 8, 10]

const RIESGO_UI = {
  bajo: {
    titulo: 'Sin alertas',
    bg: 'color-mix(in srgb, var(--cf-green-dark) 16%, #141519)',
    color: '#86EFAC',
    border: 'rgba(134,239,172,0.4)',
  },
  medio: {
    titulo: 'Por revisar',
    bg: 'rgba(245,197,24,0.16)',
    color: '#F5C518',
    border: 'rgba(245,197,24,0.45)',
  },
  alto: {
    titulo: 'Alerta alta',
    bg: 'rgba(220,38,38,0.22)',
    color: '#FCA5A5',
    border: 'rgba(252,165,165,0.45)',
  },
}

function claveConfigLiq(cobradorId) {
  return `cf-liq-cobrador:${cobradorId}`
}

function fmtHoraCorta(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString('es-CO', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

export default function ControlCobrador({ cobradorId, cobradorNombre = '', cobradorTelefono = '' }) {
  const { country } = useCountry()
  const fmt = useCallback((n) => formatMoney(n, country), [country])

  const [tab, setTab] = useState('gps') // 'gps' | 'liquidar'
  const [dias, setDias] = useState(7)
  const [data, setData] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [copiado, setCopiado] = useState(false)

  // Parámetros de liquidación recordados localmente por cobrador
  const [sueldoBase, setSueldoBase] = useState('0')
  const [porcentaje, setPorcentaje] = useState('5')
  const [bonoMeta, setBonoMeta] = useState('0')
  const [descontarGastos, setDescontarGastos] = useState(false)

  useEffect(() => {
    if (!cobradorId || typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(claveConfigLiq(cobradorId))
      if (!raw) return
      const cfg = JSON.parse(raw)
      if (cfg.sueldoBase != null) setSueldoBase(String(cfg.sueldoBase))
      if (cfg.porcentaje != null) setPorcentaje(String(cfg.porcentaje))
      if (cfg.bonoMeta != null) setBonoMeta(String(cfg.bonoMeta))
      if (typeof cfg.descontarGastos === 'boolean') setDescontarGastos(cfg.descontarGastos)
    } catch {}
  }, [cobradorId])

  useEffect(() => {
    if (!cobradorId || typeof window === 'undefined') return
    try {
      window.localStorage.setItem(
        claveConfigLiq(cobradorId),
        JSON.stringify({ sueldoBase, porcentaje, bonoMeta, descontarGastos }),
      )
    } catch {}
  }, [cobradorId, sueldoBase, porcentaje, bonoMeta, descontarGastos])

  const traer = useCallback(async () => {
    if (!cobradorId) return
    setCargando(true)
    setError('')
    try {
      const res = await fetch(`/api/cobradores/${cobradorId}/control?dias=${dias}`, { cache: 'no-store' })
      if (!res.ok) throw new Error('No pudimos cargar el control del cobrador.')
      setData(await res.json())
    } catch (e) {
      setError(e.message || 'Error de conexión')
    } finally {
      setCargando(false)
    }
  }, [cobradorId, dias])

  useEffect(() => {
    traer()
  }, [traer])

  const metricas = data?.metricas || { recaudado: 0, pagosCount: 0, gastosAprobados: 0 }
  const resumenGps = data?.auditoria?.resumen || {
    totalPagos: 0,
    conGps: 0,
    sinGps: 0,
    pctConGps: 100,
    lejos: 0,
    rafagas: 0,
    nivelRiesgo: 'bajo',
  }
  const alertas = data?.auditoria?.alertas || []
  const badgeRiesgo = RIESGO_UI[resumenGps.nivelRiesgo] || RIESGO_UI.bajo

  const liquidacion = useMemo(
    () =>
      calcularLiquidacionCobrador({
        recaudado: metricas.recaudado,
        gastosAprobados: metricas.gastosAprobados,
        sueldoBase: Number(String(sueldoBase).replace(/\D/g, '')) || 0,
        porcentajeComision: Number(String(porcentaje).replace(',', '.')) || 0,
        bonoMeta: Number(String(bonoMeta).replace(/\D/g, '')) || 0,
        descontarGastos,
      }),
    [metricas.recaudado, metricas.gastosAprobados, sueldoBase, porcentaje, bonoMeta, descontarGastos],
  )

  const periodoLabel = PERIODOS.find((p) => p.dias === dias)?.label || `${dias} días`
  const nombreReal = data?.cobrador?.nombre || cobradorNombre || 'Cobrador'
  const telReal = data?.cobrador?.telefono || cobradorTelefono || ''

  const textoLiq = useMemo(
    () =>
      textoLiquidacionWhatsApp({
        cobradorNombre: nombreReal,
        periodoLabel: dias === 1 ? 'Hoy' : `Últimos ${dias} días`,
        liquidacion,
        orgNombre: data?.orgNombre || '',
        country,
      }),
    [nombreReal, dias, liquidacion, data?.orgNombre, country],
  )

  const enviarWhatsAppLiq = () => {
    const tel = formatearTelefono(telReal, country)
    if (!tel) return
    abrirWhatsApp(`https://wa.me/${tel}?text=${encodeURIComponent(textoLiq)}`)
  }

  const copiarLiq = async () => {
    try {
      await navigator.clipboard.writeText(textoLiq)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {}
  }

  return (
    <section
      data-control-cobrador="1"
      className="p-5 space-y-4"
      style={{
        borderRadius: 20,
        background: 'var(--cf-card)',
        border: '1px solid var(--cf-border)',
      }}
    >
      {/* Cabecera + selector de período */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.1em]" style={{ color: 'var(--cf-ink-3)' }}>
            Control del dueño
          </p>
          <h3
            className="text-[18px] font-bold leading-tight mt-0.5"
            style={{ color: 'var(--cf-ink)', fontFamily: 'var(--font-space-grotesk), system-ui' }}
          >
            Antifraude GPS y liquidación
          </h3>
        </div>

        <div className="flex items-center gap-1 p-1" style={{ borderRadius: 12, background: 'var(--cf-fill)' }}>
          {PERIODOS.map((p) => {
            const activo = dias === p.dias
            return (
              <button
                key={p.dias}
                type="button"
                onClick={() => setDias(p.dias)}
                className="px-2.5 h-8 text-[12px] font-bold transition-all cursor-pointer"
                style={activo
                  ? { borderRadius: 9, background: '#141519', color: '#F5C518', border: '1px solid rgba(245,197,24,0.42)' }
                  : { borderRadius: 9, background: 'transparent', color: 'var(--cf-ink-2)', border: '1px solid transparent' }
                }
              >
                {p.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Pestañas GPS | Liquidación */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'gps'}
          onClick={() => setTab('gps')}
          className="h-10 px-3 text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          style={tab === 'gps'
            ? { borderRadius: 12, background: '#141519', color: '#FFFFFF', border: '1px solid rgba(245,197,24,0.4)' }
            : { borderRadius: 12, background: 'var(--cf-fill)', color: 'var(--cf-ink-2)', border: '1px solid var(--cf-border)' }
          }
        >
          <span>Control GPS</span>
          <span
            className="px-1.5 py-0.5 text-[11px] font-extrabold cf-num"
            style={tab === 'gps'
              ? { borderRadius: 999, background: 'rgba(245,197,24,0.2)', color: '#F5C518' }
              : { borderRadius: 999, background: 'var(--cf-card)', color: 'var(--cf-ink-2)' }
            }
          >
            {alertas.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'liquidar'}
          onClick={() => setTab('liquidar')}
          className="h-10 px-3 text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          style={tab === 'liquidar'
            ? { borderRadius: 12, background: '#141519', color: '#FFFFFF', border: '1px solid rgba(245,197,24,0.4)' }
            : { borderRadius: 12, background: 'var(--cf-fill)', color: 'var(--cf-ink-2)', border: '1px solid var(--cf-border)' }
          }
        >
          <span>Liquidar sueldo</span>
        </button>
      </div>

      {error && (
        <p className="text-[13px]" style={{ color: 'var(--cf-red-dark)' }}>{error}</p>
      )}

      {cargando ? (
        <div className="h-32 animate-pulse" style={{ borderRadius: 16, background: 'var(--cf-fill)' }} />
      ) : tab === 'gps' ? (
        /* ── TAB 1: ANTIFRAUDE GPS ─────────────────────────────────────── */
        <div data-panel-gps="1" className="space-y-3">
          {/* Resumen Obsidiana & Oro */}
          <div
            className="p-4"
            style={{
              borderRadius: 16,
              background: '#141519',
              color: '#FFFFFF',
              border: '1px solid rgba(245,197,24,0.28)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.1em]" style={{ color: '#9DA2B0' }}>
                Auditoría · {periodoLabel}
              </span>
              <span
                className="px-2.5 py-0.5 text-[11px] font-bold"
                style={{
                  borderRadius: 999,
                  background: badgeRiesgo.bg,
                  color: badgeRiesgo.color,
                  border: `1px solid ${badgeRiesgo.border}`,
                }}
              >
                {badgeRiesgo.titulo}
              </span>
            </div>

            <div className="mt-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              <div className="p-2.5" style={{ borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}>
                <p className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: '#9DA2B0' }}>Con GPS</p>
                <p className="text-[18px] font-bold cf-num mt-0.5" style={{ color: '#FFFFFF' }}>
                  {resumenGps.conGps}/{resumenGps.totalPagos}
                </p>
              </div>
              <div className="p-2.5" style={{ borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}>
                <p className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: '#9DA2B0' }}>Lejos (&gt;400m)</p>
                <p
                  className="text-[18px] font-bold cf-num mt-0.5"
                  style={{ color: resumenGps.lejos > 0 ? '#F5C518' : '#FFFFFF' }}
                >
                  {resumenGps.lejos}
                </p>
              </div>
              <div className="p-2.5" style={{ borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}>
                <p className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: '#9DA2B0' }}>Ráfagas</p>
                <p
                  className="text-[18px] font-bold cf-num mt-0.5"
                  style={{ color: resumenGps.rafagas > 0 ? '#FCA5A5' : '#FFFFFF' }}
                >
                  {resumenGps.rafagas}
                </p>
              </div>
            </div>
          </div>

          {alertas.length === 0 ? (
            <div
              className="p-4 text-center"
              style={{ borderRadius: 14, background: 'var(--cf-fill)', border: '1px solid var(--cf-border)' }}
            >
              <p className="text-[14px] font-bold" style={{ color: 'var(--cf-ink)' }}>
                {resumenGps.totalPagos === 0
                  ? `Sin cobros registrados en ${periodoLabel.toLowerCase()}`
                  : 'Todo se ve normal en este período'}
              </p>
              <p className="text-[12px] mt-1" style={{ color: 'var(--cf-ink-3)' }}>
                {resumenGps.totalPagos === 0
                  ? 'Cuando el cobrador registre pagos, aquí verás si alguno se marcó lejos del cliente o en ráfaga.'
                  : 'Ningún cobro superó los 400 metros del cliente ni se registró en lote sospechoso.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {alertas.map((a) => {
                const esAlta = a.severidad === 'alta'
                return (
                  <div
                    key={a.id}
                    data-alerta-gps="1"
                    className="p-3.5 flex items-start justify-between gap-3"
                    style={{
                      borderRadius: 14,
                      background: 'var(--cf-fill)',
                      border: esAlta
                        ? '1px solid color-mix(in srgb, var(--cf-red-dark) 35%, var(--cf-border))'
                        : '1px solid var(--cf-border)',
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-bold leading-snug" style={{ color: esAlta ? 'var(--cf-red-dark)' : 'var(--cf-ink)' }}>
                        {a.titulo}
                      </p>
                      <p className="text-[12px] mt-0.5 leading-snug" style={{ color: 'var(--cf-ink-2)' }}>
                        {a.detalle}
                      </p>
                      {a.fechaPago && (
                        <p className="text-[11px] mt-1" style={{ color: 'var(--cf-ink-3)' }}>
                          {fmtHoraCorta(a.fechaPago)}
                        </p>
                      )}
                    </div>

                    {a.latitud != null && a.longitud != null && (
                      <a
                        href={`https://maps.google.com/?q=${a.latitud},${a.longitud}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 px-2.5 h-8 inline-flex items-center text-[11px] font-bold"
                        style={{
                          borderRadius: 8,
                          background: '#141519',
                          color: '#F5C518',
                          textDecoration: 'none',
                        }}
                      >
                        Ver mapa
                      </a>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        /* ── TAB 2: LIQUIDACIÓN DE SUELDO Y COMISIÓN ───────────────────── */
        <div data-panel-liquidar="1" className="space-y-4">
          <div
            className="p-3.5 flex items-center justify-between gap-3"
            style={{ borderRadius: 14, background: 'var(--cf-fill)', border: '1px solid var(--cf-border)' }}
          >
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cf-ink-3)' }}>
                Recaudado ({periodoLabel})
              </p>
              <p className="text-[20px] font-bold cf-num" style={{ color: 'var(--cf-ink)' }}>
                {fmt(metricas.recaudado)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[12px] font-semibold cf-num" style={{ color: 'var(--cf-ink-2)' }}>
                {metricas.pagosCount} {metricas.pagosCount === 1 ? 'cobro' : 'cobros'}
              </p>
              <p className="text-[11px] cf-num" style={{ color: 'var(--cf-ink-3)' }}>
                Gastos aprobados: {fmt(metricas.gastosAprobados)}
              </p>
            </div>
          </div>

          {/* % de comisión */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--cf-ink-3)' }}>
                Comisión sobre lo cobrado (%)
              </label>
              <span className="text-[12px] font-bold cf-num" style={{ color: 'var(--cf-gold-dark)' }}>
                {fmt(liquidacion.comision)}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CHIPS_COMISION.map((v) => {
                const activa = Number(porcentaje) === v
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setPorcentaje(String(v))}
                    className="h-9 px-3 text-[12px] font-bold transition-all cursor-pointer"
                    style={activa
                      ? { borderRadius: 10, background: '#141519', color: '#F5C518', border: '1px solid rgba(245,197,24,0.45)' }
                      : { borderRadius: 10, background: 'var(--cf-card)', color: 'var(--cf-ink-2)', border: '1px solid var(--cf-border-strong)' }
                    }
                  >
                    {v}%
                  </button>
                )
              })}
              <input
                type="text"
                inputMode="decimal"
                aria-label="Porcentaje personalizado"
                value={porcentaje}
                onChange={(e) => setPorcentaje(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 5))}
                className="w-16 h-9 px-2.5 text-[13px] font-bold text-center cf-num"
                style={{
                  borderRadius: 10,
                  background: 'var(--cf-fill)',
                  color: 'var(--cf-ink)',
                  border: '1px solid var(--cf-border-strong)',
                }}
              />
            </div>
          </div>

          {/* Sueldo base y bono */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--cf-ink-2)' }}>
                Sueldo base
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={sueldoBase}
                onChange={(e) => setSueldoBase(e.target.value.replace(/\D/g, ''))}
                placeholder="0"
                className="w-full h-11 px-3 text-[15px] font-bold cf-num"
                style={{
                  borderRadius: 12,
                  background: 'var(--cf-fill)',
                  color: 'var(--cf-ink)',
                  border: '1px solid var(--cf-border-strong)',
                }}
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--cf-ink-2)' }}>
                Bono / meta
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={bonoMeta}
                onChange={(e) => setBonoMeta(e.target.value.replace(/\D/g, ''))}
                placeholder="0"
                className="w-full h-11 px-3 text-[15px] font-bold cf-num"
                style={{
                  borderRadius: 12,
                  background: 'var(--cf-fill)',
                  color: 'var(--cf-ink)',
                  border: '1px solid var(--cf-border-strong)',
                }}
              />
            </div>
          </div>

          <div
            className="p-3 flex items-center justify-between gap-3"
            style={{ borderRadius: 12, background: 'var(--cf-fill)', border: '1px solid var(--cf-border)' }}
          >
            <div className="min-w-0">
              <p className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink)' }}>
                Descontar gastos aprobados
              </p>
              <p className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>
                {fmt(metricas.gastosAprobados)} en este período
              </p>
            </div>
            <Toggle size="sm" checked={descontarGastos} onChange={setDescontarGastos} />
          </div>

          {/* Tarjeta Obsidiana & Oro del total a pagar */}
          <div
            className="p-4"
            style={{
              borderRadius: 16,
              background: '#141519',
              color: '#FFFFFF',
              border: '1px solid rgba(245,197,24,0.35)',
            }}
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color: '#F5C518' }}>
              Total a pagar · {periodoLabel}
            </p>
            <p
              className="text-[28px] font-bold cf-num mt-1 leading-tight"
              style={{ color: '#FFFFFF', fontFamily: 'var(--font-space-grotesk), system-ui' }}
            >
              {fmt(liquidacion.totalAPagar)}
            </p>
            <p className="text-[12px] mt-1" style={{ color: '#B4B8C4' }}>
              Base {fmt(liquidacion.sueldoBase)} + Comisión {fmt(liquidacion.comision)}
              {liquidacion.bonoMeta > 0 ? ` + Bono ${fmt(liquidacion.bonoMeta)}` : ''}
              {liquidacion.descuentoGastos > 0 ? ` − Gastos ${fmt(liquidacion.descuentoGastos)}` : ''}
            </p>

            <div className="mt-3.5" style={{ display: 'grid', gridTemplateColumns: telReal ? '1.5fr 1fr' : '1fr', gap: 8 }}>
              {telReal && (
                <button
                  type="button"
                  onClick={enviarWhatsAppLiq}
                  className="h-10 px-3 text-[13px] font-bold cursor-pointer"
                  style={{ borderRadius: 10, background: '#F5C518', color: '#141519' }}
                >
                  Enviar por WhatsApp
                </button>
              )}
              <button
                type="button"
                onClick={copiarLiq}
                className="h-10 px-3 text-[13px] font-semibold cursor-pointer"
                style={{
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.08)',
                  color: '#FFFFFF',
                  border: '1px solid rgba(255,255,255,0.16)',
                }}
              >
                {copiado ? 'Copiado' : 'Copiar resumen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
