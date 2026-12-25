'use client'

// components/clientes/ReporteCliente.jsx — «¿LE PRESTO?», EN UNA TARJETA.
//
// Sale en tres sitios y es la MISMA pieza en los tres, para que no digan cosas
// distintas del mismo cliente:
//   · la ficha del cliente,
//   · «nuevo cliente», al escribir la cédula,
//   · «nuevo préstamo», al elegir el cliente.
//
// Lo pidió el mejor cliente del dueño (2 nov 2026): que sus cobradores no le
// presten a gente que paga mal, y además saber si quedó mal en otros negocios
// de Control Finanzas. La regla: lib/reporte-cliente.js.
//
// ⚠ SIEMPRE SE VE. El «score» de antes no pintaba nada si no había reportes,
// y como casi nunca los había, la función parecía borrada. Ahora el caso
// tranquilo sale en una tarjeta corta («Sin historial» / «Buen historial») y
// el malo sale grande, con cada motivo en su renglón.
//
// ⚠ El estado va en el RIEL y en la PASTILLA, nunca tiñendo la tarjeta
// (DESIGN.md · decisión 4).

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Pastilla } from '@/components/cf/primitivos'
import { PLANES_CONFIG } from '@/lib/planes'

const RIEL = { rojo: 'var(--cf-red)', ambar: 'var(--cf-gold)', verde: 'var(--cf-green)', nuevo: 'var(--cf-border-strong)' }
const PASTILLA = { rojo: 'mora', ambar: 'atraso', verde: 'aldia', nuevo: 'neutro' }
const TINTA = { rojo: 'var(--cf-red-dark)', ambar: 'var(--cf-gold-text-2)', verde: 'var(--cf-green-dark)' }
const LETRA = { verde: 'A', ambar: 'B', rojo: 'C' }
const CAJA_LETRA = {
  verde: { bg: 'var(--cf-green-pill-bg)', bd: 'var(--cf-green-pill-border)', fg: 'var(--cf-green-dark)' },
  ambar: { bg: 'var(--cf-gold-bg)',       bd: 'var(--cf-gold-border)',       fg: 'var(--cf-gold-text-2)' },
  rojo:  { bg: 'var(--cf-red-pill-bg)',   bd: 'var(--cf-red-pill-border)',   fg: 'var(--cf-red-dark)' },
}

function Escudo({ nivel }) {
  const letra = LETRA[nivel]
  if (letra) {
    const c = CAJA_LETRA[nivel]
    return (
      <span
        aria-hidden="true"
        style={{
          width: 34, height: 34, minWidth: 34, borderRadius: 10, flex: 'none',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          background: c.bg, border: `1px solid ${c.bd}`, color: c.fg,
          fontSize: 15, fontWeight: 800, letterSpacing: '-.02em',
        }}
      >
        {letra}
      </span>
    )
  }
  const color = TINTA[nivel] ?? 'var(--cf-ink-3)'
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none', marginTop: 1 }}>
      <path d="M12 2.714A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.75c0 5.592 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
      <path d="M9 12.75L11.25 15 15 9.75" />
    </svg>
  )
}

/**
 * Bloque de verificación con otros prestamistas cuando el plan no lo incluye.
 * Nunca revela nombres de negocios ni montos: solo avisa si hay alerta o
 * historial disponible para que el dueño decida desbloquearlo antes de prestar.
 */
function AvisoOtrosBloqueado({ bloqueado, esOwner, nombrePlan, compacto = false }) {
  const hayAlerta = Boolean(bloqueado?.hayAlerta)
  const hayRegistros = Boolean(bloqueado?.hayRegistros)

  if (hayAlerta || hayRegistros) {
    return (
      <div
        data-otros-bloqueado={hayAlerta ? 'alerta' : 'registros'}
        style={{
          position: 'relative', overflow: 'hidden',
          borderRadius: 14, padding: '14px 14px 13px',
          background: '#141519',
          border: hayAlerta ? '1px solid rgba(231,164,0,0.45)' : '1px solid rgba(231,164,0,0.32)',
          color: '#FFFFFF',
          display: 'flex', flexDirection: 'column', gap: 9,
        }}
      >
        <span aria-hidden="true" style={{
          position: 'absolute', top: -40, right: -30, width: 130, height: 130,
          borderRadius: 999, pointerEvents: 'none',
          background: 'radial-gradient(circle, rgba(231,164,0,0.22) 0%, transparent 70%)',
        }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            height: 22, padding: '0 9px', borderRadius: 999, fontSize: 11, fontWeight: 700,
            ...(hayAlerta
              ? { background: 'rgba(239,68,68,0.22)', border: '1px solid rgba(248,113,113,0.45)', color: '#FCA5A5' }
              : { background: 'rgba(231,164,0,0.18)', border: '1px solid rgba(231,164,0,0.4)', color: '#F5C518' }),
          }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0110 0v4" />
            </svg>
            {hayAlerta ? 'Alerta en otros negocios' : 'Tiene historial en otros negocios'}
          </span>
          <span style={{ fontSize: 11, fontWeight: 700, color: '#F5C518' }}>Plan {nombrePlan}</span>
        </div>

        <p style={{ position: 'relative', margin: 0, fontSize: 13, fontWeight: 700, lineHeight: 1.4, color: '#FFFFFF' }}>
          {hayAlerta
            ? 'Esta cédula tiene un reporte de impago en otro negocio de Control Finanzas.'
            : 'Esta cédula ya aparece registrada en otros negocios de Control Finanzas.'}
        </p>

        <p style={{ position: 'relative', margin: 0, fontSize: 12, lineHeight: 1.4, color: 'rgba(255,255,255,0.72)' }}>
          {hayAlerta
            ? `Sube al plan ${nombrePlan} para ver el detalle antes de prestarle. Nunca se dice quién prestó ni cuánto.`
            : `Sube al plan ${nombrePlan} para ver cómo ha pagado con otros prestamistas. Nunca se dice quién prestó ni cuánto.`}
        </p>

        {esOwner ? (
          <Link
            href="/configuracion/plan?elegir=standard"
            style={{
              position: 'relative', height: 40, borderRadius: 11,
              background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              fontSize: 13, fontWeight: 700, textDecoration: 'none',
            }}
          >
            {hayAlerta ? `Ver historial con ${nombrePlan}` : `Desbloquear con ${nombrePlan}`}
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>
        ) : (
          <span style={{ position: 'relative', fontSize: 12, color: 'rgba(255,255,255,0.68)' }}>
            Avísale al administrador: esta verificación se activa en el plan {nombrePlan}.
          </span>
        )}
      </div>
    )
  }

  if (compacto && !esOwner) return null

  return (
    <div
      data-otros-bloqueado="descubrir"
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap',
        paddingTop: compacto ? 10 : 0,
        borderTop: compacto ? '1px solid var(--cf-hairline)' : 0,
        fontSize: 12, lineHeight: 1.45, color: 'var(--cf-ink-3)',
      }}
    >
      <span>
        Saber cómo paga con otros prestamistas viene desde el plan {nombrePlan}.
      </span>
      {esOwner && (
        <Link
          href="/configuracion/plan?elegir=standard"
          style={{ color: 'var(--cf-gold-dark)', fontWeight: 700, whiteSpace: 'nowrap', textDecoration: 'none' }}
        >
          Ver planes ›
        </Link>
      )}
    </div>
  )
}

/** «RUTA # 1» tal cual; «Norte» → «la ruta Norte». */
const dondeEsta = (ruta) => (ruta ? (/^\s*ruta\b/i.test(ruta) ? ruta : `la ruta ${ruta}`) : 'otra ruta')

function Etiqueta({ children }) {
  return (
    <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--cf-ink-2)' }}>
      {children}
    </span>
  )
}

function Renglon({ tono, children }) {
  return (
    <li style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontSize: 13, lineHeight: 1.45, color: 'var(--cf-ink)' }}>
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: 999, marginTop: 6, flex: 'none', background: TINTA[tono] ?? 'var(--cf-ink-4)' }} />
      <span>{children}</span>
    </li>
  )
}

/**
 * @param {object} p
 * @param {string} [p.cedula]     se consulta al escribirla (con espera)
 * @param {string} [p.clienteId]  se consulta al elegirlo
 * @param {'ficha'|'nuevo-cliente'|'prestamo'} p.contexto
 * @param {boolean} [p.esOwner]   el dueño ve el enlace para subir de plan
 */
export default function ReporteCliente({ cedula, clienteId, contexto, esOwner = false, rutaId = null, style }) {
  const [r, setR] = useState(null)
  // El cobrador que se topa con una cédula que ya es de otra ruta le avisa al
  // dueño: null → 'enviando' → 'avisado' | 'error'.
  const [aviso, setAviso] = useState(null)

  // En «nuevo cliente» la ruta elegida cambia la respuesta: ya tiene ficha ahí, o se registra también en ella.
  const clave = clienteId ? `c:${clienteId}` : cedula?.trim()?.length >= 6 ? `d:${cedula.trim()}|${rutaId ?? ''}` : null
  useEffect(() => {
    setAviso(null)
    if (!clave) { setR(null); return }
    const ctrl = new AbortController()
    const url = clienteId
      ? `/api/clientes/reporte?clienteId=${encodeURIComponent(clienteId)}`
      : `/api/clientes/reporte?cedula=${encodeURIComponent(cedula.trim())}${rutaId ? `&rutaId=${encodeURIComponent(rutaId)}` : ''}`
    // Al escribir la cédula se espera a que deje de teclear; al elegir, no.
    const t = setTimeout(() => {
      fetch(url, { signal: ctrl.signal, cache: 'no-store' })
        .then((x) => (x.ok ? x.json() : null))
        .then((d) => setR(d?.nivel ? d : null))
        .catch(() => {})
    }, clienteId ? 0 : 450)
    return () => { clearTimeout(t); ctrl.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])

  if (!r) return null

  async function avisar(id) {
    setAviso('enviando')
    try {
      const x = await fetch('/api/clientes/reporte', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clienteId: id }),
      })
      setAviso(x.ok ? 'avisado' : 'error')
    } catch { setAviso('error') }
  }

  const malo = r.nivel === 'rojo' || r.nivel === 'ambar'
  const existente = contexto === 'nuevo-cliente' ? r.existente : null
  const nombrePlan = PLANES_CONFIG.standard?.nombre ?? 'Profesional'
  const sinPropio = !r.propio.length
  const textoPropio = existente || contexto !== 'nuevo-cliente'
    ? 'Todavía no ha terminado ningún préstamo contigo.'
    : 'No está en tu negocio.'
  const textoOtros = r.negocios > 0
    ? null
    : 'No aparece en otros negocios de Control Finanzas.'

  /* LA TARJETA CORTA: nada que temer en tu negocio. Si en otros negocios hay
     alerta o historial (en plan sin acceso), se muestra igual el bloque de
     verificación con otros prestamistas para que el dueño nunca preste a ciegas. */
  if (!malo && !existente) {
    const resumen = [
      ...(r.propio.length ? r.propio.map((l) => l.texto) : [textoPropio]),
      ...(r.conOtros ? (r.otros.length ? [`En ${r.negocios === 1 ? 'otro negocio' : `${r.negocios} negocios`} de Control Finanzas: ${r.otros.map((l) => l.texto.toLowerCase()).join(', ')}`] : [textoOtros]) : []),
    ]
    return (
      <section data-reporte-cliente={r.nivel} aria-label="Reporte del cliente" style={{
        position: 'relative', display: 'flex', flexDirection: 'column', gap: 12,
        background: 'var(--cf-card)', border: '1px solid var(--cf-border)', borderRadius: 'var(--cf-r-card)',
        padding: '14px 16px 14px 19px', ...style,
      }}>
        <span aria-hidden style={{ position: 'absolute', left: 0, top: 14, bottom: 14, width: 4, borderRadius: 999, background: RIEL[r.nivel] }} />
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <Escudo nivel={r.nivel} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--cf-ink)' }}>Reporte del cliente</span>
              <Pastilla tono={PASTILLA[r.nivel]}>{r.pastilla}</Pastilla>
            </div>
            <span style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--cf-ink-3)' }}>{resumen.join(' · ')}</span>
          </div>
        </div>
        {!r.conOtros && (
          <AvisoOtrosBloqueado bloqueado={r.otrosBloqueado} esOwner={esOwner} nombrePlan={nombrePlan} compacto />
        )}
      </section>
    )
  }

  return (
    <section data-reporte-cliente={r.nivel} role={malo ? 'alert' : 'status'} aria-label="Reporte del cliente" style={{
      position: 'relative', display: 'flex', flexDirection: 'column', gap: 14,
      background: 'var(--cf-card)', border: `1px solid ${malo ? 'var(--cf-border-strong)' : 'var(--cf-border)'}`,
      borderRadius: 'var(--cf-r-card)', padding: '16px 18px 16px 21px', ...style,
    }}>
      <span aria-hidden style={{ position: 'absolute', left: 0, top: 16, bottom: 16, width: 4, borderRadius: 999, background: RIEL[r.nivel] }} />

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <Escudo nivel={r.nivel} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <Etiqueta>Reporte del cliente</Etiqueta>
            <Pastilla tono={PASTILLA[r.nivel]}>{r.pastilla}</Pastilla>
          </div>
          <span style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3, color: TINTA[r.nivel] ?? 'var(--cf-ink)' }}>
            {!existente ? r.titulo
              : existente.caso === 'otra' ? `Ya es cliente en ${dondeEsta(existente.ruta)}`
              : 'Esta cédula ya está en tu negocio'}
          </span>
          {existente && (
            <span style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--cf-ink-2)' }}>
              Es de <strong>{existente.nombre}</strong>{existente.ruta ? `, en ${dondeEsta(existente.ruta)}` : ''}.{' '}
              {/* ⚠ UNA PERSONA PUEDE TENER FICHA EN DOS RUTAS (5 nov 2026): si paga
                  bien se registra también aquí, con la misma cédula; si paga mal,
                  solo el dueño. La decisión es `casoDeLaCedula`, la del servidor. */}
              {existente.caso === 'otra'
                ? <>{{
                      rojo: 'Paga mal, pero como administrador puedes registrarlo también en esta ruta, con la misma cédula.',
                      ambar: 'Se atrasa a veces, pero puedes registrarlo también en esta ruta, con la misma cédula.',
                      verde: 'Paga bien: si lo guardas, queda también en esta ruta, con la misma cédula.',
                    }[r.nivel] ?? 'Si lo guardas, queda también en esta ruta, con la misma cédula.'}{' '}
                    Cada ruta cobra su préstamo, y un clavo en cualquiera de las dos se ve en las dos.{' '}
                    {esOwner && <Link href={`/clientes/${existente.id}`} style={{ color: 'var(--cf-gold-dark)', fontWeight: 700 }}>Ver su ficha</Link>}</>
                : existente.caso === 'bloqueada'
                  ? 'Paga mal, así que no puedes registrarlo en tu ruta: solo el administrador puede.'
                  : existente.eliminado
                    ? 'Lo habías borrado: si lo guardas, vuelve a quedar activo con su historial.'
                    : <>No hace falta crearlo otra vez.{' '}
                        {/* Al cobrador de otra ruta la ficha le daría «no encontrado». */}
                        {esOwner && <Link href={`/clientes/${existente.id}`} style={{ color: 'var(--cf-gold-dark)', fontWeight: 700 }}>Ver su ficha</Link>}</>}
            </span>
          )}
          {/* EL COBRADOR, QUE NO PUEDE CREARLO NI ABRIR SU FICHA: si es de su
              ruta va a prestarle (con clavo le pedirá permiso allí); si es de
              otra, le avisa al dueño (2 nov 2026). */}
          {existente && !existente.eliminado && !esOwner && existente.caso !== 'otra' && (
            existente.tuyo
              ? (
                <Link href={`/prestamos/nuevo?clienteId=${existente.id}`} data-reporte-accion="prestarle"
                  style={{ alignSelf: 'flex-start', marginTop: 4, height: 36, padding: '0 16px', display: 'inline-flex', alignItems: 'center', borderRadius: 10, fontSize: 13, fontWeight: 700, background: 'var(--cf-ink)', color: 'var(--cf-surface)' }}>
                  Ir a prestarle
                </Link>
              )
              : aviso === 'avisado'
                ? (
                  <span role="status" data-reporte-accion="avisado" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 13, fontWeight: 600, color: 'var(--cf-green-dark)' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5" /></svg>
                    Le avisamos al administrador.
                  </span>
                )
                : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 4 }}>
                    <button type="button" onClick={() => avisar(existente.id)} disabled={aviso === 'enviando'} data-reporte-accion="avisar"
                      style={{ height: 36, padding: '0 16px', borderRadius: 10, fontSize: 13, fontWeight: 700, background: 'var(--cf-ink)', color: 'var(--cf-surface)', opacity: aviso === 'enviando' ? 0.6 : 1 }}>
                      {aviso === 'enviando' ? 'Avisando…' : 'Avisarle al administrador'}
                    </button>
                    {aviso === 'error' && <span style={{ fontSize: 12, color: 'var(--cf-red-dark)' }}>No se pudo avisar. Revisa la señal.</span>}
                  </div>
                )
          )}
          {malo && contexto === 'prestamo' && (
            <span style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--cf-ink-2)' }}>
              Revísalo antes de prestarle.
            </span>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 12, borderTop: '1px solid var(--cf-hairline)' }}>
        <Etiqueta>En tu negocio</Etiqueta>
        <ul style={{ display: 'flex', flexDirection: 'column', gap: 6, margin: 0, padding: 0, listStyle: 'none' }}>
          {sinPropio
            ? <Renglon tono={null}>{textoPropio}</Renglon>
            : r.propio.map((l, i) => <Renglon key={i} tono={l.tono}>{l.texto}</Renglon>)}
        </ul>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 12, borderTop: '1px solid var(--cf-hairline)' }}>
        <Etiqueta>
          En otros negocios de Control Finanzas{r.conOtros && r.negocios > 0 ? ` · ${r.negocios}` : ''}
        </Etiqueta>
        {r.conOtros ? (
          <>
            <ul style={{ display: 'flex', flexDirection: 'column', gap: 6, margin: 0, padding: 0, listStyle: 'none' }}>
              {r.otros.length
                ? r.otros.map((l, i) => <Renglon key={i} tono={l.tono}>{l.texto}</Renglon>)
                : <Renglon tono={null}>{textoOtros ?? 'Aparece, pero sin préstamos que contar.'}</Renglon>}
            </ul>
            {r.negocios > 0 && (
              <span style={{ fontSize: 11, color: 'var(--cf-ink-3)' }}>No se dice quién le prestó ni cuánto.</span>
            )}
          </>
        ) : (
          <AvisoOtrosBloqueado bloqueado={r.otrosBloqueado} esOwner={esOwner} nombrePlan={nombrePlan} />
        )}
      </div>
    </section>
  )
}
