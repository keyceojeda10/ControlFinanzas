// app/api/pagos/estado/route.js — Estado de suscripción actual
import { NextResponse }     from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions }      from '@/lib/auth'
import { prisma }           from '@/lib/prisma'
import { cuposDe, selectCupos } from '@/lib/planes'
import { selectResumenCobro, resumenCobro, vencimientoEfectivo } from '@/lib/cobro-automatico'
import { selectPrecio, montoDelCobro, estadoPreferencial } from '@/lib/precio-plan'
import { ultimoPago } from '@/lib/cobro-intento'
import { DESCUENTO_NEQUI } from '@/lib/seguimiento/reglas'
import { enSegundoMes, DESCUENTO_SEGUNDO_MES } from '@/lib/seguimiento/segundo-mes'
import { getPaymentGateway } from '@/lib/i18n'
import { entraEnPromoFinDeAno, diasQuedanPromo, seMuestraPromo, PROMO_FIN_DE_ANO } from '@/lib/seguimiento/promo-fin-de-ano'
import { precioDeLaOferta } from '@/lib/oferta-nequi-aviso'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const orgId = session.user.organizationId
  if (!orgId) return NextResponse.json({ error: 'Sin organización' }, { status: 400 })

  const [sub, org, subRecurrente, pagada, seguimiento] = await Promise.all([
    // Suscripcion mas reciente, ignorando las pending (pago iniciado pero no completado)
    prisma.suscripcion.findFirst({
      where: {
        organizationId: orgId,
        OR: [{ mpStatus: null }, { mpStatus: { not: 'pending' } }],
      },
      orderBy: { fechaVencimiento: 'desc' },
    }),
    prisma.organization.findUnique({
      where: { id: orgId },
      select: { ...selectCupos, planOriginal: true, planDemoHasta: true, ...selectResumenCobro, ...selectPrecio },
    }),
    prisma.suscripcion.findFirst({
      where: {
        organizationId: orgId,
        tipo: 'recurrente',
        estado: 'activa',
        mpStatus: 'authorized',
      },
      orderBy: { createdAt: 'desc' },
    }),
    ultimoPago(orgId),
    /* La oferta del 35 % por dejar el medio guardado (lib/seguimiento). */
    prisma.seguimientoOrg.findUnique({ where: { organizationId: orgId }, select: { ofertaNequi: true } }),
  ])

  /* ══ LO QUE PAGA, DICHO COMO LO COBRA EL SISTEMA ══════════════════════════
     La pantalla del plan calculaba su propio precio con `descuento` %, que el
     cobro automático no usaba: podía enseñar $39.000 y cobrar otra cosa. Ahora
     las dos preguntan a lib/precio-plan.js. `preferencial` va sin la nota
     interna del panel, y solo mientras dura. */
  const planDelCobro = pagada?.plan ?? org?.planOriginal ?? org?.plan ?? null
  const precio = org && planDelCobro ? montoDelCobro({ org, plan: planDelCobro, pagada, ultima: sub }) : null
  const estadoPref = estadoPreferencial(org)
  const preferencial = estadoPref === 'definitivo' || estadoPref === 'temporal'
    ? { plan: org.precioPreferencialPlan, monto: org.precioPreferencial, hasta: org.precioPreferencialHasta }
    : null
  const proximoCobro = precio
    ? { plan: planDelCobro, monto: precio.monto, montoPlan: precio.montoPlan, adicionales: precio.adicionales, lista: precio.lista, preferencial: precio.preferencial, hasta: precio.hasta }
    : null
  const inicioPeriodo = precio?.inicio ?? null
  const cobradoresExtra = org?.cobradoresExtra ?? 0
  /* Los que paga con el plan: la pantalla del plan los suma al precio de cada
     pago (`precioCheckout`), igual que el servidor. */
  const adicionales = { cobradores: org?.cobradoresAdicionales ?? 0, rutas: org?.rutasAdicionales ?? 0 }
  const enTrial = !!(org?.planOriginal && org?.planDemoHasta && new Date(org.planDemoHasta) > new Date())
  const diasTrial = enTrial ? Math.ceil((new Date(org.planDemoHasta) - new Date()) / (1000 * 60 * 60 * 24)) : 0
  /* El Nequi o la tarjeta guardados en Wompi. Sin esto los avisos de «tu plan
     vence» solo reconocían la recurrencia vieja de MercadoPago, y le pedían
     pagar cada rato a quien ya había dejado el cobro puesto (12 sep 2026).
     ⚠ Se mide contra `sub`, la misma suscripción que mira la puerta de acceso,
     no contra `subPrincipal`: el rechazo decide si se cierra, y tiene que
     decirlo igual aquí que allí. */
  const cobroAutomatico = {
    ...resumenCobro(org, sub?.fechaVencimiento ?? null),
    esDueno: session.user.rol === 'owner',
  }

  if (!sub) {
    const plan = session.user.plan ?? 'starter'
    return NextResponse.json({
      plan: enTrial ? org.plan : plan,
      estado:           'pendiente',
      fechaVencimiento: null,
      diasRestantes:    0,
      accesoHasta:      null,
      mercadopagoId:    null,
      preferencial,
      proximoCobro,
      inicioPeriodo,
      tipo:             null,
      mpStatus:         null,
      proximoCobroAt:   null,
      preapprovalId:    null,
      canceladaAt:      null,
      tieneRecurrenteActiva: false,
      cobradoresExtra,
      adicionales,
      limiteUsuarios: cuposDe(org, enTrial ? org.plan : plan).usuarios,
      enTrial,
      diasTrial,
      planAlTerminar: enTrial ? org.planOriginal : null,
      cobroAutomatico,
    })
  }

  // Usar la suscripción recurrente si existe, si no la más reciente
  const subPrincipal = subRecurrente || sub

  /* El 50 % del segundo mes (lib/seguimiento/segundo-mes.js): es la misma
     oferta del Nequi, más grande, y no espera a la campaña. Si ya se aplicó
     una oferta, no hay otra. */
  const segundoMes = seguimiento?.ofertaNequi !== 'aplicada'
    && await enSegundoMes(prisma, orgId, { gateway: getPaymentGateway(session.user.country ?? 'co') })
  /* La promo de fin de año (lib/seguimiento/promo-fin-de-ano.js): la misma
     oferta del 35 %, a quien no tiene cobro automático —pague a mano, esté en
     prueba o se haya vencido hace 30 días o menos—. El 50 % del segundo mes
     es mayor: si le toca, manda ese. */
  const promo = !segundoMes && entraEnPromoFinDeAno({
    ofertaNequi: seguimiento?.ofertaNequi ?? null,
    conCobroAutomatico: !!cobroAutomatico.conFuente || (!!subRecurrente && !subRecurrente.canceladaAt),
    preferencialVigente: !!preferencial,
    fechaVencimiento: subPrincipal.fechaVencimiento,
  })
    /* Y solo si le rebaja de verdad: quien ya paga menos que la lista (lo que
       pagó la última vez, «por revisar») no ganaría nada con el 35 %, y la
       tarjeta le diría «35 % más barato» sin serlo. */
    && !!precioDeLaOferta(proximoCobro, PROMO_FIN_DE_ANO.pct)
    // En prueba, solo en sus últimos 3 días (y vencida, en su pantalla de vencido).
    && seMuestraPromo({
      planPagado: Number(subPrincipal.montoCOP) > 0,
      diasRestantes: Math.ceil((new Date(subPrincipal.fechaVencimiento) - new Date()) / 86400000),
    })
  const ofertaDisponible = segundoMes || promo || seguimiento?.ofertaNequi === 'disponible'

  const diasRestantes = Math.ceil(
    (new Date(subPrincipal.fechaVencimiento) - new Date()) / (1000 * 60 * 60 * 24)
  )

  return NextResponse.json({
    plan:             enTrial ? org.plan : subPrincipal.plan,
    estado:           subPrincipal.estado,
    fechaVencimiento: subPrincipal.fechaVencimiento,
    diasRestantes,
    /* Hasta cuándo deja entrar la puerta: el vencimiento más la gracia, y sin
       gracia si la pasarela rechazó el cobro. */
    accesoHasta:      vencimientoEfectivo(sub.fechaVencimiento, org),
    mercadopagoId:    subPrincipal.mercadopagoId,
    preferencial,
    proximoCobro,
    inicioPeriodo,
    tipo:             subPrincipal.tipo,
    mpStatus:         subPrincipal.mpStatus,
    proximoCobroAt:   subPrincipal.proximoCobroAt,
    preapprovalId:    subPrincipal.preapprovalId,
    canceladaAt:      subPrincipal.canceladaAt,
    tieneRecurrenteActiva: !!subRecurrente && !subRecurrente.canceladaAt,
    /* ¿La suscripción vigente es PAGADA? La pantalla del plan llamaba «Prueba
       gratuita» a todo el que no tenía cobro automático ni MercadoPago, o sea
       a todo el que paga a mano (12 oct 2026). */
    planPagado: Number(subPrincipal.montoCOP) > 0,
    /* Cuándo vio por última vez la ventana del 35 % (cualquier aparato): la
       ventana vuelve a la semana o al entrar en los 3 últimos días del plan. */
    ofertaVistaAt: ofertaDisponible
      ? (await prisma.envioSeguimiento.findFirst({ where: { organizationId: orgId, caso: 'oferta_app' }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }))?.createdAt ?? null
      : null,
    // El % de descuento que tiene esperando si deja el Nequi guardado, o null.
    ofertaNequi: segundoMes ? DESCUENTO_SEGUNDO_MES * 100 : (promo || seguimiento?.ofertaNequi === 'disponible') ? DESCUENTO_NEQUI * 100 : null,
    /* La tarjeta de la promo (components/cf/PromoFinDeAno.jsx) y la pantalla de
       vencido la pintan con esto; mientras está, la ventana semanal del 35 %
       no sale (`debeAbrirseVentanaNequi`). */
    promoFinDeAno: promo ? { pct: PROMO_FIN_DE_ANO.pct, hasta: PROMO_FIN_DE_ANO.hasta, diasQuedan: diasQuedanPromo() } : null,
    /* Cuando la oferta es la del segundo mes, las pantallas lo dicen así
       («tu segundo mes a mitad de precio») y con su fecha límite. */
    ofertaSegundoMes: segundoMes,
    cobradoresExtra,
    adicionales,
    limiteUsuarios: cuposDe(org, enTrial ? org.plan : subPrincipal.plan).usuarios,
    enTrial,
    diasTrial,
    planAlTerminar: enTrial ? org.planOriginal : null,
    cobroAutomatico,
  })
}
