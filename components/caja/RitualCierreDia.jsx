'use client'
// components/caja/RitualCierreDia.jsx — Checklist guiado en 3 pasos para cerrar
// el día con tranquilidad y abrir «Tu resumen del día / semana» a un toque.
//
// 100% aditivo: NO recalcula ni toca ninguna fórmula de caja. Lee solo las
// cifras y estados ya calculados por `app/(dashboard)/caja/page.jsx`.
//
// Nota de tema claro (`app/globals.css` remapea `.text-white` en claro):
// todos los colores claros sobre fondo Obsidiana (#141519) van inline.

const VERDE = '#2FBE6A'
const ORO = '#F5C518'

function abrirResumen(vista = 'hoy') {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('cf:ver-resumen-del-dia', { detail: { vista } }))
}

function IconoPaso({ ok, numero }) {
  if (ok) {
    return (
      <span
        aria-hidden="true"
        style={{
          width: 26, height: 26, borderRadius: 999, flex: 'none',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(47,190,106,0.20)', color: VERDE,
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      </span>
    )
  }
  return (
    <span
      aria-hidden="true"
      style={{
        width: 26, height: 26, borderRadius: 999, flex: 'none',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(245,197,24,0.20)', color: ORO,
        fontSize: 12, fontWeight: 800,
      }}
    >
      {numero}
    </span>
  )
}

export default function RitualCierreDia({
  cobradores = [],
  gastosPendientes = 0,
  gastosHoy = 0,
  cobradoHoy = 0,
  cantidadPagosDia = 0,
  cierreOwner = null,
  mostrarCierreOwner = true,
  formatear = (n) => `$${Math.round(n || 0)}`,
  onIrCuadre,
  onIrGastos,
  onIrCierre,
}) {
  const tieneEquipo = cobradores.length > 0
  const cerrados = cobradores.filter((c) => c.cerrado).length
  const pendientesEquipo = cobradores.filter((c) => !c.cerrado)
  const primerPendiente = pendientesEquipo[0]?.nombre?.split(/\s+/)[0] || ''

  // Paso 1: si hay equipo, estado de sus entregas; si cobra solo, actividad de cobros hoy.
  const paso1Ok = tieneEquipo ? pendientesEquipo.length === 0 : cantidadPagosDia > 0
  const paso1Titulo = tieneEquipo ? 'Cajas del equipo' : 'Cobros de hoy'
  const paso1Detalle = tieneEquipo
    ? (pendientesEquipo.length === 0
        ? `${cerrados} de ${cobradores.length} entregaron su caja`
        : `${cerrados} de ${cobradores.length} entregaron · Falta ${pendientesEquipo.length === 1 ? primerPendiente : `${pendientesEquipo.length} cobradores`}`)
    : (cantidadPagosDia > 0
        ? `${cantidadPagosDia} ${cantidadPagosDia === 1 ? 'cobro' : 'cobros'} · ${formatear(cobradoHoy)}`
        : 'Aún no registras cobros hoy')
  const paso1Accion = tieneEquipo && !paso1Ok && onIrCuadre
    ? { texto: 'Ir a Cuadre', onClick: onIrCuadre }
    : null

  // Paso 2: gastos por aprobar (si hay pendientes) o resumen de gastos anotados.
  const paso2Ok = gastosPendientes === 0
  const paso2Titulo = tieneEquipo ? 'Gastos por aprobar' : 'Gastos del día'
  const paso2Detalle = gastosPendientes > 0
    ? `${gastosPendientes} ${gastosPendientes === 1 ? 'gasto esperando' : 'gastos esperando'} tu aprobación`
    : (gastosHoy > 0 ? `Todo al día · ${formatear(gastosHoy)}` : 'Sin gastos pendientes')
  const paso2Accion = !paso2Ok && onIrGastos
    ? { texto: 'Revisar', onClick: onIrGastos }
    : null

  // Paso 3: cierre del día del dueño (si aplica) o resumen listo.
  const paso3Ok = mostrarCierreOwner ? Boolean(cierreOwner) : (tieneEquipo ? paso1Ok && paso2Ok : true)
  const paso3Titulo = mostrarCierreOwner ? 'Mi cierre del día' : 'Resumen listo'
  const paso3Detalle = mostrarCierreOwner
    ? (cierreOwner
        ? `Contaste ${formatear(cierreOwner.totalRecogido)}`
        : 'Cuenta tu efectivo y desliza para cerrar')
    : (paso3Ok ? 'Ya puedes revisar tus cifras de hoy' : 'Completa el cuadre para cerrar tranquilo')
  const paso3Accion = mostrarCierreOwner && !cierreOwner && onIrCierre
    ? { texto: 'Cerrar caja', onClick: onIrCierre }
    : null

  const pasos = [
    { n: 1, ok: paso1Ok, titulo: paso1Titulo, detalle: paso1Detalle, accion: paso1Accion },
    { n: 2, ok: paso2Ok, titulo: paso2Titulo, detalle: paso2Detalle, accion: paso2Accion },
    { n: 3, ok: paso3Ok, titulo: paso3Titulo, detalle: paso3Detalle, accion: paso3Accion },
  ]

  const completados = pasos.filter((p) => p.ok).length
  const faltan = 3 - completados
  const pct = Math.round((completados / 3) * 100)

  const titular = completados === 3
    ? '¡Jornada lista para cerrar!'
    : (faltan === 1 ? 'Te falta 1 paso para cerrar hoy' : `Te faltan ${faltan} pasos para cerrar hoy`)

  return (
    <section
      data-ritual-cierre="1"
      aria-label="Ritual de cierre del día"
      style={{
        background: '#141519',
        color: '#FFFFFF',
        borderRadius: 22,
        border: `1px solid ${completados === 3 ? 'rgba(47,190,106,0.34)' : 'rgba(245,197,24,0.30)'}`,
        padding: '18px 18px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      {/* Cabecera */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <span style={{
            display: 'block', fontSize: 11, fontWeight: 800,
            letterSpacing: '.1em', textTransform: 'uppercase', color: ORO,
          }}>
            Cierre del día
          </span>
          <h2 style={{
            margin: '3px 0 0', fontSize: 17, fontWeight: 700, lineHeight: 1.25,
            color: '#FFFFFF',
          }}>
            {titular}
          </h2>
        </div>
        <span
          className="cf-num"
          style={{
            flex: 'none', padding: '4px 10px', borderRadius: 999,
            fontSize: 12, fontWeight: 800,
            background: completados === 3 ? 'rgba(47,190,106,0.18)' : 'rgba(245,197,24,0.18)',
            color: completados === 3 ? VERDE : ORO,
          }}
        >
          {completados} / 3
        </span>
      </div>

      {/* Barra de progreso */}
      <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
        <div style={{
          height: '100%', width: `${pct}%`, borderRadius: 999,
          background: completados === 3 ? VERDE : ORO,
          transition: 'width 0.35s cubic-bezier(.16,1,.3,1)',
        }} />
      </div>

      {/* Lista de 3 pasos */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {pasos.map((p) => (
          <div
            key={p.n}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
              padding: '10px 12px', borderRadius: 14,
              background: 'rgba(255,255,255,0.05)',
              border: `1px solid ${p.ok ? 'rgba(47,190,106,0.24)' : 'rgba(245,197,24,0.28)'}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <IconoPaso ok={p.ok} numero={p.n} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#FFFFFF', lineHeight: 1.25 }}>
                  {p.titulo}
                </div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.68)', lineHeight: 1.35, marginTop: 1 }}>
                  {p.detalle}
                </div>
              </div>
            </div>
            {p.accion && (
              <button
                type="button"
                onClick={p.accion.onClick}
                style={{
                  flex: 'none', padding: '6px 11px', borderRadius: 10, border: 0,
                  cursor: 'pointer', font: 'inherit', fontSize: 12, fontWeight: 700,
                  background: 'rgba(245,197,24,0.18)', color: ORO,
                  whiteSpace: 'nowrap',
                }}
              >
                {p.accion.texto}
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Acciones directas al Resumen del Día y Resumen Semanal */}
      <div style={{ display: 'flex', gap: 8, paddingTop: 2 }}>
        <button
          type="button"
          onClick={() => abrirResumen('hoy')}
          style={{
            flex: 1, height: 44, borderRadius: 12, border: 0, cursor: 'pointer',
            font: 'inherit', fontSize: 13, fontWeight: 800,
            background: ORO, color: '#2B1F00',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
          </svg>
          Ver resumen del día
        </button>
        <button
          type="button"
          onClick={() => abrirResumen('semana')}
          style={{
            height: 44, padding: '0 15px', borderRadius: 12, cursor: 'pointer',
            font: 'inherit', fontSize: 13, fontWeight: 700,
            background: 'rgba(255,255,255,0.08)', color: '#FFFFFF',
            border: '1px solid rgba(255,255,255,0.16)',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            whiteSpace: 'nowrap',
          }}
        >
          Semana
        </button>
      </div>
    </section>
  )
}
