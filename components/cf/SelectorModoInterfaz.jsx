'use client'

// components/cf/SelectorModoInterfaz.jsx — Switch instantáneo Sencillo (Lite) ⇄ Completo (Pro).
// Mismo motor, misma caja, mismos clientes y préstamos; solo simplifica la interfaz.

import { useModoSencillo } from '@/components/providers/ModoSencilloProvider'

export default function SelectorModoInterfaz({ variante = 'tarjeta', oscuro = false, style }) {
  const { esSencillo, puedeCambiar, activarSencillo, activarCompleto, alternarModo } = useModoSencillo()
  if (!puedeCambiar) return null

  if (variante === 'chip') {
    return (
      <button
        type="button"
        onClick={alternarModo}
        title={esSencillo ? 'Cambiar a Modo Completo' : 'Cambiar a Modo Sencillo'}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          height: 32,
          padding: '0 11px',
          borderRadius: 999,
          cursor: 'pointer',
          font: 'inherit',
          fontSize: 12,
          fontWeight: 700,
          flex: 'none',
          background: oscuro ? '#24252B' : 'var(--cf-card)',
          color: oscuro ? '#FFFFFF' : 'var(--cf-ink)',
          border: esSencillo
            ? '1px solid rgba(245,197,24,0.45)'
            : oscuro ? '1px solid rgba(255,255,255,0.12)' : '1px solid var(--cf-border-strong)',
          ...style,
        }}
      >
        <span
          aria-hidden
          style={{
            width: 7,
            height: 7,
            borderRadius: 999,
            background: esSencillo ? '#F5C518' : '#2FBE6A',
            flex: 'none',
          }}
        />
        <span>{esSencillo ? 'Sencillo' : 'Completo'}</span>
      </button>
    )
  }

  if (variante === 'sidebar') {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          padding: '8px 10px',
          borderRadius: 12,
          background: 'var(--cf-fill)',
          border: '1px solid var(--cf-border)',
          ...style,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--cf-ink-3)' }}>
            Estilo de vista
          </span>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: esSencillo ? 'var(--cf-gold-dark)' : 'var(--cf-ink-3)' }}>
            {esSencillo ? 'Lite' : 'Pro'}
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, padding: 3, borderRadius: 10, background: 'var(--cf-surface)' }}>
          <button
            type="button"
            onClick={activarSencillo}
            aria-pressed={esSencillo}
            style={{
              height: 30,
              borderRadius: 8,
              border: 0,
              cursor: 'pointer',
              font: 'inherit',
              fontSize: 12,
              fontWeight: 700,
              background: esSencillo ? '#141519' : 'transparent',
              color: esSencillo ? '#F5C518' : 'var(--cf-ink-2)',
            }}
          >
            Sencillo
          </button>
          <button
            type="button"
            onClick={activarCompleto}
            aria-pressed={!esSencillo}
            style={{
              height: 30,
              borderRadius: 8,
              border: 0,
              cursor: 'pointer',
              font: 'inherit',
              fontSize: 12,
              fontWeight: 700,
              background: !esSencillo ? '#141519' : 'transparent',
              color: !esSencillo ? '#FFFFFF' : 'var(--cf-ink-2)',
            }}
          >
            Completo
          </button>
        </div>
      </div>
    )
  }

  // variante === 'tarjeta' (Obsidian & Gold destacada para Más y Tu cuenta)
  return (
    <div
      data-selector-modo-interfaz="tarjeta"
      style={{
        background: '#141519',
        color: '#FFFFFF',
        border: '1px solid rgba(245,197,24,0.34)',
        borderRadius: 20,
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        ...style,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.07em', textTransform: 'uppercase', color: '#F5C518' }}>
          Estilo de la aplicación
        </span>
        <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.62)' }}>
          Mismos datos y caja
        </span>
      </div>

      <div
        role="group"
        aria-label="Modo de interfaz"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 6,
          padding: 4,
          borderRadius: 12,
          background: 'rgba(255,255,255,0.07)',
        }}
      >
        <button
          type="button"
          onClick={activarSencillo}
          aria-pressed={esSencillo}
          style={{
            height: 40,
            borderRadius: 10,
            border: 0,
            cursor: 'pointer',
            font: 'inherit',
            fontSize: 13.5,
            fontWeight: 800,
            background: esSencillo ? '#F5C518' : 'transparent',
            color: esSencillo ? '#111216' : 'rgba(255,255,255,0.72)',
          }}
        >
          Sencillo (Lite)
        </button>
        <button
          type="button"
          onClick={activarCompleto}
          aria-pressed={!esSencillo}
          style={{
            height: 40,
            borderRadius: 10,
            border: 0,
            cursor: 'pointer',
            font: 'inherit',
            fontSize: 13.5,
            fontWeight: 800,
            background: !esSencillo ? '#FFFFFF' : 'transparent',
            color: !esSencillo ? '#111216' : 'rgba(255,255,255,0.72)',
          }}
        >
          Completo (Pro)
        </button>
      </div>

      <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.45, color: 'rgba(255,255,255,0.72)' }}>
        {esSencillo
          ? 'Vista guiada y completa para manejar tu negocio sin enredos: cobrar en 1 toque, prestar, caja, ganancias y reportes. Pasa a Completo cuando necesites rutas, cobradores, socios o líneas de crédito.'
          : 'Vista completa con rutas, cobradores, socios y líneas de crédito. Activa Sencillo si prefieres un flujo guiado más rápido y despejado.'}
      </p>
    </div>
  )
}
