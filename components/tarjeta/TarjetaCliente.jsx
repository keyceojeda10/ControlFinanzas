// components/tarjeta/TarjetaCliente.jsx — LA CARTULINA, EN EL CELULAR DEL CLIENTE.
//
// Se pinta en el servidor, sin sesión ni hooks de la app. Tres preguntas: cuánto me
// falta, cuándo me toca y qué he pagado. Va a nombre de quien presta: el software
// sale solo al pie, diciendo lo que es.

import { formatMoney, formatFechaCorta, formatFechaCalendario } from '@/lib/i18n'
import AvisarPago from '@/components/tarjeta/AvisarPago'

/** Los que se ven de entrada; el resto, tras «Ver todos». */
const PAGOS_A_LA_VISTA = 10
const CASILLAS_CARTULINA = 10

const CAJA = {
  background: 'var(--cf-card)',
  border: '1px solid var(--cf-border)',
  borderRadius: 'var(--cf-r-card)',
}
const ROTULO = {
  fontSize: 11,
  fontWeight: 800,
  letterSpacing: '.07em',
  textTransform: 'uppercase',
  color: 'var(--cf-ink-3)',
}
const CIFRA = {
  fontFamily: 'var(--font-space-grotesk), system-ui',
  fontWeight: 700,
}

function IconoVisto({ size = 13, strokeWidth = 2.8 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 13l4 4L19 7" />
    </svg>
  )
}

function IconoReloj({ size = 12 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4l2.5 1.5" />
    </svg>
  )
}

function IconoCalendario() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  )
}

function inicialDelNegocio(negocio) {
  const limpio = String(negocio ?? '').trim().replace(/^[^\p{L}\p{N}]+/u, '')
  return (limpio[0] || 'C').toLocaleUpperCase('es')
}

function FilaPago({ p, country, timezone, esUltimo }) {
  const detalle = [p.medio, p.recibio ? `recibió ${p.recibio}` : null].filter(Boolean).join(' · ')
  const esRecargo = p.signo === '+'
  const esDescuento = p.signo === '-'

  const iconoBg = esRecargo
    ? 'var(--cf-red-pill-bg)'
    : esDescuento
      ? 'var(--cf-gold-tint)'
      : 'var(--cf-green-pill-bg)'
  const iconoColor = esRecargo
    ? 'var(--cf-red-dark)'
    : esDescuento
      ? 'var(--cf-gold-text)'
      : 'var(--cf-green-dark)'

  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
      padding: '12px 18px', borderTop: '1px solid var(--cf-hairline)',
      background: esUltimo && !p.signo ? 'color-mix(in srgb, var(--cf-green) 4%, var(--cf-card))' : undefined,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <div style={{
          width: 28, height: 28, borderRadius: 8, flex: 'none',
          background: iconoBg, color: iconoColor,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 13, fontWeight: 800,
        }}>
          {p.signo ? p.signo : <IconoVisto size={13} strokeWidth={2.6} />}
        </div>
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="cf-num" style={{ fontSize: 14, fontWeight: 700, color: 'var(--cf-ink)' }}>
              {formatFechaCorta(p.fecha, country, timezone)}
            </span>
            {esUltimo && !p.signo && (
              <span style={{
                fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 999,
                background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)',
              }}>Último</span>
            )}
          </div>
          <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--cf-ink-3)' }}>
            {[p.signo ? p.titulo : null, detalle].filter(Boolean).join(' · ')}
          </span>
        </div>
      </div>
      <span className="cf-fig" style={{
        ...CIFRA, fontSize: 15, letterSpacing: '-.02em', flex: 'none',
        color: esRecargo ? 'var(--cf-red-dark)' : 'var(--cf-ink)',
      }}>
        {p.signo}{formatMoney(p.monto, country)}
      </span>
    </div>
  )
}

function CartulinaAvance({ porcentaje }) {
  const pct = Math.max(0, Math.min(100, Math.round(porcentaje ?? 0)))
  const llenas = Math.round((pct / 100) * CASILLAS_CARTULINA)

  return (
    <div style={{
      borderRadius: 12,
      padding: '11px 12px',
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
      backgroundColor: 'var(--cf-cartulina, #FBF6E9)',
      border: '1px solid var(--cf-cartulina-canto, #E6DCC2)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{
          fontSize: 10, fontWeight: 800, letterSpacing: '.08em',
          textTransform: 'uppercase', color: '#7A5800',
        }}>Tu cartulina de avance</span>
        <span className="cf-num" style={{ fontSize: 12, fontWeight: 700, color: '#0D7A3C' }}>
          {pct}% completado
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Avance del crédito: ${pct}%`}
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${CASILLAS_CARTULINA}, minmax(0, 1fr))`,
          gap: 4,
        }}
      >
        {Array.from({ length: CASILLAS_CARTULINA }, (_, i) => {
          const ok = i < llenas
          return (
            <div
              key={i}
              style={{
                height: 22,
                borderRadius: 6,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: ok ? '#12A150' : 'rgba(120,90,30,.08)',
                border: `1px solid ${ok ? '#0D7A3C' : 'rgba(120,90,30,.18)'}`,
                color: '#FFFFFF',
              }}
            >
              {ok ? (
                <IconoVisto size={11} strokeWidth={3} />
              ) : (
                <span style={{ width: 4, height: 4, borderRadius: 999, background: 'rgba(120,90,30,.28)' }} />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Credito({ p, country, timezone, ocultarSaldo, nombre }) {
  const aLaVista = p.pagos.slice(0, PAGOS_A_LA_VISTA)
  const resto = p.pagos.slice(PAGOS_A_LA_VISTA)
  const totalAbonos = p.pagos.filter((x) => !x.signo).length
  const enMora = !p.pagado && p.diasMora > 0

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {p.referencia && (
        <h2 style={{ margin: '2px 2px 0', fontSize: 15, fontWeight: 700, color: 'var(--cf-ink)' }}>
          {p.referencia}
        </h2>
      )}

      {/* Tarjeta principal del crédito */}
      {p.pagado ? (
        <div style={{
          background: 'linear-gradient(155deg, #1C1E24 0%, #15161A 100%)',
          border: '1px solid rgba(231,164,0,.45)',
          borderRadius: 'var(--cf-r-card)',
          padding: 20,
          color: '#FFFFFF',
          position: 'relative',
          overflow: 'hidden',
          boxShadow: '0 12px 28px -14px rgba(0,0,0,.35)',
        }}>
          <div
            aria-hidden="true"
            style={{
              position: 'absolute', top: -28, right: -28, width: 120, height: 120, borderRadius: 999,
              background: 'radial-gradient(circle, rgba(231,164,0,.28) 0%, transparent 70%)',
              pointerEvents: 'none',
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, position: 'relative' }}>
            <div style={{
              width: 42, height: 42, borderRadius: 12, flex: 'none',
              background: 'rgba(18,161,80,.18)', border: '1px solid rgba(47,190,106,.4)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#5CE094',
            }}>
              <IconoVisto size={22} strokeWidth={2.6} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{
                fontSize: 10, fontWeight: 800, letterSpacing: '.09em',
                textTransform: 'uppercase', color: '#F5B824',
              }}>Paz y salvo · Crédito completado</div>
              <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-.01em', marginTop: 2 }}>
                {nombre ? `¡Todo pagado, ${nombre}!` : '¡Crédito pagado!'}
              </div>
            </div>
          </div>
          <div style={{
            display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12,
            paddingTop: 12, borderTop: '1px solid rgba(255,255,255,.10)', position: 'relative',
          }}>
            <span className="cf-num" style={{ fontSize: 12, color: '#A3A8B2' }}>
              Total cancelado ({totalAbonos} {totalAbonos === 1 ? 'pago' : 'pagos'})
            </span>
            <span data-tarjeta="pagado" className="cf-fig" style={{ ...CIFRA, fontSize: 20, color: '#F5B824' }}>
              {formatMoney(p.yaPagado, country)}
            </span>
          </div>
        </div>
      ) : ocultarSaldo ? (
        <div style={{
          ...CAJA, padding: 20, display: 'flex', flexDirection: 'column', gap: 10,
          boxShadow: '0 8px 22px -16px rgba(0,0,0,.18)',
        }}>
          <span style={ROTULO}>Total que has pagado</span>
          <span data-tarjeta="pagado" className="cf-fig" style={{
            ...CIFRA, fontSize: 34, letterSpacing: '-.035em', lineHeight: 1, color: 'var(--cf-ink)',
          }}>
            {formatMoney(p.yaPagado, country)}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--cf-green-dark)' }}>
            <IconoVisto size={14} strokeWidth={2.5} />
            <span className="cf-num">
              {totalAbonos} {totalAbonos === 1 ? 'abono registrado' : 'abonos registrados'} en tu historial
            </span>
          </div>
        </div>
      ) : (
        <div style={{
          ...CAJA, padding: 20, display: 'flex', flexDirection: 'column', gap: 14,
          position: 'relative', overflow: 'hidden',
          boxShadow: '0 8px 22px -16px rgba(0,0,0,.18)',
        }}>
          {/* Riel lateral de estado (4px — DESIGN.md regla #4) */}
          <span
            aria-hidden="true"
            style={{
              position: 'absolute', left: 0, top: 0, bottom: 0, width: 4,
              background: enMora ? 'var(--cf-red)' : 'var(--cf-green)',
            }}
          />
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <span style={ROTULO}>Te falta pagar</span>
              <span data-tarjeta="saldo" className="cf-fig" style={{
                ...CIFRA, fontSize: 34, letterSpacing: '-.035em', lineHeight: 1, color: 'var(--cf-ink)',
              }}>
                {formatMoney(p.saldo, country)}
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3 }}>
              <span style={{ ...ROTULO, fontSize: 10 }}>Ya pagaste</span>
              <strong data-tarjeta="pagado" className="cf-fig" style={{
                ...CIFRA, fontSize: 16, color: 'var(--cf-green-dark)',
              }}>
                {formatMoney(p.yaPagado, country)}
              </strong>
            </div>
          </div>

          {enMora && (
            <div>
              <span className="cf-num" style={{
                display: 'inline-flex', alignItems: 'center', gap: 5, height: 24, padding: '0 10px', borderRadius: 11,
                background: 'var(--cf-red-pill-bg)', border: '1px solid var(--cf-red-pill-border)',
                fontSize: 11, fontWeight: 700, color: 'var(--cf-red-dark)',
              }}>
                <IconoReloj size={12} />
                {p.diasMora === 1 ? '1 día de atraso' : `${p.diasMora} días de atraso`}
              </span>
            </div>
          )}

          {/* ⚠ EN PRÉSTAMOS DE PAGO ÚNICO NO VA CARTULINA NI BARRA: marcaría 0% todo el plazo. */}
          {!p.esUnico && p.porcentaje != null && (
            <CartulinaAvance porcentaje={p.porcentaje} />
          )}
        </div>
      )}

      {/* Próxima cuota */}
      {p.proxima && (
        <div style={{
          ...CAJA, padding: '16px 18px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <div style={{
              width: 40, height: 40, borderRadius: 12, flex: 'none',
              background: enMora ? 'var(--cf-red-pill-bg)' : 'var(--cf-gold-tint)',
              color: enMora ? 'var(--cf-red-dark)' : 'var(--cf-gold-text)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <IconoCalendario />
            </div>
            <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={ROTULO}>Tu próxima cuota</span>
              {p.proxima.fecha && (
                <span className="cf-num" style={{
                  fontSize: 13, fontWeight: 600,
                  color: enMora ? 'var(--cf-red-dark)' : 'var(--cf-ink)',
                }}>
                  {formatFechaCalendario(p.proxima.fecha, country)}
                </span>
              )}
            </div>
          </div>
          {p.proxima.monto > 0 && (
            <span data-tarjeta="cuota" className="cf-fig" style={{
              ...CIFRA, fontSize: 24, letterSpacing: '-.03em', lineHeight: 1, flex: 'none',
            }}>
              {formatMoney(p.proxima.monto, country)}
            </span>
          )}
        </div>
      )}

      {/* Historial de pagos */}
      <div style={{ ...CAJA, overflow: 'hidden' }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          padding: '15px 18px 11px',
        }}>
          <span style={ROTULO}>Tus pagos</span>
          <span className="cf-num" style={{
            fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
            background: 'var(--cf-fill)', color: 'var(--cf-ink-2)',
          }}>
            {p.pagos.length} {p.pagos.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>
        {p.pagos.length === 0 && (
          <p style={{
            margin: 0, padding: '12px 18px 16px', borderTop: '1px solid var(--cf-hairline)',
            fontSize: 14, color: 'var(--cf-ink-2)',
          }}>
            Todavía no hay pagos registrados.
          </p>
        )}
        {aLaVista.map((x, i) => (
          <FilaPago key={x.id} p={x} country={country} timezone={timezone} esUltimo={i === 0} />
        ))}
        {resto.length > 0 && (
          <details>
            <summary style={{
              padding: '14px 18px', borderTop: '1px solid var(--cf-hairline)', cursor: 'pointer',
              fontSize: 14, fontWeight: 700, color: 'var(--cf-gold-dark)',
            }}>
              Ver todos mis pagos ({p.pagos.length})
            </summary>
            {resto.map((x) => (
              <FilaPago key={x.id} p={x} country={country} timezone={timezone} esUltimo={false} />
            ))}
          </details>
        )}
      </div>
    </section>
  )
}

function PillEstadoCabecera({ prestamos }) {
  if (!prestamos.length) return null
  const vivos = prestamos.filter((p) => !p.pagado)
  if (vivos.length === 0) {
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 999, flex: 'none',
        background: 'rgba(18,161,80,.18)', border: '1px solid rgba(47,190,106,.35)',
        color: '#5CE094', fontSize: 11, fontWeight: 700,
      }}>
        <IconoVisto size={12} strokeWidth={2.8} />
        Paz y salvo
      </span>
    )
  }
  const maxMora = Math.max(...vivos.map((p) => p.diasMora || 0))
  if (maxMora > 0) {
    return (
      <span className="cf-num" style={{
        display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 999, flex: 'none',
        background: 'rgba(229,72,77,.18)', border: '1px solid rgba(240,87,92,.40)',
        color: '#FF8589', fontSize: 11, fontWeight: 700,
      }}>
        <IconoReloj size={12} />
        {maxMora === 1 ? '1 día de atraso' : `${maxMora} días de atraso`}
      </span>
    )
  }
  const totalPagos = vivos.reduce((s, p) => s + p.pagos.filter((x) => !x.signo).length, 0)
  return (
    <span className="cf-num" style={{
      display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 999, flex: 'none',
      background: 'rgba(18,161,80,.16)', border: '1px solid rgba(47,190,106,.32)',
      color: '#5CE094', fontSize: 11, fontWeight: 700,
    }}>
      <IconoVisto size={12} strokeWidth={2.8} />
      {totalPagos > 0 ? `Al día · ${totalPagos} ${totalPagos === 1 ? 'pago' : 'pagos'}` : 'Al día'}
    </span>
  )
}

export default function TarjetaCliente({ tarjeta, token }) {
  const { negocio, nombre, country, timezone, ocultarSaldo, prestamos, ejemplo } = tarjeta
  const hayVivo = prestamos.some((p) => !p.pagado)

  return (
    <main style={{ minHeight: '100dvh', background: 'var(--cf-surface)', color: 'var(--cf-ink)' }}>
      <div style={{ maxWidth: 480, margin: '0 auto', paddingBottom: 32 }}>
        {/* Cabecera negra fija 2026 con brillo dorado sutil (misma firma que CabeceraInicio) */}
        <header style={{
          background: '#15161A',
          color: '#FFFFFF',
          padding: '20px 18px 42px',
          position: 'relative',
          overflow: 'hidden',
          borderBottomLeftRadius: 24,
          borderBottomRightRadius: 24,
        }}>
          <div
            aria-hidden="true"
            style={{
              position: 'absolute', top: -44, right: -34, width: 200, height: 150, borderRadius: 999,
              background: 'radial-gradient(circle, rgba(231,164,0,.22) 0%, transparent 70%)',
              pointerEvents: 'none',
            }}
          />

          {ejemplo && (
            <p style={{
              margin: '0 0 14px', padding: '9px 12px', borderRadius: 10, position: 'relative',
              background: 'rgba(231,164,0,.15)', border: '1px solid rgba(245,197,24,.30)',
              color: '#FDF3D6', fontSize: 12, lineHeight: 1.4,
            }}>
              Ejemplo con datos inventados. Así verían su tarjeta tus clientes.
            </p>
          )}

          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
              <div style={{
                width: 38, height: 38, borderRadius: 11, flex: 'none',
                background: '#24262E', border: '1.5px solid #F5C518',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 800, fontSize: 16, color: '#F5C518',
              }}>
                {inicialDelNegocio(negocio)}
              </div>
              <div style={{ minWidth: 0 }}>
                <span
                  data-tarjeta="negocio"
                  style={{ display: 'block', fontSize: 15, fontWeight: 700, lineHeight: 1.25, color: '#FFFFFF', overflowWrap: 'anywhere' }}
                >
                  {negocio}
                </span>
                <span style={{ display: 'block', fontSize: 11, color: '#A3A8B2', marginTop: 2 }}>
                  Tarjeta digital de pagos
                </span>
              </div>
            </div>
            <PillEstadoCabecera prestamos={prestamos} />
          </div>

          {nombre && (
            <div style={{ marginTop: 16, position: 'relative' }}>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-.015em', color: '#FFFFFF' }}>
                Hola, {nombre}
              </h1>
              <p style={{ margin: '3px 0 0', fontSize: 12, color: '#A3A8B2' }}>
                Consulta aquí tu estado real actualizado al instante.
              </p>
            </div>
          )}
        </header>

        {/* Hoja superpuesta sobre el hueso */}
        <div style={{
          padding: '0 16px',
          marginTop: -24,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          position: 'relative',
          zIndex: 2,
        }}>
          {prestamos.length === 0 && (
            <p style={{ ...CAJA, margin: 0, padding: 20, fontSize: 14, color: 'var(--cf-ink-2)' }}>
              No tienes créditos activos en este momento.
            </p>
          )}
          {prestamos.map((p) => (
            <Credito
              key={p.id}
              p={p}
              country={country}
              timezone={timezone}
              ocultarSaldo={ocultarSaldo}
              nombre={nombre}
            />
          ))}

          {hayVivo && <AvisarPago token={token} negocio={negocio} />}

          <footer style={{ display: 'flex', flexDirection: 'column', gap: 5, paddingTop: 6, textAlign: 'center' }}>
            {/* Defensa contra la estafa: si alguien clona esto para pedir plata, la
                original ya dijo que nunca la pide. */}
            <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.4, color: 'var(--cf-ink-2)' }}>
              Aquí no se paga ni se pide plata.
            </span>
            <span style={{ fontSize: 11, lineHeight: 1.5, color: 'var(--cf-ink-3)' }}>
              Software de gestión: Control Finanzas · no presta dinero ni realiza cobros
            </span>
          </footer>
        </div>
      </div>
    </main>
  )
}
