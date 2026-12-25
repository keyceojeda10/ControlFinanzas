'use client'
// components/socios/SelectorSocioPrestamo.jsx
// Selector de socio + % de intereses pactado al crear o editar un préstamo.
//
// Muestra el reparto en vivo sobre los intereses estimados del préstamo
// (Para el socio vs. Para el dueño) y auto-completa el % habitual del socio
// si lo tiene configurado.

const ATAJOS_PCT = [20, 30, 50, 100]

export default function SelectorSocioPrestamo({
  etiqueta = 'Socio en este préstamo',
  socios = [],
  socioId = '',
  onSocioIdChange,
  socioPorcentaje = '',
  onSocioPorcentajeChange,
  interesEstimado = 0,
  fmt = (n) => `$${Math.round(n || 0).toLocaleString('es-CO')}`,
}) {
  const activos = (socios || []).filter((s) => s.activo !== false)
  if (activos.length === 0) return null

  const socioActual = activos.find((s) => s.id === socioId) || null
  const nombreCorto = socioActual?.nombre?.trim().split(/\s+/)[0] || 'el socio'

  const pctNum = socioPorcentaje === '' || socioPorcentaje == null
    ? 100
    : Math.max(1, Math.min(100, Number(socioPorcentaje) || 100))
  const pctDueno = Math.max(0, Math.round((100 - pctNum) * 10) / 10)
  const interesBase = Math.max(0, Math.round(Number(interesEstimado) || 0))
  const parteSocio = Math.round(interesBase * (pctNum / 100))
  const parteDueno = Math.max(0, interesBase - parteSocio)

  const handleElegirSocio = (nuevoId) => {
    onSocioIdChange?.(nuevoId)
    if (!nuevoId) {
      onSocioPorcentajeChange?.('')
      return
    }
    const elegido = activos.find((s) => s.id === nuevoId)
    if (elegido?.porcentajeDefault != null) {
      onSocioPorcentajeChange?.(String(elegido.porcentajeDefault))
    } else if (!socioPorcentaje) {
      onSocioPorcentajeChange?.('100')
    }
  }

  return (
    <div data-selector-socio-prestamo="1" className="space-y-3">
      <div>
        <div className="flex items-center justify-between gap-2">
          <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
            {etiqueta}
          </label>
          <span className="text-[11px] font-semibold" style={{ color: 'var(--cf-ink-3)' }}>
            Opcional
          </span>
        </div>
        <select
          value={socioId}
          onChange={(e) => handleElegirSocio(e.target.value)}
          className="mt-1.5 w-full h-11 px-3 rounded-[12px] text-sm"
          style={{ background: 'var(--cf-fill)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink)' }}
        >
          <option value="">Sin socio (100% tuyo)</option>
          {activos.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre}{s.porcentajeDefault != null ? ` (${s.porcentajeDefault}% habitual)` : ''}
            </option>
          ))}
        </select>
      </div>

      {socioActual && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
              % de intereses para {nombreCorto}
            </span>
            <span className="text-[13px] font-extrabold cf-num" style={{ color: 'var(--cf-gold-dark)' }}>
              {pctNum}%
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {ATAJOS_PCT.map((v) => {
              const activa = Math.abs(pctNum - v) < 0.05
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => onSocioPorcentajeChange?.(String(v))}
                  style={{
                    flex: 1, height: 38, borderRadius: 10, cursor: 'pointer',
                    font: 'inherit', fontSize: 12, fontWeight: 700,
                    background: activa ? '#141519' : 'var(--cf-card)',
                    color: activa ? '#F5C518' : 'var(--cf-ink-2)',
                    border: activa ? '1px solid #141519' : '1px solid var(--cf-border-strong)',
                  }}
                >
                  {v}%
                </button>
              )
            })}
            <input
              type="number"
              inputMode="decimal"
              min="1"
              max="100"
              step="any"
              aria-label={`Porcentaje de intereses para ${nombreCorto}`}
              value={socioPorcentaje}
              onChange={(e) => {
                const raw = e.target.value
                if (raw === '') { onSocioPorcentajeChange?.(''); return }
                const n = Number(raw)
                if (!Number.isFinite(n)) return
                onSocioPorcentajeChange?.(String(Math.max(1, Math.min(100, n))))
              }}
              placeholder="%"
              className="w-16 h-[38px] px-2 rounded-[10px] text-center text-xs font-bold cf-num"
              style={{
                background: 'var(--cf-card)',
                border: '1px solid var(--cf-border-strong)',
                color: 'var(--cf-ink)',
              }}
            />
          </div>

          {/* Vista previa Obsidiana & Oro en pesos reales */}
          <div
            data-preview-reparto-prestamo="1"
            style={{
              background: '#141519',
              color: '#FFFFFF',
              borderRadius: 16,
              border: '1px solid rgba(245,197,24,0.34)',
              padding: '13px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 12 }}>
              <span style={{ color: 'rgba(255,255,255,0.68)' }}>
                {interesBase > 0 ? 'Interés total estimado' : 'Reparto sobre intereses cobrados'}
              </span>
              {interesBase > 0 && (
                <span className="cf-num" style={{ fontWeight: 700, color: '#FFFFFF' }}>
                  {fmt(interesBase)}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', height: 8, borderRadius: 999, overflow: 'hidden', gap: 2, background: 'rgba(255,255,255,0.12)' }}>
              <div style={{ width: `${pctNum}%`, background: '#F5C518', transition: 'width 0.2s ease' }} />
              {pctDueno > 0 && (
                <div style={{ width: `${pctDueno}%`, background: '#2FBE6A', transition: 'width 0.2s ease' }} />
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div style={{
                borderRadius: 12, padding: '8px 10px',
                background: 'rgba(245,197,24,0.12)', border: '1px solid rgba(245,197,24,0.28)',
              }}>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: '#F5C518' }}>
                  Para {nombreCorto} ({pctNum}%)
                </div>
                <div className="cf-fig" style={{ fontSize: 16, fontWeight: 800, color: '#FFFFFF', marginTop: 2 }}>
                  {interesBase > 0 ? fmt(parteSocio) : `${pctNum}%`}
                </div>
              </div>
              <div style={{
                borderRadius: 12, padding: '8px 10px',
                background: 'rgba(47,190,106,0.12)', border: '1px solid rgba(47,190,106,0.28)',
              }}>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: '#2FBE6A' }}>
                  Para ti ({pctDueno}%)
                </div>
                <div className="cf-fig" style={{ fontSize: 16, fontWeight: 800, color: '#FFFFFF', marginTop: 2 }}>
                  {interesBase > 0 ? fmt(parteDueno) : `${pctDueno}%`}
                </div>
              </div>
            </div>

            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.62)', lineHeight: 1.4 }}>
              Se calcula automáticamente cuota a cuota sobre los intereses que pague este cliente.
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
