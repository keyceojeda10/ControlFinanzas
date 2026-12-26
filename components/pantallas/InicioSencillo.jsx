'use client'

// components/pantallas/InicioSencillo.jsx — Inicio guiado del Modo Sencillo (Lite).
//
// Regla de oro:
//   - Cero ruido (sin tira de 10 iconos, sin rutas ni métricas técnicas repetidas).
//   - Cero datos importantes faltantes: muestra cobrado hoy, lo que falta,
//     disponible/caja, plata en la calle, mora, lista directa de a quién cobrar
//     hoy y alertas accionables reales.
//   - 100 % las mismas cifras de `adaptarPanel` y `/api/cobros-hoy`: no recalcula nada.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAvatarArmazon, useHayAvisos } from '@/components/armazon/Armazon'
import { Buscador } from '@/components/armazon/CabeceraInicio'
import SelectorModoInterfaz from '@/components/cf/SelectorModoInterfaz'
import { getAvatarById } from '@/lib/avatars'
import { iniciales } from '@/lib/armazon'
import { BRILLO_FRANJA, RADIO_HOJA } from '@/lib/franja'

const NEGRO = '#15161A'
const NEGRO_2 = '#24252B'
const ORO = '#F5C518'

const abrirEvento = (nombre) => () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(nombre))
}

function fmtCorto(valor, fmt) {
  const n = Number(valor) || 0
  const abs = Math.abs(n)
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000
    const txt = m >= 100 ? String(Math.round(m)) : m.toFixed(1).replace(/\.0$/, '').replace('.', ',')
    return `${n < 0 ? '−' : ''}$${txt}M`
  }
  return fmt(Math.round(n))
}

export default function InicioSencillo({
  nombre = '',
  saludo = 'Hola',
  fecha = '',
  data,
  panel,
  fmt = String,
  esOwner = true,
  puedePrestar = true,
  refrescando = false,
  onRefrescar,
  preguntaPlata = null,
  oportunidades = null,
  avisoFestivo = null,
  bandaSuscripcion = null,
}) {
  const router = useRouter()
  const avatarId = useAvatarArmazon()
  const hayAvisos = useHayAvisos()
  const dibujo = getAvatarById(avatarId)
  const primero = String(nombre || '').trim().split(/\s+/)[0] || ''

  const [cobrosHoy, setCobrosHoy] = useState(null)
  const [cargandoCobros, setCargandoCobros] = useState(true)

  useEffect(() => {
    let vivo = true
    fetch('/api/cobros-hoy', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo && d) setCobrosHoy(d) })
      .catch(() => {})
      .finally(() => { if (vivo) setCargandoCobros(false) })
    return () => { vivo = false }
  }, [data?.cobros?.hoy, data?.prestamos?.clientesCobradosHoy])

  const hero = panel?.hero ?? {}
  const totalClientes = Number(data?.clientes?.total ?? 0)
  const enMora = Number(data?.clientes?.enMora ?? 0)
  const prestamosActivos = Number(data?.prestamos?.activos ?? 0)
  const enLaCalle = Number(data?.prestamos?.carteraActiva ?? 0)
  const faltaCapital = Boolean(data?.finanzas?.faltaPlataDeHoy)
  const cajaDisponible = Number(data?.finanzas?.cajaDisponible ?? 0)
  const recaudoHoyNum = Number(data?.cobros?.hoy ?? 0)
  const totalHoy = Math.max(0, Number(data?.prestamos?.clientesConCobroHoy ?? 0))
  const cobradosHoy = Number(hero.cobrados ?? 0)
  const pendientesHoy = Number(hero.pendientes ?? 0)
  const pct = Math.max(0, Math.min(100, Number(hero.porcentaje ?? 0)))

  // Pendientes reales de /api/cobros-hoy ordenados: primero los de hoy al día y atrasados manejables,
  // o atrasados arriba. Mostramos 4 tarjetas limpias para que la pantalla respire.
  const listaPendientes = (cobrosHoy?.clientes ?? [])
    .filter((c) => Boolean(c.cobroPendienteHoy))
    .sort((a, b) => (Number(b.diasMora) || 0) - (Number(a.diasMora) || 0))
  const visibles = listaPendientes.slice(0, 4)
  // Conteo unificado: cuando /api/cobros-hoy responde, el botón y la lista
  // muestran exactamente la misma cifra (incluye atrasados de días anteriores).
  const totalPorCobrarLista = cobrosHoy ? listaPendientes.length : pendientesHoy
  const incluyeAtrasados = cobrosHoy && listaPendientes.length > totalHoy

  // Alertas accionables relevantes en Modo Sencillo (sin ruido de «sin ruta asignada»)
  const alertasUtiles = (panel?.atencion ?? []).filter((a) => !String(a.destino || '').includes('sinRuta'))

  return (
    <div className="max-w-3xl lg:max-w-5xl mx-auto">
      {/* ── CABECERA MÓVIL LIMPIA OBSIDIAN & GOLD (sin tira de 10 iconos) ── */}
      <div className="lg:hidden" style={{ margin: '-20px -20px 18px' }}>
        <div
          style={{
            background: `${BRILLO_FRANJA}, ${NEGRO}`,
            padding: `max(14px, env(safe-area-inset-top)) 16px ${RADIO_HOJA + 14}px`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              onClick={abrirEvento('cf:abrir-cuenta')}
              aria-label="Tu cuenta"
              style={{
                width: 42,
                height: 42,
                borderRadius: 999,
                flex: 'none',
                border: `1.5px solid ${ORO}`,
                background: NEGRO_2,
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
                padding: 0,
                overflow: 'hidden',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {dibujo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={dibujo.src} alt="" aria-hidden style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              ) : (
                iniciales(nombre)
              )}
            </button>

            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.55)' }}>
                {fecha}
              </span>
              <h1 style={{ margin: 0, fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 20, fontWeight: 700, color: '#FFFFFF', lineHeight: 1.15 }}>
                {saludo}{primero ? `, ${primero}` : ''}
              </h1>
            </div>

            <SelectorModoInterfaz variante="chip" oscuro />

            <button
              type="button"
              onClick={abrirEvento('cf:abrir-avisos')}
              aria-label="Avisos"
              style={{
                width: 38,
                height: 38,
                borderRadius: 999,
                border: 0,
                background: NEGRO_2,
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                position: 'relative',
                flex: 'none',
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M6 9.5a6 6 0 0112 0c0 6 2.5 7.5 2.5 7.5h-17S6 15.5 6 9.5z" />
                <path d="M10 20.5a2.2 2.2 0 004 0" />
              </svg>
              {hayAvisos && (
                <span style={{ position: 'absolute', top: 7, right: 8, width: 8, height: 8, borderRadius: 999, background: ORO, border: `2px solid ${NEGRO_2}` }} />
              )}
            </button>
          </div>
        </div>

        {/* Hoja superior con buscador único */}
        <div
          style={{
            marginTop: -RADIO_HOJA,
            borderTopLeftRadius: RADIO_HOJA,
            borderTopRightRadius: RADIO_HOJA,
            background: 'var(--cf-surface)',
            padding: '16px 20px 0',
          }}
        >
          <Buscador />
        </div>
      </div>

      {/* ── CABECERA ESCRITORIO LIMPIA ── */}
      <div className="hidden lg:flex items-center justify-between gap-4 mb-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[.08em]" style={{ color: 'var(--cf-ink-3)' }}>
            {fecha}
          </p>
          <h1 className="text-[26px] font-bold tracking-[-0.025em] leading-tight mt-0.5" style={{ color: 'var(--cf-ink)', fontFamily: 'var(--font-space-grotesk), system-ui' }}>
            {saludo}{primero ? `, ${primero}` : ''}
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <SelectorModoInterfaz variante="chip" />
          <button
            type="button"
            onClick={onRefrescar}
            disabled={refrescando}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 7, height: 40, padding: '0 14px',
              borderRadius: 12, cursor: refrescando ? 'progress' : 'pointer',
              background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
              font: 'inherit', fontSize: 13.5, fontWeight: 600, color: 'var(--cf-ink)',
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a9 9 0 11-3.2-6.9M21 3v5h-5" />
            </svg>
            {refrescando ? 'Actualizando…' : 'Actualizar'}
          </button>
          {esOwner && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('cf:ver-resumen-del-dia', { detail: { vista: 'hoy' } }))}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7, height: 40, padding: '0 14px',
                borderRadius: 12, cursor: 'pointer',
                background: '#141519', border: '1px solid rgba(245,197,24,0.34)',
                font: 'inherit', fontSize: 13.5, fontWeight: 700, color: '#F5C518',
              }}
            >
              Resumen del día
            </button>
          )}
          {puedePrestar && (
            <Link
              href="/prestamos/nuevo"
              style={{
                display: 'inline-flex', alignItems: 'center', height: 40, padding: '0 18px',
                borderRadius: 12, textDecoration: 'none',
                background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
                fontSize: 13.5, fontWeight: 700,
              }}
            >
              Nuevo préstamo
            </Link>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {avisoFestivo}

        {/* ── BLOQUE 1: TU DÍA DE HOY + 3 CIFRAS CLAVE (Obsidian & Gold) ── */}
        <section
          aria-label="Resumen de hoy"
          style={{
            background: '#141519',
            color: '#FFFFFF',
            border: '1px solid rgba(255,255,255,0.10)',
            borderRadius: 20,
            padding: 18,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 11, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.58)' }}>
                Cobrado hoy
              </span>
              <div className="cf-num" style={{ fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 34, fontWeight: 700, letterSpacing: '-.03em', lineHeight: 1.08, color: '#FFFFFF', marginTop: 4 }}>
                {hero.recaudado || fmt(recaudoHoyNum)}
              </div>
              <span style={{ display: 'block', fontSize: 13, color: 'rgba(255,255,255,0.68)', marginTop: 4 }}>
                {hero.sinCobrosHoy
                  ? 'Hoy no tienes cuotas programadas'
                  : hero.meta
                    ? `de ${hero.meta} que te toca cobrar hoy`
                    : 'Sin meta programada hoy'}
              </span>
            </div>

            {!hero.sinCobrosHoy && (
              <span
                className="cf-num"
                style={{
                  fontSize: 13,
                  fontWeight: 800,
                  padding: '5px 10px',
                  borderRadius: 999,
                  flex: 'none',
                  background: pct >= 100 ? 'rgba(47,190,106,0.18)' : 'rgba(245,197,24,0.16)',
                  color: pct >= 100 ? '#2FBE6A' : '#F5C518',
                }}
              >
                {pct}%
              </span>
            )}
          </div>

          {/* Barra de progreso */}
          {!hero.sinCobrosHoy && (
            <div>
              <div style={{ height: 8, borderRadius: 999, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${Math.max(pct, recaudoHoyNum > 0 ? 3 : 0)}%`,
                    borderRadius: 999,
                    background: pct >= 100 ? '#2FBE6A' : '#F5C518',
                    transition: 'width 0.35s ease',
                  }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 8, fontSize: 12.5, color: 'rgba(255,255,255,0.72)' }}>
                <span>
                  Cobrados: <strong style={{ color: '#FFFFFF' }}>{cobradosHoy} de {totalHoy}</strong>
                </span>
                <span>
                  {hero.faltan
                    ? <>Te faltan: <strong className="cf-num" style={{ color: '#F5C518' }}>{hero.faltan}</strong></>
                    : pendientesHoy === 0 && totalHoy > 0
                      ? <strong style={{ color: '#2FBE6A' }}>Todo cobrado hoy</strong>
                      : null}
                </span>
              </div>
            </div>
          )}

          {/* Tira de 3 cifras vitales del negocio: nunca falta lo importante */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 8,
              paddingTop: 12,
              borderTop: '1px solid rgba(255,255,255,0.09)',
            }}
          >
            <Link
              href={faltaCapital ? '/capital' : '/caja'}
              style={{
                textDecoration: 'none',
                padding: '9px 10px',
                borderRadius: 12,
                background: 'rgba(255,255,255,0.05)',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(255,255,255,0.58)' }}>Disponible</span>
              <span className="cf-num" style={{ fontSize: 14, fontWeight: 800, color: faltaCapital ? '#F5C518' : cajaDisponible < 0 ? '#F87171' : '#FFFFFF' }}>
                {faltaCapital ? 'Anotar' : fmtCorto(cajaDisponible, fmt)}
              </span>
            </Link>

            <Link
              href="/prestamos"
              style={{
                textDecoration: 'none',
                padding: '9px 10px',
                borderRadius: 12,
                background: 'rgba(255,255,255,0.05)',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(255,255,255,0.58)' }}>En la calle</span>
              <span className="cf-num" style={{ fontSize: 14, fontWeight: 800, color: '#FFFFFF' }}>
                {fmtCorto(enLaCalle, fmt)}
              </span>
            </Link>

            <Link
              href="/clientes?filtro=mora"
              style={{
                textDecoration: 'none',
                padding: '9px 10px',
                borderRadius: 12,
                background: enMora > 0 ? 'rgba(240,82,82,0.14)' : 'rgba(255,255,255,0.05)',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              <span style={{ fontSize: 10.5, fontWeight: 700, color: enMora > 0 ? '#FCA5A5' : 'rgba(255,255,255,0.58)' }}>En mora</span>
              <span className="cf-num" style={{ fontSize: 14, fontWeight: 800, color: enMora > 0 ? '#FCA5A5' : '#2FBE6A' }}>
                {enMora} {enMora === 1 ? 'cliente' : 'clientes'}
              </span>
            </Link>
          </div>
        </section>

        {preguntaPlata}

        {/* ── BLOQUE 2: 2 BOTONES GIGANTES DE ACCIÓN DIARIA ── */}
        <div className="grid grid-cols-2 gap-3">
          <Link
            href="/cobros-hoy"
            style={{
              height: 58,
              borderRadius: 16,
              background: 'var(--cf-gold)',
              color: 'var(--cf-gold-ink)',
              textDecoration: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 9,
              padding: '0 14px',
              fontWeight: 800,
              fontSize: 15,
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v10M14.5 9.5c-.4-.8-1.3-1.3-2.5-1.3-1.4 0-2.5.7-2.5 1.8s1 1.6 2.5 1.9 2.5.7 2.5 1.9-1.1 1.8-2.5 1.8c-1.2 0-2.1-.5-2.5-1.3" />
            </svg>
            <span>Cobrar{totalPorCobrarLista > 0 ? ` (${totalPorCobrarLista})` : ''}</span>
          </Link>

          {puedePrestar ? (
            <Link
              href="/prestamos/nuevo"
              style={{
                height: 58,
                borderRadius: 16,
                background: 'var(--cf-card)',
                color: 'var(--cf-ink)',
                border: '1px solid var(--cf-border-strong)',
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 9,
                padding: '0 14px',
                fontWeight: 800,
                fontSize: 15,
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
                <circle cx="12" cy="12" r="2.5" />
                <path d="M19 3v4M17 5h4" />
              </svg>
              <span>Prestar</span>
            </Link>
          ) : (
            <Link
              href="/caja"
              style={{
                height: 58,
                borderRadius: 16,
                background: 'var(--cf-card)',
                color: 'var(--cf-ink)',
                border: '1px solid var(--cf-border-strong)',
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 9,
                padding: '0 14px',
                fontWeight: 800,
                fontSize: 15,
              }}
            >
              <span>Ver caja</span>
            </Link>
          )}
        </div>

        {/* ── BLOQUE 3: FLUJO GUIADO DIRECTO — A QUIÉN LE COBRAS HOY ── */}
        <section aria-label="Por cobrar hoy" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 className="text-[12px] font-extrabold uppercase tracking-[.06em]" style={{ color: 'var(--cf-ink-3)' }}>
              {listaPendientes.length > 0
                ? (incluyeAtrasados
                    ? `Hoy y atrasados (${listaPendientes.length})`
                    : `Por cobrar hoy (${listaPendientes.length})`)
                : 'Cobros de hoy'}
            </h2>
            <Link href="/cobros-hoy" className="text-[12.5px] font-bold whitespace-nowrap shrink-0" style={{ color: 'var(--cf-gold-dark)' }}>
              Ver todos →
            </Link>
          </div>

          {cargandoCobros ? (
            <div className="rounded-[16px] p-4 text-[13px]" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink-3)' }}>
              Cargando tus cobros de hoy…
            </div>
          ) : visibles.length > 0 ? (
            <div className="space-y-2">
              {visibles.map((c) => {
                const montoHoy = Math.round(Number(c.pideHoy ?? c.cuota ?? 0))
                const saldoReal = Math.round(Number(c.saldoTotal ?? c.saldoPendiente ?? 0))
                const mora = Number(c.diasMora) || 0
                // Si el cliente tiene 1 préstamo activo vamos directo a su préstamo para cobrar;
                // si tiene varios, vamos directo a la ficha de ESE cliente (nunca a la lista genérica).
                const destinoCobro = c.prestamoActivo && (c.prestamosActivos?.length ?? 1) <= 1
                  ? `/prestamos/${c.prestamoActivo}`
                  : `/clientes/${c.id}`
                const telLimpio = String(c.telefono || '').replace(/\D/g, '')
                return (
                  <div
                    key={c.id}
                    className="rounded-[16px] p-3.5 flex items-center gap-2.5"
                    style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
                  >
                    <Link
                      href={`/clientes/${c.id}`}
                      className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-[13px] font-extrabold"
                      style={{
                        background: mora > 0 ? 'var(--cf-red-pill-bg)' : 'var(--cf-fill)',
                        color: mora > 0 ? 'var(--cf-red-dark)' : 'var(--cf-ink)',
                        textDecoration: 'none',
                      }}
                    >
                      {iniciales(c.nombre)}
                    </Link>

                    <Link href={`/clientes/${c.id}`} className="flex-1 min-w-0" style={{ textDecoration: 'none' }}>
                      <p className="text-[14.5px] font-bold leading-snug break-words" style={{ color: 'var(--cf-ink)' }}>
                        {c.nombre}
                      </p>
                      <div className="flex items-center flex-wrap gap-1.5 mt-0.5 text-[12px]" style={{ color: 'var(--cf-ink-2)' }}>
                        <span className="cf-num font-bold" style={{ color: 'var(--cf-ink)' }}>
                          {fmt(montoHoy)}
                        </span>
                        {mora > 0 ? (
                          <span
                            className="text-[10.5px] font-bold px-2 py-0.5 rounded-full"
                            style={{ background: 'var(--cf-red-pill-bg)', color: 'var(--cf-red-dark)' }}
                          >
                            {mora}d atraso
                          </span>
                        ) : (
                          <span
                            className="text-[10.5px] font-bold px-2 py-0.5 rounded-full"
                            style={{ background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)' }}
                          >
                            Hoy
                          </span>
                        )}
                        {saldoReal > 0 && (
                          <span className="cf-num text-[11.5px]" style={{ color: 'var(--cf-ink-3)' }}>
                            · debe {fmt(saldoReal)}
                          </span>
                        )}
                      </div>
                    </Link>

                    {telLimpio && (
                      <a
                        href={`https://wa.me/${telLimpio.length === 10 ? `57${telLimpio}` : telLimpio}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`WhatsApp a ${c.nombre}`}
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 10,
                          flex: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: 'var(--cf-fill)',
                          border: '1px solid var(--cf-border)',
                          color: 'var(--cf-green-dark)',
                        }}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" />
                        </svg>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => router.push(destinoCobro)}
                      style={{
                        height: 36,
                        padding: '0 13px',
                        borderRadius: 10,
                        border: 0,
                        cursor: 'pointer',
                        flex: 'none',
                        background: 'var(--cf-gold)',
                        color: 'var(--cf-gold-ink)',
                        font: 'inherit',
                        fontSize: 13,
                        fontWeight: 800,
                      }}
                    >
                      Cobrar
                    </button>
                  </div>
                )
              })}

              {listaPendientes.length > visibles.length && (
                <Link
                  href="/cobros-hoy"
                  className="w-full flex items-center justify-center rounded-[12px] py-3 text-[13.5px] font-bold"
                  style={{
                    background: 'var(--cf-fill)',
                    color: 'var(--cf-ink)',
                    border: '1px solid var(--cf-border)',
                    textDecoration: 'none',
                  }}
                >
                  Ver los {listaPendientes.length - visibles.length} cobros restantes en Cobrar hoy →
                </Link>
              )}
            </div>
          ) : (
            <div
              className="rounded-[16px] p-4 flex items-center justify-between gap-3 flex-wrap"
              style={{
                background: cobradosHoy > 0 ? 'var(--cf-green-pill-bg)' : 'var(--cf-card)',
                border: cobradosHoy > 0 ? '1px solid color-mix(in srgb, var(--cf-green-dark) 26%, transparent)' : '1px solid var(--cf-border)',
              }}
            >
              <div className="min-w-0">
                <p className="text-[14.5px] font-bold" style={{ color: cobradosHoy > 0 ? 'var(--cf-green-dark)' : 'var(--cf-ink)' }}>
                  {cobradosHoy > 0 ? '¡Todos los cobros de hoy están al día!' : 'Hoy no hay cuotas pendientes'}
                </p>
                <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--cf-ink-2)' }}>
                  {cobradosHoy > 0
                    ? `Cobraste ${fmt(recaudoHoyNum)} en ${cobradosHoy} ${cobradosHoy === 1 ? 'cliente' : 'clientes'}. Puedes revisar tu caja o tu resumen.`
                    : 'Puedes registrar un abono manual en Préstamos o hacer un nuevo préstamo.'}
                </p>
              </div>
              <Link
                href="/caja"
                className="text-[13px] font-bold px-3.5 py-2 rounded-[10px] shrink-0"
                style={{ background: 'var(--cf-card)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border-strong)', textDecoration: 'none' }}
              >
                Ver caja
              </Link>
            </div>
          )}
        </section>

        {/* ── BLOQUE 4: ALERTAS ACCIONABLES REALES (solo si existen) ── */}
        {alertasUtiles.length > 0 && (
          <section aria-label="Requiere atención" className="space-y-2">
            <h2 className="text-[12px] font-extrabold uppercase tracking-[.06em] px-0.5" style={{ color: 'var(--cf-ink-3)' }}>
              Para revisar
            </h2>
            <div className="rounded-[16px] overflow-hidden" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
              {alertasUtiles.map((a, idx) => (
                <Link
                  key={a.texto}
                  href={a.destino}
                  className="flex items-center justify-between gap-3 px-4 py-3.5"
                  style={{
                    borderTop: idx === 0 ? 0 : '1px solid var(--cf-border)',
                    textDecoration: 'none',
                  }}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        background: a.tono === 'mora'
                          ? 'var(--cf-red-dark)'
                          : a.tono === 'ok'
                            ? 'var(--cf-green-dark)'
                            : 'var(--cf-gold-dark)',
                      }}
                    />
                    <span className="text-[13.5px] font-semibold break-words" style={{ color: 'var(--cf-ink)' }}>
                      {a.texto}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {a.monto != null && (
                      <span className="cf-num text-[13px] font-bold" style={{ color: 'var(--cf-ink-2)' }}>
                        {fmt(a.monto)}
                      </span>
                    )}
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--cf-ink-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Oportunidades reales de renovación / cobro */}
        {oportunidades}

        {/* ── BLOQUE 5: ACCESOS CLAROS A TU NEGOCIO (nada importante se esconde) ── */}
        <section aria-label="Accesos rápidos" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { href: '/clientes', titulo: 'Clientes', sub: `${totalClientes} ${totalClientes === 1 ? 'registrado' : 'registrados'}` },
            { href: '/prestamos', titulo: 'Préstamos', sub: `${prestamosActivos} ${prestamosActivos === 1 ? 'activo' : 'activos'}` },
            { href: '/caja', titulo: 'La caja', sub: recaudoHoyNum > 0 ? `${fmtCorto(recaudoHoyNum, fmt)} hoy` : 'Entradas y salidas' },
            { href: '/gastos?anotar=1', titulo: 'Gastos', sub: 'Anotar salida' },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-[16px] p-3.5 flex flex-col gap-1"
              style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)', textDecoration: 'none' }}
            >
              <span className="text-[14px] font-bold" style={{ color: 'var(--cf-ink)' }}>{item.titulo}</span>
              <span className="cf-num text-[12px]" style={{ color: 'var(--cf-ink-3)' }}>{item.sub}</span>
            </Link>
          ))}
        </section>

        {/* Resumen del día en móvil */}
        {esOwner && (
          <div className="lg:hidden">
            <button
              type="button"
              data-abrir-resumen-inicio="movil-lite"
              onClick={() => window.dispatchEvent(new CustomEvent('cf:ver-resumen-del-dia', { detail: { vista: 'hoy' } }))}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '13px 16px',
                borderRadius: 16,
                cursor: 'pointer',
                textAlign: 'left',
                background: '#141519',
                color: '#FFFFFF',
                border: '1px solid rgba(245,197,24,0.30)',
                font: 'inherit',
              }}
            >
              <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#FFFFFF' }}>Tu resumen del día</span>
                <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)' }}>Hoy, últimos 7 días y tarjeta para compartir</span>
              </span>
              <span style={{ fontSize: 12.5, fontWeight: 800, color: '#F5C518', flex: 'none' }}>Ver</span>
            </button>
          </div>
        )}

        {/* Ayuda discreta de migración si aún está cargando su cartera */}
        {esOwner && totalClientes > 0 && totalClientes < 15 && (
          <Link
            href="/migrador"
            className="rounded-[16px] p-3.5 flex items-center justify-between gap-3"
            style={{
              background: 'var(--cf-gold-tint)',
              border: '1px solid var(--cf-gold-border)',
              textDecoration: 'none',
            }}
          >
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold" style={{ color: 'var(--cf-ink)' }}>
                ¿Aún tienes clientes en cuaderno o Excel?
              </p>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--cf-ink-2)' }}>
                Pásalos en 2 minutos con fotos o archivo sin digitar uno por uno.
              </p>
            </div>
            <span className="text-[13px] font-extrabold shrink-0" style={{ color: 'var(--cf-gold-dark)' }}>
              Pasar →
            </span>
          </Link>
        )}

        {bandaSuscripcion}
      </div>
    </div>
  )
}
