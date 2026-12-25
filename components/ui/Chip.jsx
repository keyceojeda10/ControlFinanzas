// components/ui/Chip.jsx
// Chip/filtro pill 2026: activo = tinta sólida (--cf-ink); inactivo = tarjeta + borde.

export default function Chip({ children, active = false, onClick, icon, className = '' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-semibold',
        'border transition-all duration-200 cursor-pointer select-none whitespace-nowrap',
        'min-h-[36px]',
        className,
      ].join(' ')}
      style={active ? {
        background: 'var(--cf-ink)',
        borderColor: 'var(--cf-ink)',
        color: 'var(--cf-card)',
        fontWeight: 700,
      } : {
        background: 'var(--cf-card)',
        borderColor: 'var(--cf-border-strong)',
        color: 'var(--cf-ink-2)',
      }}
    >
      {icon && <span className="shrink-0 w-4 h-4">{icon}</span>}
      {children}
    </button>
  )
}

export function ChipRow({ children, className = '' }) {
  return (
    <div className={`flex gap-2 overflow-x-auto scrollbar-none pb-1 ${className}`}>
      {children}
    </div>
  )
}
