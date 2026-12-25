'use client'
// components/lucas/OportunidadesLucas.jsx
// Tarjeta proactiva de Lucas en el Inicio (solo dueños):
// muestra oportunidades reales de dinero hoy (buenos clientes >= 80% al día
// listos para renovar + plata quieta en caja) sin repetir alertas de mora.

import { useState } from 'react'
import Link from 'next/link'
import MarcaLucas from '@/components/lucas/MarcaLucas'
import { detectarOportunidadesInicio, mensajeRenovacionWA, telefonoWhatsApp } from '@/lib/lucas/oportunidades'

const GLIFO_WA = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z'

export default function OportunidadesLucas({ data, fmt, country = 'co' }) {
  const [verTodos, setVerTodos] = useState(false)
  const { renovables, potencialRenovar, cajaQuieta } = detectarOportunidadesInicio(data)

  const nAcciones = (renovables.length > 0 ? 1 : 0) + (cajaQuieta ? 1 : 0)
  if (nAcciones === 0) return null

  const visibles = verTodos ? renovables.slice(0, 10) : renovables.slice(0, 3)

  const abrirWhatsApp = (c) => {
    const tel = telefonoWhatsApp(c.clienteTelefono, country)
    if (!tel) return
    const texto = encodeURIComponent(mensajeRenovacionWA(c, fmt))
    window.open(`https://wa.me/${tel}?text=${texto}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <section
      data-lucas-oportunidades="1"
      aria-label="Oportunidades de hoy detectadas por Lucas"
      style={{
        borderRadius: 20,
        padding: 15,
        background: 'var(--cf-gold-tint)',
        border: '1px solid var(--cf-gold-border)',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      {/* Cabecera Lucas */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <span style={{
            width: 32, height: 32, borderRadius: 10, flex: 'none',
            background: '#141519', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <MarcaLucas tam={18} sobreOscuro />
          </span>
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--cf-ink)', lineHeight: 1.2 }}>
              Oportunidades de hoy
            </p>
            <p style={{ margin: '1px 0 0', fontSize: 12, color: 'var(--cf-ink-3)', lineHeight: 1.25 }}>
              Detectado por Lucas en tu cartera
            </p>
          </div>
        </div>
        <span style={{
          flex: 'none', padding: '3px 9px', borderRadius: 999,
          fontSize: 11, fontWeight: 700,
          background: 'var(--cf-card)', border: '1px solid var(--cf-gold-border)',
          color: 'var(--cf-gold-text-2)',
        }}>
          {nAcciones === 1 ? '1 acción' : `${nAcciones} acciones`}
        </span>
      </div>

      {/* Oportunidad 1: Buenos pagadores >= 80% listos para renovar */}
      {renovables.length > 0 && (
        <div style={{
          borderRadius: 16, padding: '14px 15px 10px',
          background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
          display: 'flex', flexDirection: 'column', gap: 6,
        }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--cf-ink)' }}>
              {renovables.length === 1
                ? '1 buen pagador listo para renovar'
                : `${renovables.length} buenos pagadores listos para renovar`}
            </span>
            {potencialRenovar > 0 && (
              <span className="cf-num" style={{ fontSize: 13, fontWeight: 700, color: 'var(--cf-green-dark)' }}>
                +{fmt(potencialRenovar)}
              </span>
            )}
          </div>
          <p style={{ margin: '0 0 4px', fontSize: 12, color: 'var(--cf-ink-3)', lineHeight: 1.4 }}>
            Van al día y arriba del 80%: ofréceles renovar antes de que busquen otro prestamista.
          </p>

          <div>
            {visibles.map((c, idx) => {
              const tieneWA = Boolean(telefonoWhatsApp(c.clienteTelefono, country))
              return (
                <div
                  key={c.prestamoId}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '10px 0',
                    borderTop: idx > 0 ? '1px solid var(--cf-hairline)' : 0,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--cf-ink)', overflowWrap: 'anywhere' }}>
                        {c.clienteNombre}
                      </span>
                      <span className="cf-num" style={{
                        padding: '1px 7px', borderRadius: 999, fontSize: 11, fontWeight: 700,
                        background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)',
                        border: '1px solid var(--cf-green-pill-border)', flex: 'none',
                      }}>
                        {c.porcentaje}% al día
                      </span>
                    </div>
                    <p className="cf-num" style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--cf-ink-3)' }}>
                      {c.cuotasRestantes > 0
                        ? `Le ${c.cuotasRestantes === 1 ? 'falta 1 cuota' : `faltan ${c.cuotasRestantes} cuotas`} · `
                        : ''}
                      debe {fmt(c.saldoPendiente)}
                    </p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
                    {tieneWA && (
                      <button
                        type="button"
                        onClick={() => abrirWhatsApp(c)}
                        aria-label={`Ofrecer renovación por WhatsApp a ${c.clienteNombre}`}
                        title="Ofrecer renovación por WhatsApp"
                        className="active:scale-[0.96] transition-transform"
                        style={{
                          width: 38, height: 38, borderRadius: 10, cursor: 'pointer',
                          background: 'var(--cf-green-pill-bg)',
                          border: '1px solid var(--cf-green-pill-border)',
                          color: 'var(--cf-green-dark)',
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        }}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d={GLIFO_WA} />
                        </svg>
                      </button>
                    )}
                    <Link
                      href={`/prestamos/${c.prestamoId}`}
                      className="active:scale-[0.97] transition-transform"
                      style={{
                        height: 38, padding: '0 12px', borderRadius: 10,
                        background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
                        fontSize: 12, fontWeight: 700, textDecoration: 'none',
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Renovar
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>

          {renovables.length > 3 && (
            <button
              type="button"
              onClick={() => setVerTodos((v) => !v)}
              style={{
                alignSelf: 'flex-start', marginTop: 2, padding: '4px 0',
                background: 'none', border: 0, cursor: 'pointer',
                font: 'inherit', fontSize: 12, fontWeight: 700, color: 'var(--cf-gold-dark)',
              }}
            >
              {verTodos ? 'Ver menos' : `Ver los ${Math.min(renovables.length, 10)} listos para renovar ›`}
            </button>
          )}
        </div>
      )}

      {/* Oportunidad 2: Plata quieta en caja */}
      {cajaQuieta && (
        <div
          data-caja-quieta="1"
          style={{
            position: 'relative', overflow: 'hidden',
            borderRadius: 16, padding: '14px 15px',
            background: '#141519',
            border: '1px solid rgba(231,164,0,0.36)',
            color: '#FFFFFF',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          }}
        >
          <span aria-hidden="true" style={{
            position: 'absolute', top: -40, right: -30, width: 130, height: 130,
            borderRadius: 999, pointerEvents: 'none',
            background: 'radial-gradient(circle, rgba(231,164,0,0.22) 0%, transparent 70%)',
          }} />
          <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
            <span style={{
              display: 'block', fontSize: 11, fontWeight: 700,
              letterSpacing: '.06em', textTransform: 'uppercase', color: '#F5C518',
            }}>
              Plata quieta en caja
            </span>
            <p className="cf-num" style={{ margin: '2px 0 0', fontSize: 16, fontWeight: 700, color: '#FFFFFF', lineHeight: 1.25 }}>
              {fmt(cajaQuieta.monto)} sin producir interés
            </p>
            <p className="cf-num" style={{ margin: '3px 0 0', fontSize: 12, color: 'rgba(255,255,255,0.72)', lineHeight: 1.35 }}>
              Es el {cajaQuieta.pctCapital}% de tu capital. Al 20% dejaría{' '}
              <b style={{ color: '#86EFAC' }}>+{fmt(cajaQuieta.estimado20)}</b>.
            </p>
          </div>
          <Link
            href="/prestamos/nuevo"
            className="active:scale-[0.97] transition-transform"
            style={{
              position: 'relative', flex: 'none', height: 40, padding: '0 14px', borderRadius: 11,
              background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
              fontSize: 13, fontWeight: 700, textDecoration: 'none',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4,
              whiteSpace: 'nowrap',
            }}
          >
            Prestar
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </Link>
        </div>
      )}
    </section>
  )
}
