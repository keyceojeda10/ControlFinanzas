'use client'
// components/referidos/TarjetaReferidos.jsx
// Motor Boca a Boca 2026: tarjeta Obsidiana & Oro compartida entre «Más»
// (visible para dueños, justo encima de «Mi plan») y Configuración → Referidos.

import { useEffect, useState } from 'react'

const GLIFO_WA = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z'

export function linkDeReferido(codigo) {
  return codigo ? `https://app.control-finanzas.com/registro?ref=${codigo}` : ''
}

export function mensajeWhatsAppReferido(link) {
  return `Colega, estoy llevando mi cartera y cobros en Control Finanzas (recibos por WhatsApp, cuadre de caja y rutas). Pruébala gratis con mi link: ${link}`
}

export default function TarjetaReferidos({ datosExternos = null, compacto = false, onVerDetalle }) {
  const [data, setData] = useState(datosExternos)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    if (datosExternos) { setData(datosExternos); return }
    let vivo = true
    fetch('/api/configuracion/referidos')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo && d) setData(d.data ?? d) })
      .catch(() => {})
    return () => { vivo = false }
  }, [datosExternos])

  const codigo = data?.codigoReferido
  const referidos = Array.isArray(data?.referidos) ? data.referidos : []
  const mesesGanados = referidos.filter((r) => r.pagado).length
  const link = linkDeReferido(codigo)

  // En «Más» no bloquea ni genera saltos si el API no responde o no hay código.
  if (compacto && !codigo) return null

  const copiarLink = () => {
    if (!link) return
    navigator.clipboard?.writeText(link).then(() => {
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    }).catch(() => {})
  }

  const compartirWhatsApp = () => {
    if (!link) return
    window.open(`https://wa.me/?text=${encodeURIComponent(mensajeWhatsAppReferido(link))}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <div
      data-referidos-card="1"
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 20,
        padding: compacto ? '18px 16px 16px' : '20px 18px 18px',
        background: '#141519',
        border: '1px solid rgba(231,164,0,0.34)',
        boxShadow: '0 12px 28px rgba(20,21,25,0.2)',
        color: '#FFFFFF',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          position: 'absolute', top: -48, right: -36, width: 160, height: 160,
          borderRadius: 999, pointerEvents: 'none',
          background: 'radial-gradient(circle, rgba(231,164,0,0.24) 0%, transparent 70%)',
        }}
      />

      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{
          display: 'inline-flex', alignSelf: 'flex-start', alignItems: 'center', gap: 6,
          height: 24, padding: '0 10px', borderRadius: 999,
          background: 'rgba(231,164,0,0.16)', border: '1px solid rgba(231,164,0,0.38)',
          color: '#F5C518', fontSize: 11, fontWeight: 700, letterSpacing: '.06em',
          textTransform: 'uppercase',
        }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 12v8a2 2 0 01-2 2H6a2 2 0 01-2-2v-8" />
            <path d="M2 7h20v5H2z" />
            <path d="M12 22V7" />
            <path d="M12 7H7.5a2.5 2.5 0 010-5C11 2 12 7 12 7z" />
            <path d="M12 7h4.5a2.5 2.5 0 000-5C13 2 12 7 12 7z" />
          </svg>
          1 mes gratis por colega
        </span>

        <h3 style={{ margin: '2px 0 0', fontSize: 18, fontWeight: 700, lineHeight: 1.25, color: '#FFFFFF', letterSpacing: '-.015em' }}>
          Invita a otro prestamista
        </h3>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: 'rgba(255,255,255,0.72)' }}>
          Por cada referido que pague su primer plan, ganas <b style={{ color: '#FFFFFF' }}>1 mes gratis</b> en tu suscripción. Sin límite.
        </p>
      </div>

      {/* Código + estado de meses ganados */}
      <div style={{
        position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
        padding: '10px 12px', borderRadius: 12,
        background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
      }}>
        <div style={{ minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 11, color: 'rgba(255,255,255,0.58)' }}>Tu código</span>
          <span className="cf-num font-mono" style={{ display: 'block', fontSize: 15, fontWeight: 700, color: '#F5C518', letterSpacing: '.04em' }}>
            {codigo ?? 'Sin código'}
          </span>
        </div>
        {mesesGanados > 0 ? (
          <span className="cf-num" style={{
            flex: 'none', display: 'inline-flex', alignItems: 'center', height: 26, padding: '0 10px',
            borderRadius: 999, background: 'rgba(22,163,74,0.22)',
            border: '1px solid rgba(74,222,128,0.42)', color: '#86EFAC',
            fontSize: 12, fontWeight: 700,
          }}>
            +{mesesGanados} {mesesGanados === 1 ? 'mes gratis' : 'meses gratis'}
          </span>
        ) : (
          <span className="cf-num" style={{
            flex: 'none', display: 'inline-flex', alignItems: 'center', height: 26, padding: '0 10px',
            borderRadius: 999, background: 'rgba(255,255,255,0.08)',
            color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: 600,
          }}>
            {referidos.length === 0 ? '0 invitados aún' : `${referidos.length} ${referidos.length === 1 ? 'invitado' : 'invitados'}`}
          </span>
        )}
      </div>

      {!compacto && link && (
        <div style={{
          position: 'relative', padding: '9px 12px', borderRadius: 12,
          background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
        }}>
          <span style={{ display: 'block', fontSize: 11, color: 'rgba(255,255,255,0.55)', marginBottom: 2 }}>Link de registro</span>
          <span style={{ display: 'block', fontSize: 12, color: 'rgba(255,255,255,0.82)', wordBreak: 'break-all' }}>{link}</span>
        </div>
      )}

      {/* Acciones 1 toque */}
      <div style={{ position: 'relative', display: 'flex', gap: 8 }}>
        <button
          type="button"
          onClick={compartirWhatsApp}
          disabled={!link}
          className="active:scale-[0.98] transition-transform"
          style={{
            flex: 1, minWidth: 0, height: 44, padding: '0 12px', borderRadius: 12,
            border: 'none', background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
            font: 'inherit', fontSize: 13, fontWeight: 700, cursor: link ? 'pointer' : 'not-allowed',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
            opacity: link ? 1 : 0.5,
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flex: 'none' }}>
            <path d={GLIFO_WA} />
          </svg>
          Invitar por WhatsApp
        </button>

        <button
          type="button"
          onClick={copiarLink}
          disabled={!link}
          className="active:scale-[0.98] transition-transform"
          style={{
            flex: 'none', height: 44, padding: '0 14px', borderRadius: 12,
            background: copiado ? 'rgba(22,163,74,0.26)' : 'rgba(255,255,255,0.1)',
            border: copiado ? '1px solid rgba(74,222,128,0.45)' : '1px solid rgba(255,255,255,0.16)',
            color: copiado ? '#86EFAC' : '#FFFFFF',
            font: 'inherit', fontSize: 13, fontWeight: 700, cursor: link ? 'pointer' : 'not-allowed',
            whiteSpace: 'nowrap',
          }}
        >
          {copiado ? '¡Copiado!' : 'Copiar link'}
        </button>
      </div>

      {compacto && onVerDetalle && (
        <button
          type="button"
          onClick={onVerDetalle}
          style={{
            position: 'relative', alignSelf: 'flex-start', padding: 0, background: 'none', border: 0,
            color: 'rgba(255,255,255,0.72)', font: 'inherit', fontSize: 12, fontWeight: 600,
            display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer',
          }}
        >
          Ver mis referidos
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
      )}
    </div>
  )
}
