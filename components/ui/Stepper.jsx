'use client'
// components/ui/Stepper.jsx
// Stepper editorial 2026: cápsulas numeradas con estado real (Listo / Ahora / Sigue).
// Mantiene exactamente las mismas props y comportamiento de salto hacia atrás.

export default function Stepper({ steps = [], activeIndex = 0, onChange, completedIndices, contador = true }) {
  const completed = new Set(completedIndices ?? [])

  return (
    <div data-stepper-editorial="1" className="w-full max-w-2xl mx-auto mb-5">
      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, steps.length)}, minmax(0, 1fr))` }}
      >
        {steps.map((step, idx) => {
          const isActive = idx === activeIndex
          const isCompleted = completed.has(idx) && !isActive
          const clickable = !!onChange && (isCompleted || idx <= activeIndex)

          return (
            <button
              key={idx}
              type="button"
              onClick={clickable ? () => onChange(idx) : undefined}
              disabled={!clickable}
              className="rounded-[14px] px-3 py-2.5 flex items-center gap-2.5 text-left transition-all"
              style={isActive
                ? {
                    background: '#141519',
                    color: '#FFFFFF',
                    border: '1px solid rgba(245,197,24,0.42)',
                    cursor: clickable ? 'pointer' : 'default',
                  }
                : isCompleted
                  ? {
                      background: 'var(--cf-card)',
                      color: 'var(--cf-ink)',
                      border: '1px solid color-mix(in srgb, var(--cf-green-dark) 35%, var(--cf-border))',
                      cursor: clickable ? 'pointer' : 'default',
                    }
                  : {
                      background: 'var(--cf-card)',
                      color: 'var(--cf-ink-3)',
                      border: '1px solid var(--cf-border)',
                      opacity: 0.72,
                      cursor: 'default',
                    }
              }
            >
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[11px] font-extrabold"
                style={isActive
                  ? { background: '#F5C518', color: '#2B1F00' }
                  : isCompleted
                    ? { background: 'var(--cf-green-dark)', color: '#FFFFFF' }
                    : { background: 'var(--cf-fill)', color: 'var(--cf-ink-3)' }
                }
              >
                {isCompleted ? (
                  <svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M16.704 5.29a1 1 0 010 1.415l-7.997 8a1 1 0 01-1.414 0L3.296 10.71a1 1 0 011.415-1.415l3.29 3.29 7.288-7.295a1 1 0 011.415 0z" clipRule="evenodd" />
                  </svg>
                ) : (
                  idx + 1
                )}
              </span>

              <span className="min-w-0 flex-1">
                <span
                  className="block text-[10px] font-bold uppercase tracking-[0.08em]"
                  style={{
                    color: isActive
                      ? '#F5C518'
                      : isCompleted
                        ? 'var(--cf-green-dark)'
                        : 'var(--cf-ink-3)',
                  }}
                >
                  {isActive ? 'Ahora' : isCompleted ? 'Listo' : 'Sigue'}
                </span>
                <span
                  className="block text-[13px] font-bold leading-snug"
                  style={{ color: isActive ? '#FFFFFF' : 'var(--cf-ink)', overflowWrap: 'anywhere' }}
                >
                  {step?.label}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      {contador && (
        <p
          className="text-[11px] font-semibold uppercase tracking-[0.1em] text-center mt-2.5"
          style={{ color: 'var(--cf-ink-3)' }}
        >
          Paso {activeIndex + 1} de {steps.length} · {steps[activeIndex]?.label}
        </p>
      )}
    </div>
  )
}
