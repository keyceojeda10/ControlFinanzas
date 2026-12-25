'use client'
// components/ui/PlanGate.jsx — la pantalla de «esto es de otro plan».
//
// ══ POR QUÉ ESTÁ AQUÍ Y NO DENTRO DE UNA PÁGINA ═══════════════════════════
//
// Vivía dentro de `app/(dashboard)/reportes/page.jsx`. Al cerrar Analíticas y
// el ranking hacían falta tres, y copiarla tres veces es cómo se acaba con tres
// pantallas que dicen cosas distintas del mismo plan.
//
// ⚠ Y hace falta que exista. Sin ella, un negocio en plan Inicial que abre
// Analíticas recibe un 403 del API y la pantalla dice **«No pudimos cargar tus
// números. Revisa la conexión»**: le echa la culpa a su internet por algo que
// es del plan.

/**
 * @param {string}   titulo       Qué es lo que está detrás del plan.
 * @param {string}   texto        Una línea de para qué sirve. Sin promesas.
 * @param {string[]} incluye      Lo que se lleva quien sube. Máximo cinco.
 * @param {string}   [planSugerido] Si se indica ('basic'|'growth'|'standard'|'professional'), pre-selecciona ese plan.
 */
export default function PlanGate({
  titulo = 'Reportes y análisis',
  texto = 'Mira cómo va tu negocio con los números al día.',
  incluye = [],
  planSugerido = null,
}) {
  const href = planSugerido
    ? `/configuracion/plan?elegir=${encodeURIComponent(planSugerido)}`
    : '/configuracion/plan?vista=planes'

  return (
    <div className="max-w-xl mx-auto mt-6 px-1">
      <div
        data-plan-gate="1"
        className="relative overflow-hidden p-6 space-y-5"
        style={{
          borderRadius: 22,
          background: '#141519',
          border: '1px solid rgba(231,164,0,0.36)',
          boxShadow: '0 16px 36px rgba(20,21,25,0.22)',
          color: '#FFFFFF',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            position: 'absolute', top: -55, right: -40, width: 190, height: 190,
            borderRadius: 999, pointerEvents: 'none',
            background: 'radial-gradient(circle, rgba(231,164,0,0.26) 0%, transparent 70%)',
          }}
        />

        <div className="relative flex items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-[0.06em]"
            style={{
              background: 'rgba(231,164,0,0.16)',
              border: '1px solid rgba(231,164,0,0.4)',
              color: '#F5C518',
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0110 0v4" />
            </svg>
            Incluido en plan superior
          </span>
        </div>

        <div className="relative space-y-1.5">
          <p className="text-[22px] font-bold leading-tight" style={{ color: '#FFFFFF', letterSpacing: '-.015em' }}>
            {titulo}
          </p>
          <p className="text-[14px] leading-relaxed" style={{ color: 'rgba(255,255,255,0.72)' }}>
            {texto}
          </p>
        </div>

        {incluye.length > 0 && (
          <div
            className="relative rounded-[16px] p-4 flex flex-col gap-3"
            style={{
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
            }}
          >
            {incluye.slice(0, 5).map((linea) => (
              <div key={linea} className="flex items-center gap-3">
                <span
                  className="w-5 h-5 rounded-[6px] flex items-center justify-center shrink-0"
                  style={{ background: 'rgba(22,163,74,0.24)', color: '#86EFAC' }}
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                </span>
                <span className="text-[13px] leading-snug" style={{ color: 'rgba(255,255,255,0.92)' }}>
                  {linea}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="relative space-y-2.5 pt-1">
          <a
            href={href}
            className="w-full h-12 rounded-[14px] inline-flex items-center justify-center gap-2 text-[14px] font-bold transition-transform active:scale-[0.985]"
            style={{ background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)', textDecoration: 'none' }}
          >
            Ver planes y desbloquear
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </a>
          <p className="text-center text-[12px]" style={{ color: 'rgba(255,255,255,0.55)' }}>
            Activación inmediata · Pagando el año llevas 2 meses gratis
          </p>
        </div>
      </div>
    </div>
  )
}
