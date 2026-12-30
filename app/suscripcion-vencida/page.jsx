'use client'

import { useState, useEffect, useCallback } from 'react'
import { useSession } from 'next-auth/react'
import Link from 'next/link'
import Image from 'next/image'
import { useReintentarCobro } from '@/components/pagos/useReintentarCobro'
import EnlaceProfeSuelto from '@/components/tutoriales/EnlaceProfeSuelto'
import { PLANES_CONFIG } from '@/lib/planes'
import { formatMoney } from '@/lib/i18n'
import { CuerpoPromo } from '@/components/cf/PromoFinDeAno'

const WHATSAPP_SOPORTE = '573011993001'

function Chevron() {
  return (
    <svg aria-hidden className="w-4 h-4 shrink-0 ml-auto" fill="none" stroke="var(--cf-ink-3)" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
    </svg>
  )
}

/* ⚠ CON EL COBRO AUTOMÁTICO PUESTO, ESTA PANTALLA NO SE SALTA.
 *
 * 12 sep 2026, el dueño: «si Nequi no encuentra dinero y rechaza, el sistema
 * debería de cerrarse […] avisarle de que no hay saldo y que la aplicación se
 * cerró. Un botón para reintentar ese pago automático, o comunicarse o cambiar
 * el medio de pago, pero no poder darle acceso completo».
 *
 * Rework 2026 (30 dic 2026): misma línea visual de «Mi plan» (tokens `--cf-*`,
 * cabecera limpia sin caja roja en el logo, bloque obsidiana con plan + valor
 * mensual, y acción principal inteligente según el motivo del rechazo).
 * El acceso vuelve cuando el pago está APROBADO, no al pulsar. */
export default function SuscripcionVencida() {
  const [estado, setEstado] = useState(null)
  const [cargado, setCargado] = useState(false)
  const { data: session, update } = useSession()
  const country = session?.user?.country ?? 'co'

  /* El token lleva el vencimiento: sin refrescarlo, el middleware devolvería a
     esta misma pantalla a quien acaba de pagar. */
  const entrar = useCallback(async () => {
    try { await update() } catch {}
    window.location.replace('/dashboard')
  }, [update])

  const { fase, mensaje, esperaSegundos, reintentar, esperar } = useReintentarCobro({ onPagado: entrar })

  useEffect(() => {
    fetch('/api/pagos/estado')
      .then((r) => r.json())
      .then(async (data) => {
        /* La misma cuenta que la puerta de acceso, gracia incluida. */
        if (data.accesoHasta && new Date(data.accesoHasta) > new Date()) {
          await entrar()
          return
        }
        setEstado(data)
        if (data.cobroAutomatico?.pendiente && data.cobroAutomatico?.esDueno) esperar()
      })
      .catch(() => {})
      /* Hasta saber si hay medio guardado no se pinta el botón principal: si no,
         sale «Renovar mi plan» y medio segundo después cambia bajo el dedo. */
      .finally(() => setCargado(true))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const fechaVencimiento = estado?.fechaVencimiento
    ? new Date(estado.fechaVencimiento).toLocaleDateString('es-CO', {
        day: 'numeric', month: 'long', year: 'numeric',
      })
    : null

  /* Días ENTEROS. Con un rechazo el acceso se cierra a la hora exacta del
     vencimiento, así que esta pantalla sale a los pocos minutos: redondear hacia
     arriba decía «hace 1 día» a quien venció hace dos horas. */
  const diasVencida = estado?.fechaVencimiento
    ? Math.max(0, Math.floor((new Date() - new Date(estado.fechaVencimiento)) / (1000 * 60 * 60 * 24)))
    : 0

  /* La clave interna no es el nombre: `professional` se vende como Empresarial. */
  const planNombre = estado?.plan ? (PLANES_CONFIG[estado.plan]?.nombre ?? estado.plan) : null
  const montoMensual = estado?.proximoCobro?.monto > 0 ? estado.proximoCobro.monto : null

  const cobro = estado?.cobroAutomatico ?? null
  const rechazo = cobro?.rechazo ?? null
  /* Terminó la prueba gratis: nunca pagó, así que no «renueva», elige un
     plan (4 dic 2026). Mismo criterio que la pantalla del plan. */
  const enPrueba = estado?.planPagado === false && !rechazo
  const textoBoton = enPrueba ? 'Elegir mi plan' : 'Renovar mi plan'
  /* Con medio guardado se ofrece cobrar con él: con rechazo, y también cuando
     venció sin que el cobro llegara a salir. */
  const conMedio = Boolean(cobro?.conFuente)
  const puedeCobrar = conMedio && cobro?.esDueno
  const cobrando = fase === 'cobrando' || fase === 'pagado'
  const esperando = esperaSegundos > 0
  const esBloqueoSeguridad = Boolean(rechazo?.seguridad)

  const waMsg = encodeURIComponent(rechazo
    ? 'Hola, no pasó el cobro automático de mi plan de Control Finanzas y se cerró el acceso. Necesito ayuda.'
    : enPrueba
      ? 'Hola, terminó mi prueba gratis de Control Finanzas. Quiero elegir un plan.'
      : 'Hola, mi suscripción de Control Finanzas venció. Necesito ayuda para renovar.')

  const etiquetaReintentar = fase === 'pagado'
    ? 'Pago aprobado, entrando…'
    : cobrando
      ? 'Cobrando…'
      : esperando
        ? `Reintentar en ${esperaSegundos}s`
        : rechazo
          ? 'Reintentar el cobro'
          : `Cobrar ahora con ${cobro?.rotulo || 'mi medio guardado'}`

  const iconoReintentar = cobrando ? (
    <svg className="w-4 h-4 animate-spin shrink-0" fill="none" viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" />
      <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ) : (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
    </svg>
  )

  return (
    <div
      className="min-h-dvh flex flex-col items-center justify-center px-4 py-6"
      style={{ background: 'var(--cf-surface)', color: 'var(--cf-ink)' }}
    >
      <div className="w-full max-w-md space-y-3.5">
        {/* Cabecera limpia: marca sin caja roja + Salir siempre accesible */}
        <header className="flex items-center justify-between gap-3 px-0.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-[10px] shrink-0 flex items-center justify-center"
              style={{ background: '#15161A', border: '1px solid rgba(245,184,36,0.32)' }}
            >
              <Image src="/logo-icon.svg" alt="Control Finanzas" width={20} height={20} priority />
            </div>
            <span
              className="text-[15px] font-bold tracking-[-0.02em] truncate"
              style={{ color: 'var(--cf-ink)', fontFamily: 'var(--font-space-grotesk)' }}
            >
              Control Finanzas
            </span>
          </div>
          <Link
            href="/api/auth/signout"
            className="h-9 px-3 rounded-[10px] text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
            style={{
              background: 'var(--cf-card)',
              border: '1px solid var(--cf-border)',
              color: 'var(--cf-ink-2)',
            }}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
            </svg>
            Salir
          </Link>
        </header>

        {/* Bloque oscuro principal (misma familia visual que «Mi plan») */}
        <section
          className="relative overflow-hidden rounded-[20px] p-5 space-y-3"
          style={{
            background: '#15161A',
            color: '#FFFFFF',
            border: '1px solid rgba(245,184,36,0.28)',
          }}
        >
          <div
            aria-hidden
            className="absolute -top-16 -right-12 w-56 h-56 rounded-full pointer-events-none"
            style={{ background: 'radial-gradient(circle, rgba(245,184,36,0.20), transparent 65%)' }}
          />

          <div className="relative flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.06em]"
              style={{
                background: 'rgba(248,113,113,0.16)',
                border: '1px solid rgba(248,113,113,0.32)',
                color: '#FCA5A5',
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#F87171' }} />
              {enPrueba ? 'Prueba finalizada' : 'Acceso pausado'}
            </span>
          </div>

          <div className="relative">
            <h1
              className="text-[24px] font-bold leading-[1.15] tracking-[-0.02em]"
              style={{ color: '#FFFFFF', fontFamily: 'var(--font-space-grotesk)' }}
            >
              {rechazo ? 'No pudimos cobrar tu plan' : enPrueba ? 'Tu prueba gratis terminó' : 'Tu suscripción venció'}
            </h1>
            <p className="text-[13px] mt-1.5" style={{ color: 'rgba(255,255,255,0.70)' }}>
              {fechaVencimiento
                ? <>{enPrueba ? 'Terminó' : 'Venció'} el <strong style={{ color: '#FFFFFF' }}>{fechaVencimiento}</strong>
                    {diasVencida > 0 && <> · hace {diasVencida} día{diasVencida !== 1 ? 's' : ''}</>}
                  </>
                : 'Tu plan ya no está activo.'}
            </p>
          </div>

          {(planNombre || montoMensual) && (
            <div
              className="relative pt-3 grid grid-cols-2 gap-3 items-end"
              style={{ borderTop: '1px solid rgba(255,255,255,0.10)' }}
            >
              {planNombre && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: 'rgba(255,255,255,0.52)' }}>
                    {enPrueba ? 'Plan de tu prueba' : 'Plan anterior'}
                  </p>
                  <p className="text-[15px] font-bold capitalize mt-0.5" style={{ color: '#FFFFFF' }}>
                    {planNombre}
                  </p>
                </div>
              )}
              {montoMensual && (
                <div className="text-right">
                  <p className="text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: 'rgba(255,255,255,0.52)' }}>
                    Valor mensual
                  </p>
                  <p className="cf-fig text-[20px] font-bold mt-0.5" style={{ color: '#F5B824' }}>
                    {formatMoney(montoMensual, country)}
                    <span className="text-[12px] font-medium" style={{ color: 'rgba(255,255,255,0.60)' }}>/mes</span>
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Motivo del rechazo, claro y sin ruido */}
        {rechazo && (
          <div
            className="rounded-[16px] p-3.5 flex items-start gap-2.5"
            style={{
              background: 'var(--cf-red-bg)',
              border: '1px solid var(--cf-red-border)',
            }}
          >
            <svg className="w-5 h-5 shrink-0 mt-0.5" fill="none" stroke="var(--cf-red-dark)" strokeWidth={2} viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[13px] font-bold" style={{ color: 'var(--cf-ink)' }}>
                  {esBloqueoSeguridad ? 'Bloqueo de seguridad del banco' : 'Cobro rechazado'}
                </span>
                {cobro?.rotulo && (
                  <span
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                    style={{
                      background: 'var(--cf-card)',
                      border: '1px solid var(--cf-border)',
                      color: 'var(--cf-ink-2)',
                    }}
                  >
                    {cobro.rotulo}
                  </span>
                )}
              </div>
              <p className="text-[12px] leading-snug mt-1" style={{ color: 'var(--cf-ink-2)' }}>
                {rechazo.motivo}{' '}
                {cobro?.esDueno
                  ? esBloqueoSeguridad
                    ? 'Paga este mes con otro medio para volver al instante sin quitar tu cobro automático.'
                    : 'Recarga y reintenta, o paga este mes con otro medio.'
                  : 'Pídele al dueño de la cuenta que reactive el plan.'}
              </p>
            </div>
          </div>
        )}

        {!rechazo && conMedio && (
          <div
            className="rounded-[14px] px-3.5 py-2.5 text-[12px] leading-snug"
            style={{
              background: 'var(--cf-card)',
              border: '1px solid var(--cf-border)',
              color: 'var(--cf-ink-2)',
            }}
          >
            Tienes guardado <strong>{cobro?.rotulo || 'un medio de pago'}</strong>, pero el cobro de este mes no salió.
          </div>
        )}

        {/* Promo de fin de año cuando aplica */}
        {cargado && !puedeCobrar && estado?.promoFinDeAno && (
          <div>
            <CuerpoPromo estado={estado} />
          </div>
        )}

        {/* Zona de acciones: jerarquía limpia */}
        <div className="space-y-2.5">
          {puedeCobrar && (
            <>
              <p className="text-[11px] font-bold uppercase tracking-[0.07em] px-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                Qué puedes hacer ahora
              </p>

              {/* Si es bloqueo de seguridad (WN06), el camino inmediato (dorado) es
                  pagar este mes con otro medio; si es falta de saldo, reintentar. */}
              {esBloqueoSeguridad ? (
                <>
                  <Link
                    href="/configuracion/plan?modo=unico"
                    data-pagar-otro-medio="1"
                    className="w-full h-[52px] rounded-[14px] font-bold text-[15px] flex items-center justify-center gap-2 px-4 transition-opacity active:opacity-90"
                    style={{
                      background: 'var(--cf-gold)',
                      color: 'var(--cf-gold-ink)',
                    }}
                  >
                    <svg className="w-[18px] h-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    Pagar este mes con otro medio{montoMensual ? ` · ${formatMoney(montoMensual, country)}` : ''}
                  </Link>

                  <div
                    className="rounded-[16px] overflow-hidden"
                    style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
                  >
                    <button
                      type="button"
                      onClick={reintentar}
                      disabled={cobrando || esperando}
                      className="w-full text-left px-3.5 py-3 flex items-center gap-3 disabled:opacity-60"
                    >
                      <span
                        className="w-9 h-9 rounded-[10px] shrink-0 flex items-center justify-center"
                        style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}
                      >
                        {iconoReintentar}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[14px] font-bold" style={{ color: 'var(--cf-ink)' }}>
                          {esperando ? `Reintentar en ${esperaSegundos}s` : `Reintentar con ${cobro?.rotulo || 'mi medio guardado'}`}
                        </span>
                        <span className="block text-[12px] leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
                          Espera unas horas o vuelve a probar el cobro automático
                        </span>
                      </span>
                      <Chevron />
                    </button>

                    <Link
                      href="/configuracion/plan?suscribir=1"
                      className="w-full text-left px-3.5 py-3 flex items-center gap-3"
                      style={{ borderTop: '1px solid var(--cf-border)' }}
                    >
                      <span
                        className="w-9 h-9 rounded-[10px] shrink-0 flex items-center justify-center"
                        style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}
                      >
                        <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
                        </svg>
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[14px] font-bold" style={{ color: 'var(--cf-ink)' }}>
                          Cambiar medio de pago
                        </span>
                        <span className="block text-[12px] leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
                          Guarda otra tarjeta o cuenta Nequi para próximos meses
                        </span>
                      </span>
                      <Chevron />
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={reintentar}
                    disabled={cobrando || esperando}
                    className="w-full h-[52px] rounded-[14px] font-bold text-[15px] flex items-center justify-center gap-2 px-4 transition-opacity active:opacity-90 disabled:opacity-60"
                    style={{
                      background: 'var(--cf-gold)',
                      color: 'var(--cf-gold-ink)',
                    }}
                  >
                    {iconoReintentar}
                    {etiquetaReintentar}
                  </button>

                  <div
                    className="rounded-[16px] overflow-hidden"
                    style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
                  >
                    <Link
                      href="/configuracion/plan?modo=unico"
                      data-pagar-otro-medio="1"
                      className="w-full text-left px-3.5 py-3 flex items-center gap-3"
                    >
                      <span
                        className="w-9 h-9 rounded-[10px] shrink-0 flex items-center justify-center"
                        style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}
                      >
                        <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[14px] font-bold" style={{ color: 'var(--cf-ink)' }}>
                          Pagar este mes con otro medio
                        </span>
                        <span className="block text-[12px] leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
                          PSE, tarjeta o Nequi manual sin quitar tu cobro automático
                        </span>
                      </span>
                      <Chevron />
                    </Link>

                    <Link
                      href="/configuracion/plan?suscribir=1"
                      className="w-full text-left px-3.5 py-3 flex items-center gap-3"
                      style={{ borderTop: '1px solid var(--cf-border)' }}
                    >
                      <span
                        className="w-9 h-9 rounded-[10px] shrink-0 flex items-center justify-center"
                        style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}
                      >
                        <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
                        </svg>
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[14px] font-bold" style={{ color: 'var(--cf-ink)' }}>
                          Cambiar medio de pago
                        </span>
                        <span className="block text-[12px] leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
                          Guarda otra tarjeta o cuenta Nequi para próximos meses
                        </span>
                      </span>
                      <Chevron />
                    </Link>
                  </div>
                </>
              )}

              {/* Estado vivo del reintento */}
              <p
                aria-live="polite"
                className="text-[12px] leading-snug text-center empty:hidden px-1"
                style={{ color: fase === 'rechazado' ? 'var(--cf-red-dark)' : 'var(--cf-ink-3)' }}
              >
                {fase === 'cobrando'
                  ? 'Estamos cobrando. Tarda unos segundos: no cierres esta pantalla.'
                  : fase === 'rechazado'
                    ? <>Otra vez rechazado. {mensaje}</>
                    : mensaje}
              </p>
            </>
          )}

          {/* Sin medio guardado, con promo de fin de año */}
          {cargado && !puedeCobrar && estado?.promoFinDeAno && (
            <Link
              href="/configuracion/plan"
              className="w-full h-12 rounded-[14px] font-semibold text-[14px] flex items-center justify-center gap-2"
              style={{
                background: 'var(--cf-card)',
                border: '1px solid var(--cf-border-strong)',
                color: 'var(--cf-ink)',
              }}
            >
              {enPrueba ? 'Elegir plan sin el descuento' : 'Renovar sin el descuento'}
            </Link>
          )}

          {/* Sin medio guardado, sin promo */}
          {cargado && !puedeCobrar && !estado?.promoFinDeAno && (
            <Link
              href="/configuracion/plan"
              className="w-full h-[52px] rounded-[14px] font-bold text-[15px] flex items-center justify-center gap-2 transition-opacity active:opacity-90"
              style={{
                background: 'var(--cf-gold)',
                color: 'var(--cf-gold-ink)',
              }}
            >
              {textoBoton}
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.4} viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>
            </Link>
          )}
        </div>

        {/* Franja de confianza compacta */}
        <div
          className="rounded-[14px] px-3.5 py-3 flex items-start gap-2.5"
          style={{
            background: 'var(--cf-green-pill-bg)',
            border: '1px solid var(--cf-green-pill-border)',
          }}
        >
          <svg className="w-[18px] h-[18px] shrink-0 mt-0.5" fill="none" stroke="var(--cf-green-dark)" strokeWidth={2} viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
          </svg>
          <p className="text-[12px] leading-snug" style={{ color: 'var(--cf-ink-2)' }}>
            <strong style={{ color: 'var(--cf-green-dark)' }}>Tus datos siguen intactos.</strong>{' '}
            Clientes, préstamos y pagos quedan guardados. {enPrueba ? 'Al elegir tu plan' : 'Al renovar'} todo vuelve donde lo dejaste.
          </p>
        </div>

        {/* Ayuda y guía, discretos al pie */}
        <div className="flex flex-col items-center gap-2 pt-0.5">
          <a
            href={`https://wa.me/${WHATSAPP_SOPORTE}?text=${waMsg}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-11 rounded-[12px] font-semibold text-[13px] flex items-center justify-center gap-2"
            style={{
              background: 'var(--cf-card)',
              border: '1px solid var(--cf-border)',
              color: 'var(--cf-green-dark)',
            }}
          >
            <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.885 3.488" />
            </svg>
            Hablar con soporte por WhatsApp
          </a>
          {cargado && <EnlaceProfeSuelto id="inicio-plan" junto="Renovar mi plan" pregunta="¿Cómo se paga?" origen="/suscripcion-vencida" />}
        </div>
      </div>
    </div>
  )
}
