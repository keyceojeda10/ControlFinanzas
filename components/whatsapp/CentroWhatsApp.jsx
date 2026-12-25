'use client'
// components/whatsapp/CentroWhatsApp.jsx
// Centro de Cobro WhatsApp (#10):
//   - Progreso diario Obsidiana & Oro + Modo Ráfaga («Enviar al siguiente»)
//   - 3 colas automáticas: Hoy, Mora (escalado suave/firme/crítica) y Renovar
//   - Reutiliza lib/whatsapp-plantillas.js y abre <HojaWhatsApp> para editar cualquier mensaje
//   - Tarjeta Add-on Automático 8:00 AM (registra interés real en Evento)

import { useCallback, useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { useAuth } from '@/hooks/useAuth'
import { useCountry } from '@/hooks/useCountry'
import { formatMoney } from '@/lib/i18n'
import { abrirWhatsApp } from '@/lib/whatsapp'
import { sincronizarPlantillasDesdeDB } from '@/lib/whatsapp-plantillas'
import {
  construirMensajeCola,
  fechaHoyBogota,
  leerEnviadosHoy,
  marcarEnviadoHoy,
} from '@/lib/whatsapp/cola'
import { Toggle } from '@/components/ui/Toggle'

const HojaWhatsApp = dynamic(() => import('@/components/whatsapp/HojaWhatsApp'), {
  ssr: false,
})

const REGLAS_AUTO = [
  {
    id: 'recordatorio_8am',
    titulo: 'Recordatorio diario 8:00 AM',
    desc: 'Cuota exacta + enlace a tarjeta digital',
  },
  {
    id: 'recibo_pago',
    titulo: 'Recibo automático al cobrar',
    desc: 'Sale al instante cuando se registra el abono',
  },
  {
    id: 'mora_escalada',
    titulo: 'Escalado suave día 1 y día 3 de mora',
    desc: 'Reduce atrasos sin desgastar la relación',
  },
]

const BADGE_ESTILO = {
  hoy: { background: 'var(--cf-gold-tint-2)', color: 'var(--cf-gold-text-2)', border: '1px solid var(--cf-gold-border)' },
  suave: { background: 'color-mix(in srgb, #EA580C 12%, var(--cf-card))', color: '#C2410C', border: '1px solid color-mix(in srgb, #EA580C 28%, transparent)' },
  firme: { background: 'color-mix(in srgb, var(--cf-red-dark) 12%, var(--cf-card))', color: 'var(--cf-red-dark)', border: '1px solid color-mix(in srgb, var(--cf-red-dark) 28%, transparent)' },
  critica: { background: 'var(--cf-red-dark)', color: '#FFFFFF', border: '1px solid var(--cf-red-dark)' },
  renovar: { background: 'color-mix(in srgb, var(--cf-green-dark) 12%, var(--cf-card))', color: 'var(--cf-green-dark)', border: '1px solid color-mix(in srgb, var(--cf-green-dark) 28%, transparent)' },
  enviado: { background: 'color-mix(in srgb, var(--cf-green-dark) 12%, var(--cf-card))', color: 'var(--cf-green-dark)', border: '1px solid color-mix(in srgb, var(--cf-green-dark) 28%, transparent)' },
}

export default function CentroWhatsApp() {
  const { session, esOwner } = useAuth()
  const { country } = useCountry()
  const orgId = session?.user?.organizationId || null
  const fmt = useCallback((n) => formatMoney(n, country), [country])

  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('hoy')
  const [enviados, setEnviados] = useState({})
  const [editando, setEditando] = useState(null)

  const [reglasAuto, setReglasAuto] = useState({
    recordatorio_8am: true,
    recibo_pago: true,
    mora_escalada: true,
  })
  const [interesRegistrado, setInteresRegistrado] = useState(false)
  const [enviandoInteres, setEnviandoInteres] = useState(false)

  const traer = useCallback(async () => {
    setCargando(true)
    setError('')
    try {
      const res = await fetch('/api/whatsapp/cola', { cache: 'no-store' })
      if (!res.ok) throw new Error('No pudimos cargar tu cola de mensajes.')
      const json = await res.json()
      setDatos(json)
      setInteresRegistrado(Boolean(json.interesAutoRegistrado))

      // Si hoy no hay cuotas pero sí hay mora o renovaciones, abrir en la primera cola con gente.
      if ((json.hoy?.length ?? 0) === 0) {
        if ((json.mora?.length ?? 0) > 0) setTab('mora')
        else if ((json.renovar?.length ?? 0) > 0) setTab('renovar')
      }
    } catch (e) {
      setError(e.message || 'Error de conexión')
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    traer()
  }, [traer])

  useEffect(() => {
    if (!orgId) return
    sincronizarPlantillasDesdeDB(orgId).catch(() => {})
    const fecha = datos?.fechaBogota || fechaHoyBogota()
    setEnviados(leerEnviadosHoy(orgId, fecha))
  }, [orgId, datos?.fechaBogota])

  const listas = useMemo(() => ({
    hoy: datos?.hoy ?? [],
    mora: datos?.mora ?? [],
    renovar: datos?.renovar ?? [],
  }), [datos])

  const todosItems = useMemo(
    () => [...listas.hoy, ...listas.mora, ...listas.renovar],
    [listas],
  )

  const totalMensajes = todosItems.length
  const totalEnviados = useMemo(
    () => todosItems.filter((it) => Boolean(enviados[it.key])).length,
    [todosItems, enviados],
  )
  const pendientesPorTab = useMemo(() => ({
    hoy: listas.hoy.filter((it) => !enviados[it.key]).length,
    mora: listas.mora.filter((it) => !enviados[it.key]).length,
    renovar: listas.renovar.filter((it) => !enviados[it.key]).length,
  }), [listas, enviados])

  const siguientePendiente = useMemo(() => {
    const enTab = (listas[tab] || []).find((it) => !enviados[it.key])
    if (enTab) return enTab
    return todosItems.find((it) => !enviados[it.key]) || null
  }, [listas, tab, todosItems, enviados])

  const progresoPct = totalMensajes > 0 ? Math.round((totalEnviados / totalMensajes) * 100) : 0

  const montoPendienteResumen = useMemo(() => {
    return todosItems
      .filter((it) => !enviados[it.key])
      .reduce((acc, it) => acc + (it.cola === 'mora' ? (it.montoEnMora || it.cuotaHoy) : it.cola === 'hoy' ? it.cuotaHoy : 0), 0)
  }, [todosItems, enviados])

  const enviarAhora = useCallback((item) => {
    const { enlace } = construirMensajeCola(item, {
      orgNombre: datos?.orgNombre || '',
      orgId,
      ocultarSaldo: Boolean(datos?.ocultarSaldoWA),
      country,
    })
    if (!enlace) return
    abrirWhatsApp(enlace)
    const fecha = datos?.fechaBogota || fechaHoyBogota()
    const actualizado = marcarEnviadoHoy(orgId || 'default', item.key, fecha)
    setEnviados(actualizado)
  }, [datos, orgId, country])

  const solicitarAuto = async () => {
    if (interesRegistrado || enviandoInteres) return
    setEnviandoInteres(true)
    try {
      const seleccionadas = Object.entries(reglasAuto)
        .filter(([, activa]) => activa)
        .map(([k]) => k)
      const res = await fetch('/api/whatsapp/interes-auto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reglas: seleccionadas }),
      })
      if (res.ok) setInteresRegistrado(true)
    } catch {} finally {
      setEnviandoInteres(false)
    }
  }

  const visibles = listas[tab] || []

  return (
    <div data-centro-whatsapp="1" className="max-w-3xl mx-auto space-y-4 pb-12">
      {/* ── HERO OBSIDIANA & ORO: PROGRESO + MODO RÁFAGA ─────────────────── */}
      <section
        className="p-5 relative overflow-hidden"
        style={{
          background: '#141519',
          color: '#FFFFFF',
          borderRadius: 20,
          border: '1px solid rgba(245,197,24,0.3)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p
              className="text-[11px] font-bold uppercase tracking-[0.12em]"
              style={{ color: '#F5C518' }}
            >
              Progreso de hoy
            </p>
            <h2
              className="text-[26px] font-bold leading-tight mt-1 cf-num"
              style={{ color: '#FFFFFF', fontFamily: 'var(--font-space-grotesk), system-ui' }}
            >
              {cargando ? 'Cargando cola…' : `${totalEnviados} de ${totalMensajes} enviados`}
            </h2>
            <p className="text-[13px] mt-1" style={{ color: '#B4B8C4' }}>
              {cargando
                ? 'Revisando cuotas de hoy, moras y renovaciones'
                : totalMensajes === 0
                  ? 'No tienes clientes pendientes por recordar hoy.'
                  : totalEnviados >= totalMensajes
                    ? 'Cola del día completada al 100%.'
                    : `Faltan ${totalMensajes - totalEnviados} ${totalMensajes - totalEnviados === 1 ? 'cliente' : 'clientes'}${montoPendienteResumen > 0 ? ` · ${fmt(montoPendienteResumen)} en cuotas` : ''}`}
            </p>
          </div>
          <button
            type="button"
            onClick={traer}
            aria-label="Actualizar cola"
            className="w-10 h-10 shrink-0 flex items-center justify-center transition-opacity hover:opacity-90 cursor-pointer"
            style={{
              borderRadius: 12,
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#FFFFFF',
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a9 9 0 11-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
          </button>
        </div>

        {/* Barra de progreso */}
        <div
          className="h-2 mt-4 overflow-hidden"
          style={{ borderRadius: 999, background: 'rgba(255,255,255,0.12)' }}
        >
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${progresoPct}%`,
              borderRadius: 999,
              background: 'linear-gradient(90deg, #F5C518 0%, #FDE047 100%)',
            }}
          />
        </div>

        {/* Botón Modo Ráfaga */}
        {!cargando && (
          <button
            type="button"
            data-boton-rafaga="1"
            disabled={!siguientePendiente}
            onClick={() => {
              if (!siguientePendiente) return
              if (siguientePendiente.cola !== tab) setTab(siguientePendiente.cola)
              enviarAhora(siguientePendiente)
            }}
            className="mt-4 w-full h-11 px-4 font-bold text-[14px] flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            style={{
              borderRadius: 12,
              background: siguientePendiente ? '#F5C518' : 'rgba(255,255,255,0.1)',
              color: siguientePendiente ? '#141519' : '#FFFFFF',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M22 2L11 13" />
              <path d="M22 2l-7 20-4-9-9-4 20-7z" />
            </svg>
            <span>
              {siguientePendiente
                ? `Enviar al siguiente · ${siguientePendiente.cliente.nombre.split(' ')[0]}`
                : totalMensajes > 0
                  ? 'Todos los mensajes de hoy enviados'
                  : 'Sin mensajes pendientes hoy'}
            </span>
          </button>
        )}

        {(datos?.sinTelefono ?? 0) > 0 && (
          <p className="text-[12px] mt-3" style={{ color: '#9DA2B0' }}>
            {datos.sinTelefono === 1
              ? '1 cliente activo no tiene celular registrado y no aparece en la cola.'
              : `${datos.sinTelefono} clientes activos no tienen celular registrado y no aparecen en la cola.`}
          </p>
        )}
      </section>

      {error && (
        <div
          className="p-4 flex items-center justify-between gap-3"
          style={{
            borderRadius: 14,
            background: 'var(--cf-card)',
            border: '1px solid var(--cf-border)',
          }}
        >
          <p className="text-[13px]" style={{ color: 'var(--cf-red-dark)' }}>{error}</p>
          <button
            type="button"
            onClick={traer}
            className="text-[13px] font-bold shrink-0 cursor-pointer"
            style={{ color: 'var(--cf-gold-dark)' }}
          >
            Reintentar
          </button>
        </div>
      )}

      {/* ── 3 COLAS: HOY · MORA · RENOVAR ────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Colas de WhatsApp">
        {[
          { id: 'hoy', label: 'Hoy', pend: pendientesPorTab.hoy, total: listas.hoy.length },
          { id: 'mora', label: 'Mora', pend: pendientesPorTab.mora, total: listas.mora.length },
          { id: 'renovar', label: 'Renovar', pend: pendientesPorTab.renovar, total: listas.renovar.length },
        ].map((t) => {
          const activa = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activa}
              onClick={() => setTab(t.id)}
              className="h-11 px-2.5 flex items-center justify-center gap-1.5 text-[13px] font-bold transition-all cursor-pointer"
              style={activa
                ? {
                    borderRadius: 12,
                    background: '#141519',
                    color: '#FFFFFF',
                    border: '1px solid rgba(245,197,24,0.45)',
                  }
                : {
                    borderRadius: 12,
                    background: 'var(--cf-card)',
                    color: 'var(--cf-ink-2)',
                    border: '1px solid var(--cf-border)',
                  }
              }
            >
              <span>{t.label}</span>
              <span
                className="px-1.5 py-0.5 text-[11px] font-extrabold cf-num"
                style={activa
                  ? { borderRadius: 999, background: 'rgba(245,197,24,0.2)', color: '#F5C518' }
                  : { borderRadius: 999, background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }
                }
              >
                {t.pend}
              </span>
            </button>
          )
        })}
      </div>

      {/* ── LISTA DE TARJETAS DE LA COLA ACTIVA ──────────────────────────── */}
      {cargando ? (
        <div className="space-y-3">
          {[1, 2, 3].map((k) => (
            <div
              key={k}
              className="h-36 animate-pulse"
              style={{ borderRadius: 16, background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
            />
          ))}
        </div>
      ) : visibles.length === 0 ? (
        <div
          className="p-6 text-center"
          style={{
            borderRadius: 16,
            background: 'var(--cf-card)',
            border: '1px solid var(--cf-border)',
          }}
        >
          <p className="text-[15px] font-bold" style={{ color: 'var(--cf-ink)' }}>
            {tab === 'hoy'
              ? 'No hay cuotas pendientes por recordar hoy'
              : tab === 'mora'
                ? 'Cero clientes en mora con celular pendiente'
                : 'Aún no hay clientes al día por encima del 80%'}
          </p>
          <p className="text-[13px] mt-1" style={{ color: 'var(--cf-ink-3)' }}>
            {tab === 'hoy'
              ? 'Cuando haya cuotas del día sin registrar, aparecerán aquí listas para enviar en 1 toque.'
              : tab === 'mora'
                ? 'Tu cartera está al día o ya enviaste todos los avisos.'
                : 'Cuando un cliente cumplido pase del 80% pagado, aparecerá aquí para ofrecerle renovación.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibles.map((item) => {
            const marca = enviados[item.key]
            const { texto } = construirMensajeCola(item, {
              orgNombre: datos?.orgNombre || '',
              orgId,
              ocultarSaldo: Boolean(datos?.ocultarSaldoWA),
              country,
            })
            const previewCorto = texto.replace(/\s+/g, ' ').slice(0, 145) + (texto.length > 145 ? '…' : '')
            const estiloBadge = marca ? BADGE_ESTILO.enviado : (BADGE_ESTILO[item.tonoBadge] || BADGE_ESTILO.hoy)

            return (
              <article
                key={item.key}
                data-cola-item="1"
                className="p-4 transition-all"
                style={{
                  borderRadius: 16,
                  background: 'var(--cf-card)',
                  border: marca
                    ? '1px solid color-mix(in srgb, var(--cf-green-dark) 30%, var(--cf-border))'
                    : '1px solid var(--cf-border)',
                  opacity: marca ? 0.88 : 1,
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {/* Nunca truncar nombres de clientes */}
                    <h3 className="text-[15px] font-bold leading-snug" style={{ color: 'var(--cf-ink)' }}>
                      {item.cliente.nombre}
                    </h3>
                    <p className="text-[12px] mt-0.5 leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
                      {item.cola === 'mora'
                        ? `${fmt(item.montoEnMora || item.cuotaHoy)} atrasados · Saldo ${fmt(item.saldoPendiente)}`
                        : item.cola === 'renovar'
                          ? `${item.porcentaje}% pagado · Saldo ${fmt(item.saldoPendiente)}`
                          : `Cuota ${fmt(item.cuotaHoy)} · Saldo ${fmt(item.saldoPendiente)}`}
                      {item.rutaNombre ? ` · ${item.rutaNombre}` : ''}
                    </p>
                  </div>

                  <span
                    className="shrink-0 px-2.5 py-1 text-[11px] font-bold cf-num"
                    style={{ borderRadius: 999, ...estiloBadge }}
                  >
                    {marca ? `Enviado · ${marca.hora}` : item.etiquetaEstado}
                  </span>
                </div>

                <div
                  className="mt-3 px-3 py-2.5 text-[12px] leading-relaxed"
                  style={{
                    borderRadius: 10,
                    background: 'var(--cf-fill)',
                    color: 'var(--cf-ink-2)',
                    borderLeft: '3px solid var(--cf-gold)',
                  }}
                >
                  {previewCorto}
                </div>

                <div className="mt-3" style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => enviarAhora(item)}
                    className="w-full h-10 px-3 text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
                    style={marca
                      ? {
                          borderRadius: 10,
                          background: 'color-mix(in srgb, var(--cf-green-dark) 12%, var(--cf-card))',
                          color: 'var(--cf-green-dark)',
                          border: '1px solid color-mix(in srgb, var(--cf-green-dark) 30%, transparent)',
                        }
                      : {
                          borderRadius: 10,
                          background: '#141519',
                          color: '#F5C518',
                          border: '1px solid rgba(245,197,24,0.35)',
                        }
                    }
                  >
                    {marca ? (
                      <>
                        <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                          <path fillRule="evenodd" d="M16.704 5.29a1 1 0 010 1.415l-7.997 8a1 1 0 01-1.414 0L3.296 10.71a1 1 0 011.415-1.415l3.29 3.29 7.288-7.295a1 1 0 011.415 0z" clipRule="evenodd" />
                        </svg>
                        <span>Reenviar WhatsApp</span>
                      </>
                    ) : (
                      <span>Enviar WhatsApp</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditando(item)}
                    className="w-full h-10 px-3 text-[13px] font-semibold transition-all cursor-pointer"
                    style={{
                      borderRadius: 10,
                      background: 'var(--cf-card)',
                      color: 'var(--cf-ink-2)',
                      border: '1px solid var(--cf-border-strong)',
                    }}
                  >
                    Editar
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* ── PUENTE MONETIZACIÓN: ADD-ON WHATSAPP AUTOMÁTICO (SOLO DUEÑOS) ── */}
      {esOwner && (
        <section
          data-addon-whatsapp-auto="1"
          className="p-5 mt-2"
          style={{
            background: 'linear-gradient(155deg, #141519 0%, #1E2028 100%)',
            color: '#FFFFFF',
            borderRadius: 20,
            border: '1px solid rgba(245,197,24,0.35)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-bold uppercase tracking-[0.12em]"
              style={{ color: '#F5C518' }}
            >
              Add-on automático · Pro
            </span>
            <span
              className="px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider"
              style={{ borderRadius: 999, background: '#F5C518', color: '#141519' }}
            >
              Acceso anticipado
            </span>
          </div>

          <h3
            className="text-[18px] font-bold mt-2 leading-snug"
            style={{ color: '#FFFFFF', fontFamily: 'var(--font-space-grotesk), system-ui' }}
          >
            Envía solo a las 8:00 AM sin tocar el celular
          </h3>
          <p className="text-[13px] mt-1" style={{ color: '#B4B8C4' }}>
            El sistema envía los avisos por WhatsApp oficial con el nombre de tu negocio y deja constancia automática en cada préstamo.
          </p>

          <div className="mt-4 divide-y" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
            {REGLAS_AUTO.map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold" style={{ color: '#FFFFFF' }}>{r.titulo}</p>
                  <p className="text-[12px]" style={{ color: '#9DA2B0' }}>{r.desc}</p>
                </div>
                <Toggle
                  size="sm"
                  checked={Boolean(reglasAuto[r.id])}
                  onChange={(v) => setReglasAuto((prev) => ({ ...prev, [r.id]: v }))}
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={solicitarAuto}
            disabled={enviandoInteres || interesRegistrado}
            className="mt-4 w-full h-11 px-4 text-[13px] font-bold transition-all cursor-pointer disabled:cursor-default"
            style={interesRegistrado
              ? {
                  borderRadius: 12,
                  background: 'rgba(22,163,74,0.22)',
                  color: '#86EFAC',
                  border: '1px solid rgba(134,239,172,0.45)',
                }
              : {
                  borderRadius: 12,
                  background: 'rgba(245,197,24,0.14)',
                  color: '#F5C518',
                  border: '1px solid rgba(245,197,24,0.55)',
                }
            }
          >
            {interesRegistrado
              ? 'Interés registrado · te avisaremos primero al activarlo'
              : enviandoInteres
                ? 'Guardando…'
                : 'Quiero activar envíos automáticos en mi negocio'}
          </button>
        </section>
      )}

      {/* ── HOJA WHATSAPP REAL PARA PERSONALIZAR SECCIONES / TONO ────────── */}
      {editando && (
        <HojaWhatsApp
          open={Boolean(editando)}
          onClose={() => setEditando(null)}
          cliente={editando.cliente}
          prestamo={editando.prestamo}
          orgNombre={datos?.orgNombre || ''}
          ocultarSaldo={Boolean(datos?.ocultarSaldoWA)}
          organizationId={orgId}
          camposRecibo={datos?.camposRecibo || null}
          preselectedTemplateId={editando.plantillaId}
          pais={(country || 'co').toUpperCase()}
        />
      )}
    </div>
  )
}
