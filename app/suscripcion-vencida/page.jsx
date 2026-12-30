'use client'

import { useState, useEffect, useCallback } from 'react'
import { useSession } from 'next-auth/react'
import Link from 'next/link'
import Image from 'next/image'
import { useReintentarCobro } from '@/components/pagos/useReintentarCobro'
import EnlaceProfeSuelto from '@/components/tutoriales/EnlaceProfeSuelto'
import { PLANES_CONFIG } from '@/lib/planes'
import { CuerpoPromo } from '@/components/cf/PromoFinDeAno'

const WHATSAPP_SOPORTE = '573011993001'

/* ⚠ CON EL COBRO AUTOMÁTICO PUESTO, ESTA PANTALLA NO SE SALTA.
 *
 * 12 sep 2026, el dueño: «si Nequi no encuentra dinero y rechaza, el sistema
 * debería de cerrarse […] avisarle de que no hay saldo y que la aplicación se
 * cerró. Un botón para reintentar ese pago automático, o comunicarse o cambiar
 * el medio de pago, pero no poder darle acceso completo».
 *
 * Por eso aquí no hay «Más tarde» ni cierre: los tres botones llevan a pagar.
 * El acceso vuelve cuando el pago está APROBADO, no al pulsar. */
export default function SuscripcionVencida() {
  const [estado, setEstado] = useState(null)
  const [cargado, setCargado] = useState(false)
  const { update } = useSession()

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

  const waMsg = encodeURIComponent(rechazo
    ? 'Hola, no pasó el cobro automático de mi plan de Control Finanzas y se cerró el acceso. Necesito ayuda.'
    : enPrueba
      ? 'Hola, terminó mi prueba gratis de Control Finanzas. Quiero elegir un plan.'
      : 'Hola, mi suscripción de Control Finanzas venció. Necesito ayuda para renovar.')

  return (
    <div className="cf-expired-page relative min-h-dvh flex flex-col items-center justify-center px-4 py-5 overflow-hidden"
      style={{ background: '#060609' }}
    >
      {/* Aurora */}
      <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-[500px] h-[500px] rounded-full blur-[120px] opacity-30"
          style={{ background: 'radial-gradient(circle, var(--color-danger) 0%, transparent 70%)' }}
        />
        <div className="absolute top-1/3 -right-40 w-[450px] h-[450px] rounded-full blur-[120px] opacity-25"
          style={{ background: 'radial-gradient(circle, var(--color-accent) 0%, transparent 70%)' }}
        />
      </div>

      <div aria-hidden className="absolute inset-0 pointer-events-none opacity-[0.025]"
        style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
          maskImage: 'radial-gradient(circle at center, black 30%, transparent 80%)',
          WebkitMaskImage: 'radial-gradient(circle at center, black 30%, transparent 80%)',
        }}
      />

      <div className="relative w-full max-w-md animate-[fadeUp_0.4s_ease-out]">
        {/* Logo */}
        <div className="text-center mb-5">
          <div className="relative inline-block">
            <div className="absolute inset-0 rounded-full blur-xl opacity-50"
              style={{ background: 'radial-gradient(circle, var(--color-danger) 0%, transparent 70%)' }}
            />
            <div className="relative w-14 h-14 rounded-[16px] flex items-center justify-center"
              style={{
                background: 'linear-gradient(135deg, color-mix(in srgb, var(--color-danger) 30%, transparent), color-mix(in srgb, var(--color-danger) 10%, transparent))',
                border: '1px solid color-mix(in srgb, var(--color-danger) 35%, transparent)',
              }}
            >
              <Image src="/logo-icon.svg" alt="Control Finanzas" width={32} height={32} priority />
            </div>
          </div>
        </div>

        {/* Card principal */}
        <div className="cf-expired-card relative rounded-[20px] p-6 sm:p-7">
          {/* Header */}
          <div className="text-center mb-5">
            <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 mb-3"
              style={{
                background: 'color-mix(in srgb, var(--color-danger) 15%, transparent)',
                border: '1px solid color-mix(in srgb, var(--color-danger) 30%, transparent)',
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full animate-pulse"
                style={{ background: 'var(--color-danger)' }}
              />
              <span className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--color-danger)' }}
              >
                Acceso suspendido
              </span>
            </div>
            <h1 className="text-2xl font-bold mb-1.5" style={{ color: 'var(--color-text-primary)' }}>
              {rechazo ? 'No pudimos cobrar tu plan' : enPrueba ? 'Tu prueba gratis terminó' : 'Tu suscripción venció'}
            </h1>
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
              {fechaVencimiento
                ? <>{enPrueba ? 'Terminó' : 'Venció'} el <strong style={{ color: 'var(--color-text-primary)' }}>{fechaVencimiento}</strong>
                    {diasVencida > 0 && <> · hace {diasVencida} día{diasVencida !== 1 ? 's' : ''}</>}
                  </>
                : 'Tu plan ya no está activo.'}
            </p>
          </div>

          {/* ── EL MOTIVO, DICHO CLARO ──────────────────────────────────────
              Quien tenía el cobro puesto cree que está al día. Si no se le dice
              que el banco lo rechazó, lo que entiende es que el sistema falló. */}
          {rechazo && (
            <div className="rounded-[12px] p-3 mb-4"
              style={{
                background: 'color-mix(in srgb, var(--color-danger) 10%, transparent)',
                border: '1px solid color-mix(in srgb, var(--color-danger) 28%, transparent)',
              }}
            >
              <p className="text-sm font-semibold" style={{ color: 'var(--color-text-primary)' }}>
                {cobro?.rotulo ? <>Intentamos cobrar a {cobro.rotulo}. </> : <>Intentamos cobrar tu plan. </>}
                {rechazo.motivo}
              </p>
              <p className="text-[12px] leading-snug mt-1" style={{ color: 'var(--color-text-muted)' }}>
                Por eso se cerró el acceso. {cobro?.esDueno
                  ? rechazo.seguridad
                    ? 'Puedes pagar este mes con otro medio (PSE, tarjeta o Nequi manual) sin perder tu cobro automático.'
                    : 'Recarga y reintenta el cobro, paga con otro medio o cambia tu medio guardado.'
                  : 'Pídele al dueño de la cuenta que recargue y reintente el cobro.'}
              </p>
            </div>
          )}
          {!rechazo && conMedio && (
            <p className="text-[12px] leading-snug text-center -mt-2 mb-5" style={{ color: 'var(--color-text-muted)' }}>
              Tienes guardado {cobro?.rotulo || 'un medio de pago'}, pero el cobro de este mes no salió.
            </p>
          )}

          {/* Plan info */}
          {planNombre && (
            <div className="cf-expired-surface rounded-[12px] p-3 mb-5 flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-wider mb-0.5"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  {enPrueba ? 'Plan de tu prueba' : 'Plan anterior'}
                </p>
                <p className="text-sm font-semibold capitalize" style={{ color: 'var(--color-text-primary)' }}>
                  {planNombre}
                </p>
              </div>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"
                style={{ color: 'var(--color-text-muted)' }}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 01-1.043 3.296 3.745 3.745 0 01-3.296 1.043A3.745 3.745 0 0112 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 01-3.296-1.043 3.745 3.745 0 01-1.043-3.296A3.745 3.745 0 013 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 011.043-3.296 3.746 3.746 0 013.296-1.043A3.746 3.746 0 0112 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 013.296 1.043 3.746 3.746 0 011.043 3.296A3.745 3.745 0 0121 12z" />
              </svg>
            </div>
          )}

          {/* Datos seguros */}
          <div className="flex items-start gap-2.5 rounded-[12px] p-3 mb-5"
            style={{
              background: 'color-mix(in srgb, var(--color-success) 8%, transparent)',
              border: '1px solid color-mix(in srgb, var(--color-success) 20%, transparent)',
            }}
          >
            <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"
              style={{ color: 'var(--color-success)' }}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
            </svg>
            <div>
              <p className="text-xs font-semibold mb-0.5" style={{ color: 'var(--color-success)' }}>
                Tus datos están seguros
              </p>
              <p className="text-[11px] leading-snug" style={{ color: 'var(--color-text-muted)' }}>
                Clientes, préstamos y pagos quedan intactos. {enPrueba ? 'Al elegir tu plan' : 'Al renovar'} todo vuelve donde lo dejaste.
              </p>
            </div>
          </div>

          {/* La promo de fin de año (1–31 dic), también a quien venció hace 30
              días o menos (decisión del dueño). Aquí va quieta, en la página:
              no hay Inicio donde flote. Solo si no tiene ya un medio guardado. */}
          {cargado && !puedeCobrar && estado?.promoFinDeAno && (
            <div className="mb-4">
              <CuerpoPromo estado={estado} />
            </div>
          )}

          {/* Botones */}
          <div className="flex flex-col gap-2.5">
            {puedeCobrar && (
              <>
                <button
                  type="button"
                  onClick={reintentar}
                  disabled={cobrando || esperando}
                  className="relative h-12 rounded-[12px] font-bold text-sm transition-opacity flex items-center justify-center gap-2 disabled:opacity-65"
                  style={{
                    background: 'linear-gradient(135deg, var(--color-accent), color-mix(in srgb, var(--color-accent) 75%, #f59e0b))',
                    color: '#0a0a0a',
                    boxShadow: '0 4px 14px color-mix(in srgb, var(--color-accent) 35%, transparent)',
                  }}
                >
                  {cobrando ? (
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden>
                      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" />
                      <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
                    </svg>
                  )}
                  {fase === 'pagado' ? 'Pago aprobado, entrando…'
                    : cobrando ? 'Cobrando…'
                    : esperando ? `Reintentar en ${esperaSegundos}s`
                    : rechazo ? 'Reintentar el cobro'
                    : `Cobrar ahora con ${cobro?.rotulo || 'mi medio guardado'}`}
                </button>

                {/* Lo que pasó al pulsar. `aria-live` para que se oiga sin mover el foco. */}
                <p aria-live="polite" className="text-[12px] leading-snug text-center empty:hidden"
                  style={{ color: fase === 'rechazado' ? 'var(--color-danger)' : 'var(--color-text-muted)' }}
                >
                  {fase === 'cobrando' ? 'Estamos cobrando. Tarda unos segundos: no cierres esta pantalla.'
                    : fase === 'rechazado' ? <>Otra vez rechazado. {mensaje}</>
                    : mensaje}
                </p>

                <Link
                  href="/configuracion/plan?modo=unico"
                  data-pagar-otro-medio="1"
                  className="h-11 rounded-[12px] font-semibold text-sm transition-all flex items-center justify-center gap-2 cf-expired-surface"
                  style={{ color: 'var(--color-text-primary)' }}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0zm3 0h.008v.008H18V10.5zm-12 0h.008v.008H6V10.5z" />
                  </svg>
                  Pagar este mes con otro medio
                </Link>
                <Link
                  href="/configuracion/plan?suscribir=1"
                  className="h-10 rounded-[12px] font-medium text-[13px] flex items-center justify-center gap-1.5"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
                  </svg>
                  Cambiar medio de pago
                </Link>
              </>
            )}

            {/* Con la promo de fin de año en pantalla, «Renovar» baja a secundario
                (decisión del dueño, 1 dic 2026): dos botones dorados seguidos
                compiten, y la acción principal ahí es «Activar con Nequi». */}
            {cargado && !puedeCobrar && estado?.promoFinDeAno && (
            <Link
              href="/configuracion/plan"
              className="h-11 rounded-[12px] font-semibold text-sm transition-all flex items-center justify-center gap-2 cf-expired-surface"
              style={{ color: 'var(--color-text-primary)' }}
            >
              {enPrueba ? 'Elegir plan sin el descuento' : 'Renovar sin el descuento'}
            </Link>
            )}

            {cargado && !puedeCobrar && !estado?.promoFinDeAno && (
            <Link
              href="/configuracion/plan"
              className="group relative h-12 rounded-[12px] overflow-hidden font-bold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              style={{
                background: 'linear-gradient(135deg, var(--color-accent), color-mix(in srgb, var(--color-accent) 75%, #f59e0b))',
                color: '#0a0a0a',
                boxShadow: '0 4px 14px color-mix(in srgb, var(--color-accent) 35%, transparent)',
              }}
            >
              <span aria-hidden
                className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out pointer-events-none"
                style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.3), transparent)' }}
              />
              <span className="relative flex items-center gap-2">
                {textoBoton}
                <svg className="w-4 h-4 transition-transform group-hover:translate-x-1" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
              </span>
            </Link>
            )}

            {/* «Cómo pagar tu plan», junto a lo que se toca para pagar (catálogo
                del profe, 27 oct 2026). Aquí no hay armazón ni pastilla. */}
            {cargado && <EnlaceProfeSuelto id="inicio-plan" junto="Renovar mi plan" pregunta="¿Cómo se paga?" origen="/suscripcion-vencida" />}

            <a
              href={`https://wa.me/${WHATSAPP_SOPORTE}?text=${waMsg}`}
              target="_blank"
              rel="noopener noreferrer"
              className="h-11 rounded-[12px] font-medium text-sm transition-all flex items-center justify-center gap-2"
              style={{
                background: 'color-mix(in srgb, var(--color-success) 8%, transparent)',
                border: '1px solid color-mix(in srgb, var(--color-success) 25%, transparent)',
                color: 'var(--color-success)',
              }}
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.885 3.488"/>
              </svg>
              Hablar con soporte por WhatsApp
            </a>
          </div>
        </div>

        {/* Sign out */}
        <div className="mt-5 text-center">
          <Link href="/api/auth/signout"
            className="text-xs hover:underline"
            style={{ color: 'var(--color-text-muted)' }}
          >
            Cerrar sesión
          </Link>
        </div>
      </div>

      <style jsx global>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .cf-expired-page {
          --color-text-primary: #f0f0f5;
          --color-text-muted: #8a8aa0;
          --color-danger: #f87171;
          --color-success: #4ade80;
          --color-accent: #f5c518;
        }
        .cf-expired-card {
          background: linear-gradient(135deg, rgba(20,20,26,0.85) 0%, rgba(13,13,17,0.92) 100%);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border: 1px solid rgba(255,255,255,0.08);
          box-shadow: 0 20px 60px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.05);
        }
        .cf-expired-surface {
          background: rgba(255,255,255,0.03);
          border: 1px solid rgba(255,255,255,0.06);
        }
        html[data-theme="light"] div.cf-expired-page {
          background: var(--color-bg-base) !important;
          --color-text-primary: #15161a;
          --color-text-muted: #5a5d6a;
          --color-danger: #dc2626;
          --color-success: #16a34a;
          --color-accent: #d4a100;
        }
        html[data-theme="light"] .cf-expired-card {
          background: #ffffff;
          border: 1px solid rgba(0,0,0,0.10);
          box-shadow: 0 8px 30px rgba(0,0,0,0.06), 0 1px 3px rgba(0,0,0,0.08);
          backdrop-filter: none;
          -webkit-backdrop-filter: none;
        }
        html[data-theme="light"] .cf-expired-surface {
          background: rgba(0,0,0,0.03);
          border-color: rgba(0,0,0,0.08);
        }
      `}</style>
    </div>
  )
}
