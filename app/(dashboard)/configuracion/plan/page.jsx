'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useCabecera } from '@/components/armazon/Armazon'
import MedioDePagoGuardado from '@/components/pagos/MedioDePagoGuardado'
import { useReintentarCobro } from '@/components/pagos/useReintentarCobro'
import HojaSuscripcion     from '@/components/pagos/HojaSuscripcion'
import AdicionalesPlan     from '@/components/pagos/AdicionalesPlan'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth }             from '@/hooks/useAuth'
import { SkeletonCard }        from '@/components/ui/Skeleton'
import { PLANES_CONFIG } from '@/lib/planes'
import { formatMoney, getPaymentGateway } from '@/lib/i18n'
import { precioCheckout, precioMensual, adicionalesMensual } from '@/lib/precio-plan'
import { orgPrecioDeEstado } from '@/lib/precio-desde-estado'
import { precioDeLaOferta } from '@/lib/oferta-nequi-aviso'
import EnlaceProfeSuelto from '@/components/tutoriales/EnlaceProfeSuelto'

/* ══ LO QUE OFRECE CADA PLAN SE DERIVA, NO SE ESCRIBE ════════════════════════
 *
 * Reportado por el dueño el 19 ago 2026: «aquí en cambiar plan aún dice que el
 * plan inicial es hasta 150 clientes cuando lo bajamos a 100».
 *
 * Y este archivo YA importaba `PLANES_CONFIG` —está arriba, línea 8— pero la
 * lista de abajo estaba escrita a mano. Así que el tope se cambió en la fuente
 * de verdad y la pantalla que se lo enseña al cliente ANTES DE COBRARLE siguió
 * prometiendo 150.
 *
 * `lib/planes.js` lo dice en su primera línea: «TODOS los archivos deben
 * importar de aquí en vez de hardcodear límites». Ya había pasado con «hasta 20
 * clientes» y con «30 días de prueba»; esta es la tercera.
 *
 * Solo se escriben a mano las frases que NO son un número del plan —«Control de
 * cartera», «Cierre de caja»—, porque esas no viven en la configuración. */
const EXTRA_POR_PLAN = {
  starter:      ['Dashboard básico'],
  basic:        ['Control de cartera'],
  growth:       ['Cierre de caja'],
  standard:     ['Reportes avanzados', 'Historial en otros negocios'],
  professional: ['Reportes + exportación', 'Historial en otros negocios'],
}

const cuantos = (n, uno, varios) => `${n.toLocaleString('es-CO')} ${n === 1 ? uno : varios}`

const planesBase = ['starter', 'basic', 'growth', 'standard', 'professional'].map((key) => {
  const c = PLANES_CONFIG[key]
  return {
    key,
    nombre: c.nombre,
    ...(key === 'growth' ? { badge: 'Popular' } : {}),
    features: [
      cuantos(c.maxUsuarios, 'usuario', 'usuarios'),
      `Hasta ${c.maxClientes.toLocaleString('es-CO')} clientes`,
      cuantos(c.maxRutas, 'ruta', 'rutas'),
      ...(c.aiMensajesDia > 0 ? [`Lucas IA (${c.aiMensajesDia}/día)`] : []),
      ...(EXTRA_POR_PLAN[key] ?? []),
    ],
  }
})

const planTestBase = { key: 'test', nombre: 'Test', features: ['Solo testing interno', 'NO usar en produccion'] }

const WHATSAPP_SOPORTE = '573011993001'
const whatsappLink = (msg) => `https://wa.me/${WHATSAPP_SOPORTE}?text=${encodeURIComponent(msg)}`

const Spinner = () => (
  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
  </svg>
)

// Piezas de «Mi plan», fuera del componente: definidas dentro se volverían a montar en cada render.
const Chevron = () => (
  <svg aria-hidden className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" style={{ color: 'var(--cf-ink-4)' }}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
  </svg>
)
const Radio = ({ activa }) => (
  <span aria-hidden className="shrink-0 rounded-full" style={{
    width: 20, height: 20, marginTop: 1, boxSizing: 'border-box',
    border: activa ? '6px solid var(--cf-gold-dark)' : '2px solid var(--cf-border-strong)',
  }} />
)

// ── Usage bar ──────────────────────────────────────────────
function UsageBar({ label, usado, limite }) {
  if (!limite || limite <= 0) return null
  const pct = Math.min((usado / limite) * 100, 100)
  const high = pct >= 80

  return (
    <div
      className="flex items-center justify-between gap-4 px-4 py-3"
      style={{ borderBottom: '1px solid var(--cf-border)' }}
    >
      <span className="text-[13px]" style={{ color: 'var(--cf-ink-2)' }}>{label}</span>
      <div className="flex items-center gap-3 flex-1 max-w-[200px]">
        <div className="flex-1 h-[5px] rounded-full overflow-hidden" style={{ background: 'var(--cf-fill)' }}>
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${pct}%`,
              background: high ? 'var(--cf-gold-dark)' : 'var(--cf-gold)',
            }}
          />
        </div>
        <span className="text-[12px] font-mono-display font-medium tabular whitespace-nowrap" style={{ color: high ? 'var(--cf-gold-dark)' : 'var(--cf-ink)' }}>
          {usado.toLocaleString('es-CO')}
          <span style={{ color: 'var(--cf-ink-3)' }}> / {limite.toLocaleString('es-CO')}</span>
        </span>
      </div>
    </div>
  )
}

// ── Main ───────────────────────────────────────────────────
export default function PlanPage() {
  useCabecera({ titulo: 'Mi plan' })

  const router = useRouter()
  const searchParams = useSearchParams()
  const { session, loading: authLoading, updateSession } = useAuth()
  /* ⚠ UNA SOLA VEZ. Refrescar la sesión cambia `session`, que vuelve a disparar
     el efecto: sin este pestillo se pediría dos veces seguidas. */
  const yaRefresque = useRef(false)
  const wompiRetorno = searchParams.get('wompi') === 'retorno'
  /* De vuelta del widget de Wompi: `guardado`, `error` o `no-autorizado`. */
  const medioRetorno = searchParams.get('medio')

  const country = session?.user?.country ?? 'co'
  const esSuperadmin = session?.user?.rol === 'superadmin'
  /* Sin precio aquí: cada cifra sale de `calcularPrecio`, que sabe del
     preferencial. Un `precio` suelto en la ficha es por donde se cuela la lista. */
  const planes = planesBase
  const planTest = planTestBase

  const [estado,       setEstado]       = useState(null)
  const [uso,          setUso]          = useState(null)
  const [loadEstado,   setLoadEstado]   = useState(true)
  /* ⚠ SUSCRIPCIÓN POR DEFECTO, Y NO ES UN CAPRICHO DE DISEÑO.
   *
   * Medido el 1 sep 2026: de los que pagaron en julio volvió a pagar en agosto
   * el 64 %, y 25 de los 59 negocios que han pagado alguna vez pagaron UNA sola
   * vez. El problema no es que no quieran pagar: es que cada mes hay que
   * acordarse, entrar y volver a pagar. Lo que la mayoría debería elegir tiene
   * que venir elegido.
   *
   * El pago único no desaparece — quien lo quiera lo cambia de un toque. Desde
   * la pantalla de acceso suspendido, «Pagar de otra forma» llega con
   * `?modo=unico` y ya viene puesto. */
  /* `?periodo=anual` llega de la hoja «Paga el año» (AvisoPagarElAno): el año
     solo se paga de una vez, así que también pone «Pago yo». */
  const periodoUrl = ['mensual', 'trimestral', 'anual'].includes(searchParams.get('periodo')) ? searchParams.get('periodo') : null
  const [modoPago,     setModoPago]     = useState(() => searchParams.get('modo') === 'unico' || (periodoUrl && periodoUrl !== 'mensual') ? 'unico' : 'suscripcion')
  const [periodo,      setPeriodo]      = useState(periodoUrl ?? 'mensual')
  const [suscribiendo, setSuscribiendo] = useState(null)

  /* ⚠ LA SUSCRIPCIÓN ES MENSUAL, PUNTO. El cobro recurrente repite cada mes; si
     se permitiera trimestral o anual, un cobro anual activaría UN MES, porque
     la referencia que lee el webhook diría «mensual». Es un fallo de dinero, y
     el trimestral y el anual ya se cobran por adelantado, así que no tienen la
     fuga que esto viene a tapar. */
  const gateway = getPaymentGateway(country)
  /* Solo Wompi guarda medio de pago. Donde se cobra por MercadoPago o a mano
     por WhatsApp no hay suscripción que ofrecer, así que ni se enseña. */
  const esSuscripcion = gateway === 'wompi' && modoPago === 'suscripcion'
  const periodoEfectivo = esSuscripcion ? 'mensual' : periodo
  const [pagando,      setPagando]      = useState(null)
  const [errorPago,    setErrorPago]    = useState(null)
  /* La vista «Cambiar de plan» (`?vista=planes` o `?elegir=standard` la abren directo) y la lista del uso. */
  const planElegidoUrl = ['starter', 'basic', 'growth', 'standard', 'professional'].includes(searchParams.get('elegir'))
    ? searchParams.get('elegir')
    : null
  const [vista,        setVista]        = useState(() => (searchParams.get('vista') === 'planes' || Boolean(planElegidoUrl) || periodoUrl === 'anual' ? 'planes' : 'inicio'))
  const [planElegido,  setPlanElegido]  = useState(planElegidoUrl)
  const [verUso,       setVerUso]       = useState(false)

  useEffect(() => {
    if (!planElegidoUrl || vista !== 'planes' || loadEstado) return
    const el = document.querySelector(`[data-plan-card="${planElegidoUrl}"]`)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [planElegidoUrl, vista, loadEstado])

  useEffect(() => {
    if (authLoading) return
    Promise.all([
      fetch('/api/pagos/estado').then(r => r.ok ? r.json() : null),
      fetch('/api/plan/uso').then(r => r.ok ? r.json() : null),
    ]).then(([est, u]) => {
      if (est) setEstado(est)
      if (u) setUso(u)

      /* ⚠ SI LA BASE DICE QUE YA PAGÓ PERO LA SESIÓN SIGUE DICIENDO VENCIDO,
       * SE REFRESCA LA SESIÓN AQUÍ MISMO.
       *
       * El vencimiento viaja dentro del token y el middleware corta todas las
       * `/api/*` con ese dato. Sin esto, quien acababa de pagar seguía viendo
       * la app bloqueada y tenía que cerrar sesión y volver a entrar — «mucha
       * gente paga y me escribe que el sistema sigue igual», el dueño.
       *
       * El arreglo de fondo está en `lib/auth.js` (un token vencido se refresca
       * sin esperar los 15 minutos). Esto es lo que hace que se note SIN
       * recargar: es la pantalla donde acaba de pagar. */
      const sesionDiceVencido = session?.user?.suscripcionVencimiento
        && new Date(session.user.suscripcionVencimiento) < new Date()
      const baseDiceAlDia = est?.fechaVencimiento
        && new Date(est.fechaVencimiento) > new Date()
      if (sesionDiceVencido && baseDiceAlDia && !yaRefresque.current) {
        yaRefresque.current = true
        updateSession?.()
      }
    }).catch(() => {}).finally(() => setLoadEstado(false))
  }, [authLoading, session?.user?.suscripcionVencimiento, updateSession])

  /* Cambiar los adicionales cambia el precio de cada botón de pagar y el uso:
     se vuelven a pedir los dos. */
  const recargar = useCallback(() => {
    Promise.all([
      fetch('/api/pagos/estado').then(r => r.ok ? r.json() : null),
      fetch('/api/plan/uso').then(r => r.ok ? r.json() : null),
    ]).then(([est, u]) => {
      if (est) setEstado(est)
      if (u) setUso(u)
    }).catch(() => {})
  }, [])

  const planActual = uso?.plan ?? estado?.plan ?? session?.user?.plan ?? 'starter'
  const tieneRecurrente = estado?.tieneRecurrenteActiva
  const subCancelada = !!estado?.canceladaAt && estado?.tipo === 'recurrente'
  const infoPlan = [...planes, planTest].find(p => p.key === planActual) || planes[0]
  const orgNombre = session?.user?.nombreOrganizacion || session?.user?.name || ''

  /* «Cambiar medio de pago» desde la pantalla de acceso suspendido llega con
     `?suscribir=1`: la hoja se abre sola, una vez y ya con el plan cargado, para
     no hacerle buscar el botón a quien tiene la app cerrada. */
  const yaAbriHoja = useRef(false)
  useEffect(() => {
    if (loadEstado || yaAbriHoja.current) return
    if (searchParams.get('suscribir') !== '1' || gateway !== 'wompi') return
    yaAbriHoja.current = true
    setSuscribiendo(planActual)
  }, [loadEstado, searchParams, gateway, planActual])

  /* De vuelta del widget con `medio=cobrando`: el banco contesta segundos
     después. Se espera aquí la respuesta para no dejar el «estamos cobrando»
     colgado ni obligar a recargar para ver el plan activo. */
  const cobroEnCurso = useReintentarCobro({
    onPagado: async () => {
      try { await updateSession?.() } catch {}
      window.location.replace('/configuracion/plan')
    },
  })
  const esperarCobro = cobroEnCurso.esperar
  const yaEspere = useRef(false)
  useEffect(() => {
    if (medioRetorno !== 'cobrando' || yaEspere.current) return
    yaEspere.current = true
    esperarCobro()
  }, [medioRetorno, esperarCobro])

  // Next plan up for upgrade CTA
  const planIndex = planes.findIndex(p => p.key === planActual)
  const nextPlan = planIndex >= 0 && planIndex < planes.length - 1 ? planes[planIndex + 1] : null

  /* Con el año si no es este (19 nov 2026): «Tu plan vence el 13 de noviembre»
     con «360 días restantes» se leía como el 13 de noviembre que ya pasó. */
  const formatFecha = (f) => {
    if (!f) return ''
    const d = new Date(f)
    const otroAno = d.getFullYear() !== new Date().getFullYear()
    return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', ...(otroAno ? { year: 'numeric' } : {}) })
  }

  /* ══ EL PRECIO LO DICE lib/precio-plan.js, EL MISMO QUE COBRA ══════════════
     Hasta el 12 sep 2026 esta pantalla calculaba su propio precio con un
     `descuento` % que el cobro automático no miraba: podía prometer una cifra y
     cobrar otra. Ahora la cuenta es la del servidor, con el precio preferencial
     que haya puesto el panel y desde la fecha en que empezaría lo que se paga. */
  /* Con los cobradores y rutas que paga con el plan: cada botón de pagar los
     suma, igual que el checkout (`precioCheckout`). La misma pieza la usan las
     hojas de «Paga el año» y del segundo mes. */
  const orgPrecio = orgPrecioDeEstado(estado, country)
  const inicioPeriodo = estado?.inicioPeriodo ? new Date(estado.inicioPeriodo) : new Date()
  const calcularPrecio = (planKey) => {
    const p = precioCheckout(orgPrecio, planKey, periodoEfectivo, inicioPeriodo)
    /* ⚠ SUSCRIBIRSE AL PLAN DEL COBRO COBRA `proximoCobro`, NO LA CUENTA DE
       AQUÍ: el servidor también mira el último pago (un precio puesto a mano
       que nadie revisó no sube solo). Enseñar otra cifra sería prometer un
       número y cobrar otro. */
    const cobro = esSuscripcion && estado?.proximoCobro?.plan === planKey ? estado.proximoCobro : null
    const total = cobro ? cobro.monto : p.total
    /* El descuento es solo del plan: los adicionales van a precio de lista.
       Lo tachado es el plan sin descuento MÁS los adicionales. */
    return {
      conDescuento: total,
      meses: p.meses,
      lista: p.lista,
      adicionales: p.adicionales,
      sinDescuento: p.lista * p.meses + p.adicionales,
      ahorro: p.lista * p.meses + p.adicionales - total,
    }
  }

  // ── Activar/renovar plan via WhatsApp (MercadoPago desactivado temporalmente) ──
  const activarPlanWA = (planKey) => {
    const info = [...planes, planTest].find(p => p.key === planKey)
    if (!info) return
    const { conDescuento, meses, adicionales } = calcularPrecio(info.key)
    const periodoLabel = periodoEfectivo === 'anual' ? 'anual' : periodoEfectivo === 'trimestral' ? 'trimestral' : 'mensual'
    const orgRef = orgNombre ? ` para mi cuenta "${orgNombre}"` : ''
    const conAdicionales = adicionales > 0 ? ' (con mis cobradores y rutas adicionales)' : ''
    const msg = `Hola, quiero activar el plan ${info.nombre} (${periodoLabel})${orgRef}. Valor: ${formatMoney(conDescuento)}${meses > 1 ? ` por ${meses} meses` : '/mes'}${conAdicionales}.`
    window.open(whatsappLink(msg), '_blank', 'noopener,noreferrer')
  }

  const cancelarPlanWA = () => {
    const orgRef = orgNombre ? ` de mi cuenta "${orgNombre}"` : ''
    const msg = `Hola, quiero cancelar la suscripcion${orgRef}.`
    window.open(whatsappLink(msg), '_blank', 'noopener,noreferrer')
  }

  const activarPlanOnline = async (planKey, periodoForzado = null) => {
    const periodoEnvio = periodoForzado || periodoEfectivo
    setPagando(planKey)
    setErrorPago(null)
    try {
      if (gateway === 'wompi') {
        const res = await fetch('/api/pagos/wompi/crear', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan: planKey, periodo: periodoEnvio }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Error creando pago')

        const form = document.createElement('form')
        form.method = 'GET'
        form.action = data.checkoutUrl
        const fields = {
          'public-key': data.publicKey,
          currency: data.moneda,
          'amount-in-cents': String(data.montoCentavos),
          reference: data.referencia,
          'signature:integrity': data.firma,
          'redirect-url': data.redirectUrl,
        }
        for (const [name, value] of Object.entries(fields)) {
          const input = document.createElement('input')
          input.type = 'hidden'
          input.name = name
          input.value = value
          form.appendChild(input)
        }
        document.body.appendChild(form)
        form.submit()
        return
      }

      if (gateway === 'mercadopago') {
        const res = await fetch('/api/pagos/crear-preferencia', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan: planKey, periodo: periodoEnvio }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Error creando pago')
        window.location.href = data.initPoint
        return
      }

      activarPlanWA(planKey)
    } catch (err) {
      setErrorPago(err.message)
    } finally {
      setPagando(null)
    }
  }

  // ── Loading state ──
  if (authLoading || loadEstado) {
    return (
      <div className="max-w-lg mx-auto space-y-4 pt-6">
        <SkeletonCard /><SkeletonCard />
      </div>
    )
  }

  /* ⚠ «PRUEBA» ES QUE NO HA PAGADO, NO QUE PAGUE A MANO. Esta regla decía
     prueba a todo el que no tenía cobro automático ni MercadoPago: un cliente
     que pagó su mes por transferencia veía «Prueba gratuita · 2 días» (12 oct
     2026). `planPagado` lo dice el servidor con el monto de la suscripción. */
  const esTrial = estado?.planPagado != null
    ? !estado.planPagado && !tieneRecurrente
    : estado?.estado !== 'activa' || (!tieneRecurrente && !estado?.mercadopagoId)

  /* ══ «MI PLAN», REHECHA (2 dic 2026) ══════════════════════════════════════
     El dueño: «la distribución está extraña… "se cobra solo, no vuelves a
     entrar" está raro… el Nequi guardado… los planes, la verdad no me gusta
     nada, me parece enredado». Ahora:
       1 · arriba, en el bloque oscuro, si está al día, hasta cuándo y cuánto;
       2 · UNA pregunta —«¿Cómo quieres pagar?»— con las dos formas explicadas;
       3 · UN botón; el año, una fila verde; lo demás, una lista corta;
       4 · «Cambiar de plan» es otra vista: primero cada cuánto, luego el plan,
           y un solo botón con el total.
     Nada de lo que hacía se pierde: avisos de Wompi, prueba, preferencial,
     adicionales, ofertas, periodos, WhatsApp donde no hay pasarela, el medio
     guardado, el uso, cancelar MercadoPago y el soporte. */
  const automatico = !!estado?.cobroAutomatico?.conFuente || (tieneRecurrente && !subCancelada)
  const dias = estado?.diasRestantes ?? 0
  const fechaVenc = estado?.fechaVencimiento || estado?.proximoCobroAt
  const vencido = !!fechaVenc && dias <= 0
  const mesActual = precioMensual(orgPrecio, planActual, inicioPeriodo)
  const pref = estado?.preferencial?.plan === planActual ? estado.preferencial : null
  const terminaAntes = pref?.hasta && !mesActual.preferencial
  const adicMes = adicionalesMensual(orgPrecio, planActual)
  const pagoMensualManual = precioCheckout(orgPrecio, planActual, 'mensual', inicioPeriodo).total
  const proximoMonto = automatico ? (estado?.proximoCobro?.monto ?? pagoMensualManual) : pagoMensualManual
  /* La oferta del próximo cobro automático: el 35 % (promo, campaña) o el 50 %
     del segundo mes. La misma cuenta que el servidor (precioDeLaOferta). */
  const ofertaPrecio = gateway === 'wompi' && estado?.ofertaNequi > 0 ? precioDeLaOferta(estado?.proximoCobro, estado.ofertaNequi) : null
  /* ⚠ NUNCA OFRECER UN ANUAL MÁS CARO QUE SU TARIFA ACTUAL.
     Si la cuenta paga preferencial o un precio especial («por revisar») más
     barato que la lista, comparar 12×tarifa actual contra el anual real evita
     enseñar «Pásate al año por $2.590.000» a quien paga $1.500/mes. */
  const baseMensualReal = Math.min(
    pagoMensualManual,
    estado?.proximoCobro?.plan === planActual && estado.proximoCobro.monto > 0
      ? estado.proximoCobro.monto
      : pagoMensualManual,
  )
  const precioTotalAnual = precioCheckout(orgPrecio, planActual, 'anual', inicioPeriodo).total
  const anoAhorro = baseMensualReal * 12 - precioTotalAnual
  const accionPagar = (planKey) => esSuscripcion
    ? setSuscribiendo(planKey)
    : gateway === 'manual' ? activarPlanWA(planKey) : activarPlanOnline(planKey)
  const textoBoton = esSuscripcion ? 'Activar cobro automático'
    : periodoEfectivo === 'anual' ? 'Pagar el año'
    : periodoEfectivo === 'trimestral' ? 'Pagar 3 meses'
    : 'Pagar un mes'
  const fechaCorta = (f) => f ? new Date(f).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' }).replace('.', '') : ''

  const avisos = (
    <>
      {medioRetorno && (() => {
        const AVISOS = {
          'guardado': { bien: true, titulo: 'Medio de pago guardado', texto: 'No te cobramos nada ahora. El cobro sale solo uno o dos días antes de que venza tu plan, y lo quitas cuando quieras.' },
          'cobrando': {
            bien: true, titulo: 'Suscripción activada',
            texto: cobroEnCurso.fase === 'tarda' || cobroEnCurso.fase === 'error'
              ? cobroEnCurso.mensaje
              : 'Estamos cobrando tu plan. En cuanto el banco lo confirme, el plan queda activo.',
          },
          'cobro-rechazado': { bien: false, titulo: 'El banco rechazó el cobro', texto: `Tu medio quedó guardado, pero el cobro no pasó. ${cobroEnCurso.mensaje ?? ''}`.trim() },
          'guardado-sin-cobro': { bien: false, titulo: 'Guardamos el medio, pero el cobro no pasó', texto: 'Tu tarjeta o tu Nequi quedaron guardados, pero no se pudo cobrar.' },
          'no-autorizado': { bien: false, titulo: 'Solo el dueño de la cuenta puede hacer esto', texto: 'Pídele al dueño que guarde el medio de pago desde su usuario.' },
        }
        const clave = medioRetorno === 'cobrando' && cobroEnCurso.fase === 'rechazado' ? 'cobro-rechazado' : medioRetorno
        const a = AVISOS[clave] ?? { bien: false, titulo: 'No se pudo guardar el medio de pago', texto: 'Vuelve a intentarlo, o escríbenos por WhatsApp y lo dejamos listo.' }
        const tono = a.bien ? 'var(--cf-green-dark)' : 'var(--cf-red-dark)'
        const detalle = searchParams.get('detalle')
        return (
          <div className="rounded-[16px] px-4 py-3 flex items-start gap-3" style={{
            background: `color-mix(in srgb, ${tono} 10%, transparent)`,
            border: `1px solid color-mix(in srgb, ${tono} 25%, transparent)`,
          }}>
            <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke={tono} strokeWidth={2} viewBox="0 0 24 24">
              {a.bien
                ? <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                : <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3m0 3h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />}
            </svg>
            <div>
              <p className="text-[14px] font-semibold" style={{ color: 'var(--cf-ink)' }}>{a.titulo}</p>
              <p className="text-[13px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>{a.texto}{detalle ? ` (${detalle})` : ''}</p>
            </div>
          </div>
        )
      })()}
      {wompiRetorno && (
        <div className="rounded-[16px] px-4 py-3 flex items-start gap-3" style={{
          background: 'color-mix(in srgb, var(--cf-green-dark) 10%, transparent)',
          border: '1px solid color-mix(in srgb, var(--cf-green-dark) 25%, transparent)',
        }}>
          <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="var(--cf-green-dark)" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
          <div>
            <p className="text-[14px] font-semibold" style={{ color: 'var(--cf-ink)' }}>Pago procesado</p>
            <p className="text-[13px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>Tu pago se está verificando. El plan se activará automáticamente en unos segundos. Si no se refleja, recarga la página.</p>
          </div>
        </div>
      )}
      {errorPago && (
        <div role="alert" className="rounded-[12px] px-4 py-3 text-[13px] font-medium" style={{
          background: 'color-mix(in srgb, var(--cf-red-dark) 10%, transparent)',
          border: '1px solid color-mix(in srgb, var(--cf-red-dark) 30%, transparent)',
          color: 'var(--cf-red-dark)',
        }}>{errorPago}</div>
      )}
    </>
  )

  const hoja = suscribiendo && (() => {
    const info = [...planes, planTest].find(x => x.key === suscribiendo)
    if (!info) return null
    return (
      <HojaSuscripcion
        plan={suscribiendo}
        nombre={info.nombre}
        /* ⚠ LO QUE COBRARÁ EL SERVIDOR, con el precio preferencial y el
           último pago ya mirados. Enseñar aquí la lista sería prometer un
           número y cobrar otro. */
        precioMensual={estado?.proximoCobro?.plan === info.key
          ? estado.proximoCobro.monto
          : precioCheckout(orgPrecio, info.key, 'mensual', inicioPeriodo).total}
        ofertaPct={estado?.ofertaNequi ?? null}
        onCerrar={() => setSuscribiendo(null)}
        onPagoUnico={() => { setModoPago('unico'); setSuscribiendo(null) }}
      />
    )
  })()

  /* ══ CAMBIAR DE PLAN ══════════════════════════════════════════════════════ */
  if (vista === 'planes') {
    const elegido = planElegido ?? planActual
    const lista = esSuperadmin ? [planTest, ...planes] : planes
    const grupos = [
      { titulo: 'Cobras solo', keys: ['test', 'starter', 'basic'] },
      { titulo: 'Con cobradores', keys: ['growth', 'standard', 'professional'] },
    ]
    const c = calcularPrecio(elegido)
    const infoElegido = lista.find((p) => p.key === elegido) ?? infoPlan
    // Lo mismo que ya pagas, igual que antes: no hay nada que comprar aquí.
    const nadaQueCambiar = elegido === planActual && periodoEfectivo === 'mensual' && !subCancelada && (automatico || esSuscripcion)
    const periodoTxt = periodoEfectivo === 'anual' ? 'un año' : periodoEfectivo === 'trimestral' ? '3 meses' : esSuscripcion ? 'cobro automático' : 'un mes'
    return (
      <div className="max-w-lg mx-auto pb-40 space-y-4">
        <button type="button" onClick={() => { setVista('inicio'); setPlanElegido(null) }}
          className="h-11 -ml-1 px-2 inline-flex items-center gap-1 text-[15px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
          <svg aria-hidden className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
          Mi plan
        </button>
        <h2 className="text-[26px] font-bold" style={{ color: 'var(--cf-ink)', fontFamily: 'var(--font-space-grotesk)', letterSpacing: '-.02em' }}>Cambiar de plan</h2>
        {avisos}

        {/* Primero cada cuánto: decide el precio de todo lo de abajo. El año y
            los 3 meses se pagan de una vez (no hay automático trimestral). */}
        <div role="radiogroup" aria-label="Cada cuánto pagas" className="flex gap-1 p-1 rounded-[12px]" style={{ background: 'var(--cf-fill)' }}>
          {[
            { key: 'mensual', label: 'Mensual', pie: null },
            { key: 'trimestral', label: '3 meses', pie: '−10 %' },
            { key: 'anual', label: 'Año', pie: '2 meses gratis' },
          ].map((op) => {
            const activa = periodoEfectivo === op.key
            return (
              <button key={op.key} type="button" role="radio" aria-checked={activa}
                onClick={() => { setPeriodo(op.key); if (op.key !== 'mensual') setModoPago('unico') }}
                className="flex-1 min-h-[48px] rounded-[10px] px-1 py-1.5 text-center"
                style={activa ? { background: 'var(--cf-card)', boxShadow: '0 1px 3px rgba(0,0,0,.08)' } : { background: 'transparent' }}>
                <span className="block text-[14px] font-bold" style={{ color: activa ? 'var(--cf-ink)' : 'var(--cf-ink-2)' }}>{op.label}</span>
                {op.pie && <span className="block text-[12px] font-bold" style={{ color: 'var(--cf-green-dark)' }}>{op.pie}</span>}
              </button>
            )
          })}
        </div>

        <p className="text-[13px] px-0.5" style={{ color: 'var(--cf-ink-3)' }}>
          {periodoEfectivo === 'mensual' ? 'Precios por mes.' : 'Precio por mes; el total se paga de una vez.'}
        </p>
        {esSuperadmin && <p className="text-[12px] text-center" style={{ color: 'var(--cf-ink-3)' }}>Modo superadmin: plan de prueba disponible</p>}

        {grupos.map((g) => {
          const delGrupo = lista.filter((p) => g.keys.includes(p.key))
          if (!delGrupo.length) return null
          return (
            <div key={g.titulo} role="radiogroup" aria-label={g.titulo} className="space-y-2">
              <p className="text-[15px] font-bold px-0.5" style={{ color: 'var(--cf-ink)' }}>{g.titulo}</p>
              {delGrupo.map((p) => {
                const activa = elegido === p.key
                const pr = calcularPrecio(p.key)
                // Por mes, al centenar (el total exacto va en el pie, junto al botón).
                const porMes = Math.round(pr.conDescuento / (pr.meses || 1) / 100) * 100
                const listaMes = Math.round(pr.sinDescuento / (pr.meses || 1) / 100) * 100
                return (
                  <button key={p.key} data-plan-card={p.key} type="button" role="radio" aria-checked={activa} onClick={() => setPlanElegido(p.key)}
                    className="w-full text-left rounded-[14px] p-3.5 flex items-start gap-3"
                    style={{
                      background: activa ? 'var(--cf-gold-tint)' : 'var(--cf-card)',
                      border: `1px solid ${activa ? 'var(--cf-gold)' : p.key === 'test' ? 'var(--cf-border-strong)' : 'var(--cf-border-strong)'}`,
                      borderStyle: p.key === 'test' ? 'dashed' : 'solid',
                    }}>
                    <Radio activa={activa} />
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[16px] font-bold" style={{ color: 'var(--cf-ink)' }}>{p.nombre}</span>
                        {p.key === planActual && (
                          <span className="text-[11px] font-extrabold rounded-full px-2 py-0.5" style={{ background: 'var(--cf-ink)', color: 'var(--cf-card)' }}>Tu plan</span>
                        )}
                        {p.badge && p.key !== planActual && (
                          <span className="text-[11px] font-extrabold rounded-full px-2 py-0.5" style={{ background: 'var(--cf-gold-tint)', color: 'var(--cf-gold-dark)', border: '1px solid var(--cf-gold-border)' }}>{p.badge}</span>
                        )}
                      </span>
                      <span className="block text-[13px] mt-1 leading-snug" style={{ color: 'var(--cf-ink-3)' }}>{p.features.join(' · ')}</span>
                      {/* Pagando varios meses: el total de una vez y lo que ahorra, con su nombre. */}
                      {pr.meses > 1 && (
                        <span className="block text-[13px] mt-1.5 font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                          {formatMoney(pr.conDescuento)} por {pr.meses === 12 ? 'el año' : `${pr.meses} meses`}
                          {pr.ahorro > 0 && <span style={{ color: 'var(--cf-green-dark)' }}> · ahorras {formatMoney(pr.ahorro)}</span>}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block cf-fig text-[18px]" style={{ color: 'var(--cf-ink)' }}>{formatMoney(porMes)}</span>
                      <span className="block text-[12px]" style={{ color: 'var(--cf-ink-3)' }}>/mes</span>
                      {pr.ahorro > 0 && <span className="block text-[12px] line-through" style={{ color: 'var(--cf-ink-4)' }}>{formatMoney(listaMes)}</span>}
                    </span>
                  </button>
                )
              })}
            </div>
          )
        })}

        {/* Un solo botón, con el total y lo que se ahorra. Pegado abajo, encima
            de la pastilla y del «+», para que nunca quede tapado. */}
        <div className="sticky z-10 rounded-[16px] p-3.5 space-y-2.5" style={{
          bottom: 'calc(96px + env(safe-area-inset-bottom, 0px))',
          background: 'var(--cf-card)', border: '1px solid var(--cf-border)', boxShadow: '0 10px 30px rgba(20,20,28,.12)',
        }}>
          <div className="flex items-start justify-between gap-3">
            <span className="text-[13px] leading-snug" style={{ color: 'var(--cf-ink-2)' }}>
              {infoElegido.nombre} · {periodoTxt}
              {c.ahorro > 0 && <span className="block font-bold" style={{ color: 'var(--cf-green-dark)' }}>Ahorras {formatMoney(c.ahorro)}</span>}
              {c.adicionales > 0 && <span className="block">con {formatMoney(c.adicionales)} de cobradores y rutas extra</span>}
            </span>
            <span className="cf-fig text-[20px] shrink-0" style={{ color: 'var(--cf-ink)' }}>
              {formatMoney(c.conDescuento)}{esSuscripcion ? <span className="text-[12px]" style={{ color: 'var(--cf-ink-3)' }}>/mes</span> : null}
            </span>
          </div>
          {nadaQueCambiar ? (
            <div className="h-12 rounded-[12px] flex items-center justify-center text-[14px] font-semibold" style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-3)' }}>
              Es tu plan actual
            </div>
          ) : (
            <button key={`cambiar-${elegido}-${modoPago}-${periodoEfectivo}`} type="button" onClick={() => accionPagar(elegido)} disabled={pagando === elegido}
              className="w-full h-12 rounded-[12px] text-[15px] font-bold flex items-center justify-center gap-2 transition-[background-color,color,opacity] duration-150 active:opacity-90 disabled:opacity-60"
              style={gateway === 'manual' ? { background: '#25D366', color: '#fff' } : { background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)' }}>
              {pagando === elegido ? <Spinner /> : null}
              {gateway === 'manual' ? 'Activar por WhatsApp'
                : subCancelada && elegido === planActual ? 'Renovar plan'
                : textoBoton}
            </button>
          )}
        </div>
        {hoja}
      </div>
    )
  }

  /* ══ MI PLAN ══════════════════════════════════════════════════════════════ */
  return (
    <div className="max-w-lg mx-auto pb-36 space-y-4">
      {avisos}

      {/* ── 1 · EL ESTADO, EN EL BLOQUE OSCURO ── */}
      {/* ⚠ Fondo literal `#15161A` (como `BloqueOscuro`): `var(--cf-pista-fondo)`
          se invierte a blanco en modo oscuro y dejaba texto blanco sobre blanco. */}
      <div className="relative overflow-hidden rounded-[20px] p-5 space-y-2.5" style={{ background: '#15161A', color: '#FFFFFF', border: '1px solid rgba(245,184,36,0.28)' }}>
        <div aria-hidden className="absolute -top-16 -right-12 w-60 h-60 rounded-full" style={{ background: 'radial-gradient(circle, rgba(245,184,36,.22), transparent 65%)' }} />
        <p className="relative text-[12px] font-extrabold uppercase tracking-[0.09em]" style={{ color: 'rgba(255,255,255,.62)' }}>
          {esTrial ? 'Prueba gratis' : `Plan ${infoPlan.nombre}`}
        </p>
        <p className="relative text-[28px] font-bold leading-[1.1]" style={{ fontFamily: 'var(--font-space-grotesk)', letterSpacing: '-.02em' }}>
          {subCancelada ? <>Cancelada · acceso hasta el <span style={{ color: '#F5B824' }}>{formatFecha(fechaVenc)}</span></>
            : !fechaVenc ? 'Sin fecha de vencimiento'
            : vencido ? <>{esTrial ? 'Tu prueba' : 'Tu plan'} venció el <span style={{ color: '#F5B824' }}>{formatFecha(fechaVenc)}</span></>
            : esTrial ? <>Gratis hasta el <span style={{ color: '#F5B824' }}>{formatFecha(fechaVenc)}</span></>
            : <>Al día hasta el <span style={{ color: '#F5B824' }}>{formatFecha(fechaVenc)}</span></>}
        </p>
        {fechaVenc && !vencido && (
          <>
            <div className="relative h-[6px] rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,.12)' }}>
              <div className="h-full rounded-full" style={{ width: `${Math.max(4, Math.min(100, (dias / 30) * 100))}%`, background: '#F5B824' }} />
            </div>
          </>
        )}
        <div className="relative flex items-baseline justify-between gap-3 flex-wrap text-[14px]" style={{ color: 'rgba(255,255,255,.75)' }}>
          <span>{!vencido && fechaVenc ? `Te ${dias === 1 ? 'queda 1 día' : `quedan ${dias} días`}` : ''}</span>
          {!subCancelada && proximoMonto > 0 && (
            <span>{esTrial ? 'Después, cada mes' : 'Próximo pago'}{' '}
              <b className="cf-fig text-[18px]" style={{ color: '#fff' }}>{formatMoney(proximoMonto)}</b>
            </span>
          )}
        </div>
        {esTrial && estado?.enTrial && (
          <p className="relative text-[13px] leading-snug" style={{ color: 'rgba(255,255,255,.7)' }}>
            Tienes todo el plan Empresarial. Al terminar la prueba pasas al plan {PLANES_CONFIG[estado.planAlTerminar]?.nombre || 'Inicial'}.
          </p>
        )}
        {/* Una cifra que cambia el total sale con su nombre. */}
        {adicMes > 0 && (
          <p className="relative text-[13px]" style={{ color: 'rgba(255,255,255,.7)' }}>Incluye {formatMoney(adicMes)}/mes de cobradores y rutas extra.</p>
        )}
        {pref && (terminaAntes || mesActual.preferencial) && (
          <p className="relative text-[13px]" style={{ color: 'rgba(255,255,255,.7)' }}>
            {terminaAntes
              ? `Tu precio preferencial de ${formatMoney(pref.monto)} va hasta el ${formatFecha(pref.hasta)}. Desde tu próximo pago, ${formatMoney(mesActual.lista)}/mes.`
              : pref.hasta ? `Precio preferencial hasta el ${formatFecha(pref.hasta)}. Después, ${formatMoney(mesActual.lista)}/mes.` : 'Precio preferencial.'}
          </p>
        )}
        {!automatico && estado?.proximoCobro?.plan === planActual && estado.proximoCobro.montoPlan > 0 && estado.proximoCobro.montoPlan < mesActual.monto && (
          <p className="relative text-[13px]" style={{ color: 'rgba(255,255,255,.7)' }}>
            Con cobro automático sigues pagando {formatMoney(estado.proximoCobro.montoPlan)}/mes.
          </p>
        )}
        {/* La oferta, en una línea y sin titular (2 dic 2026, el dueño: «más sutil»). */}
        {!automatico && ofertaPrecio && (
          <p className="relative text-[13px] leading-snug" style={{ color: 'rgba(255,255,255,.7)' }}>
            Con cobro automático, tu próximo mes: <b style={{ color: '#F5B824' }}>{formatMoney(ofertaPrecio.conOferta)}</b>
            {estado?.ofertaSegundoMes ? ` (mitad de precio, si lo activas antes del ${formatFecha(estado.fechaVencimiento)})` : estado?.promoFinDeAno ? ' (promo de fin de año)' : ''}.
          </p>
        )}
      </div>

      {/* El 50 % del segundo mes ya no es un bloque aparte (2 dic 2026): eran
          dos bloques oscuros y dos «Activar» seguidos, y el botón decía
          $79.000 al lado de «$39.500». Va como línea en el bloque de arriba y
          el botón dice lo que se cobrará. */}

      {/* ⚠ EL COBRO AUTOMÁTICO SE DICE UNA VEZ (2 dic 2026). El dueño: «lo dice
          en la cabecera gigante, lo dice más abajo, lo dice después… estamos
          dando mucho dedo en la llaga para que la gente se pellizque». Con él
          activado: una línea, «Cobro automático activado · Nequi ···1234»,
          con Cambiar y Quitar (MedioDePagoGuardado). Sin pregunta. */}
      <MedioDePagoGuardado onCambiar={gateway === 'wompi' ? () => setSuscribiendo(planActual) : undefined} />

      {/* ── 2 · UNA PREGUNTA (sin cobro automático) ── */}
      {automatico ? null : (
        <div className="rounded-[16px] p-4 space-y-2" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
          <p className="text-[16px] font-bold mb-1" style={{ color: 'var(--cf-ink)' }}>
            {gateway === 'wompi' ? '¿Cómo quieres pagar?' : '¿Cuánto tiempo pagas?'}
          </p>
          {gateway === 'wompi' && (
            <div role="radiogroup" aria-label="Cómo quieres pagar" className="space-y-2">
              {[
                { key: 'suscripcion', titulo: 'Cobro automático', texto: 'Cada mes, a tu Nequi o tarjeta. Lo quitas cuando quieras.' },
                { key: 'unico', titulo: 'Pago manual', texto: 'Pagas tú cada mes con Nequi, Bancolombia o tarjeta.' },
              ].map((op) => {
                const activa = modoPago === op.key
                return (
                  <button key={op.key} type="button" role="radio" aria-checked={activa} onClick={() => setModoPago(op.key)}
                    className="w-full text-left rounded-[14px] p-3.5 flex items-start gap-3"
                    style={{ background: activa ? 'var(--cf-gold-tint)' : 'var(--cf-card)', border: `1px solid ${activa ? 'var(--cf-gold)' : 'var(--cf-border-strong)'}` }}>
                    <Radio activa={activa} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[15px] font-bold" style={{ color: 'var(--cf-ink)' }}>{op.titulo}</span>
                        {op.key === 'suscripcion' && ofertaPrecio && (
                          <span className="text-[11px] font-extrabold rounded-full px-2 py-0.5" style={{ background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)' }}>
                            {estado?.ofertaSegundoMes ? 'Mitad de precio el próximo mes' : `${estado.ofertaNequi} % el próximo mes`}
                          </span>
                        )}
                      </span>
                      <span className="block text-[13px] mt-0.5 leading-snug" style={{ color: 'var(--cf-ink-2)' }}>{op.texto}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          )}
          {/* Pagando a mano: cuánto tiempo, cada uno con su cifra y su ahorro. */}
          {!esSuscripcion && (
            <div role="radiogroup" aria-label="Cuánto tiempo pagas" className="flex flex-col gap-2 pt-1">
              {[
                { key: 'mensual', label: 'Un mes' },
                { key: 'trimestral', label: 'Tres meses' },
                { key: 'anual', label: 'El año', badge: '2 meses gratis' },
              ].map((op) => {
                const p = precioCheckout(orgPrecio, planActual, op.key, inicioPeriodo)
                const ahorro = p.lista * p.meses + p.adicionales - p.total
                const activa = periodo === op.key
                return (
                  <button key={op.key} type="button" role="radio" aria-checked={activa} onClick={() => setPeriodo(op.key)}
                    className="w-full text-left rounded-[14px] p-3.5 flex items-center gap-3"
                    style={{ background: 'var(--cf-card)', border: `1px solid ${activa ? 'var(--cf-ink)' : 'var(--cf-border)'}`, boxShadow: activa ? 'inset 0 0 0 1px var(--cf-ink)' : 'none' }}>
                    <span aria-hidden className="shrink-0 rounded-full" style={{ width: 20, height: 20, boxSizing: 'border-box', border: activa ? '6px solid var(--cf-ink)' : '2px solid var(--cf-border-strong)' }} />
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2 flex-wrap">
                        <span className="text-[15px] font-bold" style={{ color: 'var(--cf-ink)' }}>{op.label}</span>
                        {op.badge && <span className="text-[11px] font-extrabold rounded-full px-2 py-0.5" style={{ background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)' }}>{op.badge}</span>}
                      </span>
                      <span className="block text-[13px]" style={ahorro > 0 ? { color: 'var(--cf-green-dark)', fontWeight: 600 } : { color: 'var(--cf-ink-3)' }}>
                        {ahorro > 0 ? <>Te ahorras <span className="cf-num">{formatMoney(ahorro)}</span></> : 'Pagas cada mes'}
                      </span>
                    </span>
                    <span className="cf-fig shrink-0 text-[17px]" style={{ color: 'var(--cf-ink)' }}>{formatMoney(p.total)}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ── 3 · UN BOTÓN (sin cobro automático) O SALIDA MANUAL SI VENCIÓ CON AUTOMÁTICO ── */}
      {!automatico && (
        <>
          <button
            key={`pagar-${modoPago}-${periodoEfectivo}`}
            type="button"
            onClick={() => accionPagar(planActual)}
            disabled={pagando === planActual}
            className="w-full rounded-[14px] text-[16px] font-extrabold flex items-center justify-center gap-x-2 flex-wrap px-3 py-2 transition-[background-color,color,opacity] duration-150 active:opacity-90 disabled:opacity-60"
            style={{ minHeight: 54, ...(gateway === 'manual' ? { background: '#25D366', color: '#fff' } : { background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)' }) }}
          >
            {pagando === planActual ? <Spinner /> : null}
            {gateway === 'manual' ? 'Pagar por WhatsApp' : textoBoton}
            {/* Con oferta, la cifra va en su propia línea: partida a la fuerza
                en el teléfono, la segunda empezaba por «·». */}
            {esSuscripcion && ofertaPrecio
              ? <span className="w-full text-[13px] font-semibold -mt-1" style={{ opacity: 0.85 }}>{formatMoney(ofertaPrecio.conOferta)} el próximo mes</span>
              : <span className="font-semibold" style={{ opacity: 0.8 }}>· {formatMoney(calcularPrecio(planActual).conDescuento)}{esSuscripcion ? '/mes' : ''}</span>}
          </button>
          <div className="flex justify-center">
            <EnlaceProfeSuelto
              id="inicio-plan"
              pregunta={esSuscripcion ? '¿Cómo se activa?' : '¿Cómo se paga?'}
              capitulo={gateway === 'wompi' ? (esSuscripcion ? 'Que se cobre solo' : 'Pagar en Wompi') : null}
              origen="/configuracion/plan"
            />
          </div>
        </>
      )}

      {/* ⚠ SIN TÚNEL SIN SALIDA (30 dic 2026): si ya tiene cobro automático y
          el plan venció (p. ej. Nequi bloqueó por WN06 o sin saldo), NO volver
          a ofrecer «Activar cobro automático» — ya lo tiene activado. Dar una
          salida limpia para pagar SOLO este mes con PSE, tarjeta o Nequi manual
          sin borrarle el cobro automático guardado. */}
      {automatico && vencido && (
        <div
          data-pago-manual-vencido="1"
          className="rounded-[16px] p-4 space-y-2.5"
          style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
        >
          <div>
            <p className="text-[15px] font-bold" style={{ color: 'var(--cf-ink)' }}>
              ¿Prefieres pagar este mes con otro medio?
            </p>
            <p className="text-[13px] mt-0.5 leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
              {gateway === 'manual'
                ? 'Te ayudamos por WhatsApp para reactivar tu cuenta hoy mismo.'
                : 'Paga una vez con PSE, tarjeta o Nequi manual. Tu acceso vuelve al instante y tu cobro automático sigue guardado.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => gateway === 'manual' ? activarPlanWA(planActual) : activarPlanOnline(planActual, 'mensual')}
            disabled={pagando === planActual}
            className="w-full rounded-[14px] text-[15px] font-extrabold flex items-center justify-center gap-x-2 flex-wrap px-3 py-2 transition-[background-color,color,opacity] duration-150 active:opacity-90 disabled:opacity-60"
            style={{ minHeight: 50, ...(gateway === 'manual' ? { background: '#25D366', color: '#fff' } : { background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)' }) }}
          >
            {pagando === planActual ? <Spinner /> : null}
            {gateway === 'manual' ? 'Pagar por WhatsApp' : 'Pagar este mes con otro medio'}
            <span className="font-semibold" style={{ opacity: 0.85 }}>· {formatMoney(pagoMensualManual)}</span>
          </button>
        </div>
      )}



      {/* ── 3B · TARJETA PLAN ANUAL OBSIDIANA & ORO (2 MESES GRATIS) ── */}
      {anoAhorro > 0 && (() => {
        const precioMesAnual = baseMensualReal
        const equivalenteMes = Math.round(precioTotalAnual / 12)
        return (
          <section
            data-tarjeta-plan-anual="1"
            aria-label="Ahorra 2 meses con el plan anual"
            style={{
              background: '#141519',
              color: '#FFFFFF',
              borderRadius: 22,
              border: '1px solid rgba(245,197,24,0.36)',
              padding: '18px 18px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{
                padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 800,
                letterSpacing: '.06em', textTransform: 'uppercase',
                background: 'rgba(47,190,106,0.20)', color: '#2FBE6A',
              }}>
                2 meses gratis
              </span>
              <span className="cf-num" style={{ fontSize: 13, fontWeight: 800, color: '#F5C518' }}>
                Ahorras {formatMoney(anoAhorro)}
              </span>
            </div>

            <div>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, lineHeight: 1.25, color: '#FFFFFF' }}>
                Pásate al año en {infoPlan.nombre}
              </h3>
              <p style={{ margin: '5px 0 0', fontSize: 13, lineHeight: 1.45, color: 'rgba(255,255,255,0.70)' }}>
                Pagas 10 meses y usas Control Finanzas todo el año, sin preocuparte por renovaciones cada mes.
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div style={{
                borderRadius: 14, padding: '10px 12px',
                background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)',
              }}>
                <span style={{ display: 'block', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.07em', color: 'rgba(255,255,255,0.52)' }}>
                  Mes a mes
                </span>
                <span className="cf-num" style={{ display: 'block', fontSize: 14, fontWeight: 700, color: 'rgba(255,255,255,0.55)', textDecoration: 'line-through', marginTop: 3 }}>
                  {formatMoney(precioMesAnual)} / mes
                </span>
                <span className="cf-num" style={{ display: 'block', fontSize: 11, color: 'rgba(255,255,255,0.48)', marginTop: 2 }}>
                  {formatMoney(precioMesAnual * 12)} al año
                </span>
              </div>
              <div style={{
                borderRadius: 14, padding: '10px 12px',
                background: 'rgba(245,197,24,0.12)', border: '1px solid rgba(245,197,24,0.34)',
              }}>
                <span style={{ display: 'block', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.07em', color: '#F5C518' }}>
                  Con plan anual
                </span>
                <span className="cf-num" style={{ display: 'block', fontSize: 14, fontWeight: 800, color: '#FFFFFF', marginTop: 3 }}>
                  {formatMoney(equivalenteMes)} / mes
                </span>
                <span className="cf-num" style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#2FBE6A', marginTop: 2 }}>
                  {formatMoney(precioTotalAnual)} hoy
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => { setModoPago('unico'); setPeriodo('anual'); setVista('planes'); setPlanElegido(planActual) }}
              style={{
                width: '100%', height: 46, borderRadius: 12, border: 0, cursor: 'pointer',
                background: '#F5C518', color: '#2B1F00', font: 'inherit',
                fontSize: 14, fontWeight: 800,
              }}
            >
              Pagar el año y ahorrar {formatMoney(anoAhorro)}
            </button>
          </section>
        )
      })()}

      {/* ── 4 · LO DEMÁS, UNA LISTA CORTA ── */}
      <div className="rounded-[16px] overflow-hidden" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
        <button type="button" onClick={() => { setVista('planes'); setPlanElegido(planActual) }} className="w-full text-left px-4 py-3.5 flex items-center gap-3">
          <span className="rounded-[10px] shrink-0" style={{ width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cf-fill)' }}>
            <svg aria-hidden className="w-[18px] h-[18px]" fill="none" stroke="var(--cf-ink-2)" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h10" /></svg>
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-bold" style={{ color: 'var(--cf-ink)' }}>Cambiar de plan</span>
            <span className="block text-[13px]" style={{ color: 'var(--cf-ink-3)' }}>{infoPlan.features.slice(0, 3).join(' · ')}</span>
          </span>
          <Chevron />
        </button>
        <button type="button" onClick={() => setVerUso((v) => !v)} aria-expanded={verUso}
          className="w-full text-left px-4 py-3.5 flex items-center gap-3" style={{ borderTop: '1px solid var(--cf-border)' }}>
          <span className="rounded-[10px] shrink-0" style={{ width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cf-fill)' }}>
            <svg aria-hidden className="w-[18px] h-[18px]" fill="none" stroke="var(--cf-ink-2)" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 19V10m6 9V5m6 14v-7m4 7H2" /></svg>
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-bold" style={{ color: 'var(--cf-ink)' }}>Lo que usas del plan</span>
            <span className="block text-[13px]" style={{ color: 'var(--cf-ink-3)' }}>
              {uso ? `${uso.clientes?.usado ?? 0} de ${uso.clientes?.limite ?? '—'} clientes · ${uso.usuarios?.usado ?? 0} de ${uso.usuarios?.limite ?? '—'} usuarios` : 'Clientes, usuarios y rutas'}
            </span>
          </span>
          <span style={{ transform: verUso ? 'rotate(90deg)' : 'none', transition: 'transform .15s' }}><Chevron /></span>
        </button>
        {verUso && (() => {
          const cfg = PLANES_CONFIG[planActual] || PLANES_CONFIG.starter
          const u = uso || {
            clientes: { usado: 0, limite: cfg.maxClientes }, usuarios: { usado: 0, limite: cfg.maxUsuarios },
            rutas: { usado: 0, limite: cfg.maxRutas }, lucasMensajes: { usado: 0, limite: cfg.aiMensajesDia },
          }
          return (
            <div style={{ borderTop: '1px solid var(--cf-border)' }}>
              <UsageBar label="Clientes" usado={u.clientes.usado} limite={u.clientes.limite} />
              <UsageBar label="Usuarios" usado={u.usuarios.usado} limite={u.usuarios.limite} />
              <UsageBar label="Rutas" usado={u.rutas.usado} limite={u.rutas.limite} />
              {/* El regalo de diciembre (spec 2026-12-05): no hay cupo que medir hasta el 31. */}
              {u.lucasMensajes.regalo ? (
                <div className="flex items-center justify-between gap-4 px-4 py-3" style={{ borderBottom: '1px solid var(--cf-border)' }}>
                  <span className="text-[13px]" style={{ color: 'var(--cf-ink-2)' }}>Lucas IA (hoy)</span>
                  <span className="text-[12px] font-semibold" style={{ color: 'var(--cf-ink)' }}>Sin límite hasta el 31</span>
                </div>
              ) : u.lucasMensajes.limite > 0 && <UsageBar label="Lucas IA (hoy)" usado={u.lucasMensajes.usado} limite={u.lucasMensajes.limite} />}
            </div>
          )
        })()}
      </div>

      {/* Cobradores y rutas extra: se paga con el plan, pero es otra pregunta. Se esconde sola donde no aplica. */}
      <AdicionalesPlan cobroMensual={estado?.proximoCobro?.monto ?? null} orgNombre={orgNombre} onCambio={recargar} />

      {tieneRecurrente && !subCancelada && (
        <button type="button" onClick={cancelarPlanWA} className="w-full h-11 rounded-[12px] text-[13px] font-semibold" style={{ color: 'var(--cf-red-dark)' }}>
          Cancelar suscripción
        </button>
      )}

      <div className="rounded-[16px] p-4 flex items-center gap-3" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
        <div className="flex-1">
          <p className="text-[14px] font-semibold" style={{ color: 'var(--cf-ink)' }}>¿Necesitas ayuda?</p>
          <p className="text-[13px]" style={{ color: 'var(--cf-ink-3)' }}>Te ayudamos por WhatsApp con pagos y planes.</p>
        </div>
        <a href={whatsappLink('Hola, necesito ayuda con el pago de mi plan en Control Finanzas.')} target="_blank" rel="noopener noreferrer"
          className="shrink-0 h-10 px-3.5 rounded-[12px] flex items-center gap-1.5 text-[13px] font-semibold" style={{ background: '#25D366', color: '#fff' }}>
          Soporte
        </a>
      </div>

      {hoja}
    </div>
  )
}
