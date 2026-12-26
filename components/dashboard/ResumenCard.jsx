// components/dashboard/ResumenCard.jsx - Tarjeta de resumen premium

export default function ResumenCard({
  title,
  value,
  subtitle,
  icon,
  accent = 'blue',
  trend,
  loading = false,
}) {
  const accents = {
    blue:   { bg: 'var(--cf-gold-tint)',       icon: 'var(--cf-gold-text)',  border: 'var(--cf-gold-border)' },
    green:  { bg: 'var(--cf-green-pill-bg)',   icon: 'var(--cf-green-dark)', border: 'var(--cf-green-pill-border)' },
    yellow: { bg: 'var(--cf-gold-tint)',       icon: 'var(--cf-gold-text)',  border: 'var(--cf-gold-border)' },
    red:    { bg: 'var(--cf-red-pill-bg)',     icon: 'var(--cf-red-dark)',   border: 'var(--cf-red-pill-border)' },
    purple: { bg: 'var(--cf-fill)',            icon: 'var(--cf-ink-2)',      border: 'var(--cf-border)' },
  }

  const colors = accents[accent] ?? accents.blue

  if (loading) {
    return (
      <div className="bg-[var(--cf-card)] border border-[var(--cf-border)] rounded-[16px] p-5 animate-pulse">
        <div className="flex items-start justify-between mb-4">
          <div className="w-10 h-10 rounded-[10px] bg-[var(--cf-fill)]" />
          <div className="h-5 w-14 rounded-full bg-[var(--cf-fill)]" />
        </div>
        <div className="h-3 w-24 rounded bg-[var(--cf-fill)] mb-2" />
        <div className="h-7 w-32 rounded bg-[var(--cf-fill)]" />
      </div>
    )
  }

  return (
    <div
      className="border rounded-[16px] p-5 flex flex-col gap-3"
      style={{
        borderColor: 'var(--cf-border)',
        background: 'var(--cf-card)',
      }}
    >
      {/* Top row: icon + trend */}
      <div className="flex items-start justify-between">
        <div
          className="w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0"
          style={{ backgroundColor: colors.bg, border: `1px solid ${colors.border}` }}
        >
          <span style={{ color: colors.icon }}>{icon}</span>
        </div>

        {trend !== undefined && (
          <span
            className="text-xs font-semibold px-2 py-0.5 rounded-full"
            style={trend >= 0
              ? { background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)' }
              : { background: 'var(--cf-red-pill-bg)', color: 'var(--cf-red-dark)' }}
          >
            {trend >= 0 ? '▲' : '▼'} {Math.abs(trend)}%
          </span>
        )}
      </div>

      {/* Label + Value */}
      <div>
        <p className="text-xs font-medium mb-1" style={{ color: 'var(--cf-ink-3)' }}>{title}</p>
        <p className="text-2xl font-bold leading-none tracking-tight font-mono-display" style={{ color: 'var(--cf-ink)' }}>{value}</p>
        {subtitle && (
          <p className="text-xs mt-1" style={{ color: 'var(--cf-ink-3)' }}>{subtitle}</p>
        )}
      </div>
    </div>
  )
}
